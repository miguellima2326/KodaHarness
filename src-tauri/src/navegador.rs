//! Navegador integrado (specs/032).
//!
//! A página é uma webview do próprio sistema (WebKitGTK, WebView2 ou WKWebView) encaixada na janela
//! principal, por cima do lugar que a interface reserva. Nada é baixado. Cada projeto tem as suas
//! abas e os seus logins, separados do navegador da pessoa.
//!
//! As páginas não falam com o Koda: o rótulo delas começa com `PREFIXO`, a capacidade do Tauri não as
//! inclui e `so_do_koda` recusa os comandos.
//!
//! Regra daqui: nunca chamar uma webview com `projetos` preso. Ela responde na thread principal, que
//! pode estar esperando o mesmo cadeado num aviso de carregamento.

use crate::navegador_agentes::{Nucleo, Paginas};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};
use tauri::webview::{DownloadEvent, NewWindowResponse, PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, State, Url, Webview, WebviewUrl, WebviewWindowBuilder};

const PREFIXO: &str = "nav-";
/// Cada aba é uma página viva na memória; daí em diante o link abre na aba atual.
const MAX_ABAS: usize = 8;
const INICIO: &str = include_str!("navegador_inicio.js");
const ACOES: &str = include_str!("navegador.js");

#[derive(Clone)]
struct Aba {
    /// Rótulo da webview.
    id: String,
    titulo: String,
    url: String,
    carregando: bool,
    /// Quantas navegações foram pedidas, começaram e viraram download, para saber se um clique levou a algum lugar.
    pedidas: u64,
    iniciadas: u64,
    baixadas: u64,
}

/// O lugar da página, em pixels da interface.
#[derive(Deserialize, Clone, Copy, PartialEq)]
pub struct Lugar {
    x: f64,
    y: f64,
    largura: f64,
    altura: f64,
    zoom: f64,
}

/// Enquanto ninguém mostrou a página, o agente a usa neste tamanho.
const PADRAO: Lugar = Lugar { x: 0.0, y: 0.0, largura: 1000.0, altura: 700.0, zoom: 1.0 };

impl Lugar {
    fn rect(&self) -> tauri::Rect {
        tauri::Rect {
            position: LogicalPosition::new(self.x.max(0.0), self.y.max(0.0)).into(),
            size: LogicalSize::new(self.largura.clamp(50.0, 8000.0), self.altura.clamp(50.0, 8000.0)).into(),
        }
    }
}

#[derive(Default)]
struct Projeto {
    abas: Vec<Aba>,
    ativa: usize,
    lugar: Option<Lugar>,
    visivel: bool,
    /// O agente está usando: a página ignora o mouse e o teclado da pessoa.
    travado: bool,
    /// Quem mostra a página: o número distingue uma tela nova da anterior.
    tela: u64,
}

#[derive(Default)]
pub struct Navegador {
    projetos: Mutex<HashMap<String, Projeto>>,
    muda: Condvar,
    /// Uma criação por vez: a tela e o agente podem abrir o mesmo projeto juntos.
    abrindo: Mutex<()>,
    agentes: std::sync::OnceLock<Arc<Nucleo>>,
}

/* ---------------- pastas ---------------- */

fn base(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("navegador"))
}

fn resumo(pasta: &str) -> [u8; 16] {
    Sha256::digest(pasta.as_bytes())[..16].try_into().unwrap()
}

/// Nome curto e fixo do projeto, para a pasta de dados e o rótulo.
fn chave(pasta: &str) -> String {
    resumo(pasta).iter().take(8).map(|b| format!("{b:02x}")).collect()
}

/// Cria a pasta fechada para os outros usuários: nela ficam os logins.
fn criar_pasta(p: &Path) -> Result<(), String> {
    std::fs::create_dir_all(p).map_err(erro_io)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(p, std::fs::Permissions::from_mode(0o700)).map_err(erro_io)?;
    }
    Ok(())
}

fn erro_io(e: std::io::Error) -> String {
    match e.kind() {
        std::io::ErrorKind::StorageFull => "Sem espaço em disco.".into(),
        std::io::ErrorKind::PermissionDenied => "Sem permissão para gravar na pasta de dados do Koda.".into(),
        _ => format!("Não consegui mexer nos arquivos do navegador: {e}"),
    }
}

/// O navegador de antes (specs/030) era baixado e ocupava uns 320 MB, com logins num formato que o
/// de agora não lê. Nada disso serve mais.
pub fn limpar_antigo(app: &AppHandle) {
    let Ok(b) = base(app) else { return };
    std::thread::spawn(move || {
        for p in ["motor", "chrome", "baixando", "s", "perfis"] {
            let _ = std::fs::remove_dir_all(b.join(p));
        }
    });
}

async fn bloqueando<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

fn so_principal(w: &Webview) -> Result<(), String> {
    if w.label() == "main" { Ok(()) } else { Err("só a janela principal usa o navegador".into()) }
}

/* ---------------- o que as páginas podem ---------------- */

pub fn e_pagina(rotulo: &str) -> bool {
    rotulo.starts_with(PREFIXO)
}

/// Só páginas da web, e nunca os endereços internos do Koda (no Windows eles são `http`).
pub(crate) fn endereco_ok(url: &str) -> bool {
    Url::parse(url).is_ok_and(|u| {
        matches!(u.scheme(), "http" | "https") && u.host_str().is_some_and(|h| !["tauri.localhost", "ipc.localhost", "asset.localhost"].contains(&h.to_ascii_lowercase().trim_end_matches('.')))
    })
}

/// Para onde uma página pode ir sozinha. `about`, `blob` e `data` aparecem em quadros dentro dela.
fn pode_ir(u: &Url) -> bool {
    matches!(u.scheme(), "about" | "blob" | "data") || endereco_ok(u.as_str())
}

/// Janelinha de login precisa continuar ligada à página que a abriu; o resto vira aba.
fn precisa_de_janela(u: &Url, com_tamanho: bool) -> bool {
    if com_tamanho || u.scheme() == "about" {
        return true;
    }
    let host = u.host_str().unwrap_or("").to_ascii_lowercase();
    let caminho = u.path().to_ascii_lowercase();
    ["accounts.", "login.", "auth.", "signin.", "appleid."].iter().any(|p| host.starts_with(p))
        || ["/oauth", "/authorize", "/__/auth/", "/signin", "/sso"].iter().any(|p| caminho.contains(p))
}

/* ---------------- abas ---------------- */

impl Navegador {
    fn na_aba(&self, pasta: &str, id: &str, f: impl FnOnce(&mut Aba)) {
        if let Some(a) = self.projetos.lock().unwrap().get_mut(pasta).and_then(|p| p.abas.iter_mut().find(|a| a.id == id)) {
            f(a);
        }
        self.muda.notify_all();
    }

    fn ativa(&self, pasta: &str) -> Option<Aba> {
        self.projetos.lock().unwrap().get(pasta).and_then(|p| p.abas.get(p.ativa).cloned())
    }

    /// Espera a aba ativa chegar a uma situação. `false` se o tempo acabou ou ela fechou.
    fn esperar(&self, pasta: &str, limite: Duration, f: impl Fn(&Aba) -> bool) -> bool {
        let fim = Instant::now() + limite;
        let mut p = self.projetos.lock().unwrap();
        loop {
            match p.get(pasta).and_then(|p| p.abas.get(p.ativa)) {
                None => return false,
                Some(a) if f(a) => return true,
                _ => {}
            }
            let falta = fim.saturating_duration_since(Instant::now());
            if falta.is_zero() {
                return false;
            }
            p = self.muda.wait_timeout(p, falta).unwrap().0;
        }
    }
}

fn webview(app: &AppHandle, pasta: &str) -> Result<Webview, String> {
    app.state::<Navegador>().ativa(pasta).and_then(|a| app.get_webview(&a.id)).ok_or("O navegador está fechado.".into())
}

fn lista(st: &Navegador, pasta: &str) -> Value {
    let p = st.projetos.lock().unwrap();
    let Some(p) = p.get(pasta) else { return json!([]) };
    p.abas.iter().enumerate().map(|(i, a)| json!({ "id": a.id, "titulo": a.titulo, "url": a.url, "carregando": a.carregando, "ativa": i == p.ativa })).collect()
}

fn avisar_abas(app: &AppHandle, pasta: &str) {
    let abas = lista(&app.state::<Navegador>(), pasta);
    let _ = app.emit_to("main", "navegador-abas", json!({ "pasta": pasta, "abas": abas }));
}

fn js_trava(sim: bool) -> String {
    format!("window[Symbol.for('koda.trava')]={sim}")
}

/// Cria uma aba e a põe na frente. Não pode rodar na thread principal.
fn nova_aba(app: &AppHandle, pasta: &str, url: Url) -> Result<(), String> {
    static N: AtomicU64 = AtomicU64::new(1);
    let id = format!("{PREFIXO}{}-{}", chave(pasta), N.fetch_add(1, Ordering::Relaxed));
    let janela = app.get_window("main").ok_or("A janela do Koda fechou.")?;
    let b = WebviewBuilder::new(&id, WebviewUrl::External(url.clone()))
        .focused(false)
        .disable_drag_drop_handler()
        .initialization_script(INICIO);
    let b = com_dados(b, app, pasta)?;
    let (a1, p1) = (app.clone(), pasta.to_string());
    let (a2, p2, i2) = (app.clone(), pasta.to_string(), id.clone());
    let (a3, p3) = (app.clone(), pasta.to_string());
    let (a4, p4) = (app.clone(), pasta.to_string());
    let (a5, p5, i5) = (app.clone(), pasta.to_string(), id.clone());
    let b = b
        .on_page_load(move |w, p| {
            let st = a1.state::<Navegador>();
            let (inicio, url) = (p.event() == PageLoadEvent::Started, p.url().to_string());
            st.na_aba(&p1, w.label(), |a| {
                a.carregando = inicio;
                a.iniciadas += inicio as u64;
                a.url = url;
            });
            if st.projetos.lock().unwrap().get(&p1).is_some_and(|p| p.travado) {
                let _ = w.eval(js_trava(true));
            }
            avisar_abas(&a1, &p1);
        })
        .on_document_title_changed(move |_, t| {
            a2.state::<Navegador>().na_aba(&p2, &i2, |a| a.titulo = t);
            avisar_abas(&a2, &p2);
        })
        .on_navigation(move |u| {
            let pode = pode_ir(u);
            if pode {
                a5.state::<Navegador>().na_aba(&p5, &i5, |a| a.pedidas += 1);
            }
            pode
        })
        .on_new_window(move |u, f| {
            if !pode_ir(&u) {
                return NewWindowResponse::Deny;
            }
            if precisa_de_janela(&u, f.size().is_some()) {
                return janelinha(&a3, &u, f);
            }
            let (app, pasta) = (a3.clone(), p3.clone());
            // Criar uma webview espera a thread principal, que está aqui.
            std::thread::spawn(move || {
                let cheio = app.state::<Navegador>().projetos.lock().unwrap().get(&pasta).is_some_and(|p| p.abas.len() >= MAX_ABAS);
                let _ = if cheio { webview(&app, &pasta).and_then(|w| w.navigate(u).map_err(|e| e.to_string())) } else { nova_aba(&app, &pasta, u) };
            });
            NewWindowResponse::Deny
        })
        .on_download(move |_, e| {
            match e {
                DownloadEvent::Requested { destination, .. } => {
                    // Sem pasta de downloads no sistema, ele iria para onde o Koda foi aberto.
                    if dirs::download_dir().is_none()
                        && let (Some(casa), Some(nome)) = (dirs::home_dir(), destination.file_name().map(|n| n.to_owned()))
                    {
                        *destination = casa.join(nome);
                    }
                    // Quem avisa pode ser outra aba: no WebKitGTK os downloads são do projeto todo.
                    let st = a4.state::<Navegador>();
                    for a in st.projetos.lock().unwrap().get_mut(&p4).into_iter().flat_map(|p| &mut p.abas) {
                        a.baixadas += 1;
                        a.carregando = false;
                    }
                    st.muda.notify_all();
                }
                DownloadEvent::Finished { path, success, .. } => {
                    let nome = path.as_ref().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().into_owned());
                    let _ = a4.emit_to("main", "navegador-baixou", json!({ "pasta": p4, "nome": nome, "ok": success }));
                }
                _ => {}
            }
            true
        });
    let st = app.state::<Navegador>();
    let (lugar, antes) = {
        let mut ps = st.projetos.lock().unwrap();
        let p = ps.entry(pasta.into()).or_default();
        let antes = p.ativa;
        // Entra antes de existir: o primeiro aviso de carregamento já precisa achá-la.
        p.abas.push(Aba { id: id.clone(), titulo: String::new(), url: url.to_string(), carregando: true, pedidas: 0, iniciadas: 0, baixadas: 0 });
        p.ativa = p.abas.len() - 1;
        (p.lugar.unwrap_or(PADRAO), antes)
    };
    let r = lugar.rect();
    if let Err(e) = janela.add_child(b, r.position, r.size) {
        let mut ps = st.projetos.lock().unwrap();
        if let Some(p) = ps.get_mut(pasta) {
            p.abas.retain(|a| a.id != id);
            p.ativa = antes.min(p.abas.len().saturating_sub(1));
        }
        return Err(format!("Não consegui abrir o navegador: {e}"));
    }
    #[cfg(target_os = "linux")]
    if let Some(w) = app.get_webview(&id) {
        let _ = w.with_webview(|v| baixar_o_que_nao_mostra(&v.inner()));
    }
    arrumar(app, pasta);
    avisar_abas(app, pasta);
    Ok(())
}

/// O WebKitGTK deixa sem resposta o link de um arquivo que ele não sabe mostrar; aqui ele vira download.
#[cfg(target_os = "linux")]
fn baixar_o_que_nao_mostra(v: &webkit2gtk::WebView) {
    use gtk::glib::object::Cast;
    use webkit2gtk::{PolicyDecisionExt, PolicyDecisionType, ResponsePolicyDecision, ResponsePolicyDecisionExt, WebViewExt};
    v.connect_decide_policy(|_, d, tipo| match d.downcast_ref::<ResponsePolicyDecision>() {
        Some(r) if tipo == PolicyDecisionType::Response && !r.is_mime_type_supported() => {
            d.download();
            true
        }
        _ => false,
    });
}

/// Onde ficam os logins do projeto. O WKWebView não aceita pasta, só um identificador.
#[cfg(target_os = "macos")]
fn com_dados(b: WebviewBuilder<tauri::Wry>, _app: &AppHandle, pasta: &str) -> Result<WebviewBuilder<tauri::Wry>, String> {
    Ok(b.profile_identifier(resumo(pasta)))
}
#[cfg(not(target_os = "macos"))]
fn com_dados(b: WebviewBuilder<tauri::Wry>, app: &AppHandle, pasta: &str) -> Result<WebviewBuilder<tauri::Wry>, String> {
    let d = base(app)?.join("paginas").join(chave(pasta));
    criar_pasta(&d)?;
    Ok(b.data_directory(d))
}

/// Janela de login aberta por uma página. Fecha sozinha quando o site manda.
fn janelinha(app: &AppHandle, u: &Url, f: tauri::webview::NewWindowFeatures) -> NewWindowResponse<tauri::Wry> {
    static N: AtomicU64 = AtomicU64::new(1);
    let id = format!("{PREFIXO}janela-{}", N.fetch_add(1, Ordering::Relaxed));
    let w = WebviewWindowBuilder::new(app, &id, WebviewUrl::External(Url::parse("about:blank").unwrap()))
        .title(u.host_str().unwrap_or("Koda"))
        .inner_size(520.0, 680.0)
        .window_features(f)
        .on_navigation(pode_ir)
        // O endereço fica à vista: é numa janela destas que se digita senha.
        .on_page_load(|w, p| {
            let _ = w.set_title(p.url().host_str().unwrap_or("Koda"));
        })
        .build();
    match w {
        Ok(window) => {
            #[cfg(target_os = "linux")]
            {
                let w2 = window.clone();
                let _ = window.with_webview(move |v| {
                    // O `window.close()` do site destrói a página e deixaria a janela vazia.
                    use gtk::prelude::WidgetExt;
                    v.inner().connect_destroy(move |_| { let _ = w2.close(); });
                });
            }
            NewWindowResponse::Create { window }
        }
        Err(_) => NewWindowResponse::Deny,
    }
}

/// Põe a aba ativa no lugar dela e esconde as outras.
fn arrumar(app: &AppHandle, pasta: &str) {
    let (abas, ativa, lugar, visivel) = {
        let st = app.state::<Navegador>();
        let ps = st.projetos.lock().unwrap();
        let Some(p) = ps.get(pasta) else { return };
        (p.abas.iter().map(|a| a.id.clone()).collect::<Vec<_>>(), p.ativa, p.lugar.unwrap_or(PADRAO), p.visivel)
    };
    for (i, id) in abas.iter().enumerate() {
        let Some(w) = app.get_webview(id) else { continue };
        if i == ativa {
            let _ = w.set_bounds(lugar.rect());
            let _ = w.set_zoom(lugar.zoom.clamp(0.2, 2.0));
        }
        let _ = if i == ativa && visivel { w.show() } else { w.hide() };
    }
}

/// Abre o navegador do projeto se ele estiver fechado. Devolve se abriu agora.
fn garantir(app: &AppHandle, pasta: &str, url: Option<Url>) -> Result<bool, String> {
    let st = app.state::<Navegador>();
    let _uma = st.abrindo.lock().unwrap();
    if st.ativa(pasta).is_some() {
        return Ok(false);
    }
    nova_aba(app, pasta, url.unwrap_or_else(|| Url::parse("about:blank").unwrap()))?;
    Ok(true)
}

fn fechar_aba(app: &AppHandle, pasta: &str, id: &str) {
    {
        let st = app.state::<Navegador>();
        let mut ps = st.projetos.lock().unwrap();
        let Some(p) = ps.get_mut(pasta) else { return };
        let Some(i) = p.abas.iter().position(|a| a.id == id) else { return };
        p.abas.remove(i);
        if p.ativa > i || p.ativa >= p.abas.len() {
            p.ativa = p.ativa.saturating_sub(1);
        }
        st.muda.notify_all();
    }
    if let Some(w) = app.get_webview(id) {
        let _ = w.close();
    }
    arrumar(app, pasta);
    avisar_abas(app, pasta);
}

/* ---------------- comandos da interface ---------------- */

/// Mostra o navegador do projeto naquele lugar. Devolve o número desta tela.
#[tauri::command]
pub async fn navegador_mostrar(app: AppHandle, janela: Webview, pasta: String, lugar: Lugar, inicial: Option<String>) -> Result<u64, String> {
    so_principal(&janela)?;
    static N: AtomicU64 = AtomicU64::new(1);
    let n = N.fetch_add(1, Ordering::Relaxed);
    bloqueando(move || {
        {
            let st = app.state::<Navegador>();
            let mut ps = st.projetos.lock().unwrap();
            let p = ps.entry(pasta.clone()).or_default();
            (p.lugar, p.visivel, p.tela) = (Some(lugar), true, n);
        }
        let url = inicial.filter(|u| endereco_ok(u)).and_then(|u| Url::parse(&u).ok());
        if !garantir(&app, &pasta, url)? {
            arrumar(&app, &pasta);
            avisar_abas(&app, &pasta);
        }
        Ok(n)
    })
    .await
}

/// Acompanha o painel. `false` se outra tela assumiu a página. Sem `lugar`, só esconde.
#[tauri::command]
pub async fn navegador_posicionar(app: AppHandle, janela: Webview, pasta: String, tela: u64, lugar: Option<Lugar>) -> Result<bool, String> {
    so_principal(&janela)?;
    bloqueando(move || {
        {
            let st = app.state::<Navegador>();
            let mut ps = st.projetos.lock().unwrap();
            let Some(p) = ps.get_mut(&pasta).filter(|p| p.tela == tela) else { return Ok(false) };
            p.visivel = lugar.is_some();
            p.lugar = lugar.or(p.lugar);
        }
        arrumar(&app, &pasta);
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn navegador_ir(app: AppHandle, janela: Webview, pasta: String, acao: String, valor: Option<String>) -> Result<(), String> {
    so_principal(&janela)?;
    bloqueando(move || {
        let valor = valor.unwrap_or_default();
        let feito = match acao.as_str() {
            "abrir" if !endereco_ok(&valor) => return Err("Só abro endereços http e https.".into()),
            "abrir" => webview(&app, &pasta)?.navigate(Url::parse(&valor).map_err(|e| e.to_string())?),
            "voltar" => webview(&app, &pasta)?.eval("history.back()"),
            "avancar" => webview(&app, &pasta)?.eval("history.forward()"),
            "recarregar" => webview(&app, &pasta)?.reload(),
            "focar" => webview(&app, &pasta)?.set_focus(),
            "aba" => {
                if let Some(p) = app.state::<Navegador>().projetos.lock().unwrap().get_mut(&pasta) {
                    p.ativa = p.abas.iter().position(|a| a.id == valor).unwrap_or(p.ativa);
                }
                arrumar(&app, &pasta);
                avisar_abas(&app, &pasta);
                Ok(())
            }
            "fechar-aba" => {
                fechar_aba(&app, &pasta, &valor);
                Ok(())
            }
            _ => return Err("pedido desconhecido".into()),
        };
        feito.map_err(|e| e.to_string())
    })
    .await
}

/// As abas com o endereço de agora: muita página troca o endereço sem carregar de novo.
#[tauri::command]
pub async fn navegador_abas(app: AppHandle, janela: Webview, pasta: String) -> Result<Value, String> {
    so_principal(&janela)?;
    bloqueando(move || {
        let st = app.state::<Navegador>();
        if let Some(a) = st.ativa(&pasta).filter(|a| !a.carregando)
            && let Some(u) = app.get_webview(&a.id).and_then(|w| w.url().ok())
        {
            st.na_aba(&pasta, &a.id, |a| if !a.carregando { a.url = u.to_string() });
        }
        Ok(lista(&st, &pasta))
    })
    .await
}

/// O agente está usando (`true`): a página para de atender a pessoa até ela assumir.
#[tauri::command]
pub async fn navegador_travar(app: AppHandle, janela: Webview, st: State<'_, Navegador>, pasta: String, sim: bool) -> Result<(), String> {
    so_principal(&janela)?;
    let abas: Vec<String> = {
        let mut ps = st.projetos.lock().unwrap();
        let p = ps.entry(pasta).or_default();
        p.travado = sim;
        p.abas.iter().map(|a| a.id.clone()).collect()
    };
    for w in abas.iter().filter_map(|id| app.get_webview(id)) {
        let _ = w.eval(js_trava(sim));
    }
    Ok(())
}

/// Fecha as páginas do projeto e libera a memória. Os logins ficam.
#[tauri::command]
pub async fn navegador_fechar(app: AppHandle, janela: Webview, pasta: String) -> Result<(), String> {
    so_principal(&janela)?;
    bloqueando(move || {
        fechar_tudo(&app, &pasta);
        Ok(())
    })
    .await
}

fn fechar_tudo(app: &AppHandle, pasta: &str) {
    let st = app.state::<Navegador>();
    let abas = st.projetos.lock().unwrap().remove(pasta).map(|p| p.abas).unwrap_or_default();
    st.muda.notify_all();
    for w in abas.iter().filter_map(|a| app.get_webview(&a.id)) {
        let _ = w.close();
    }
}

/// Logins, dados e cache do projeto. Quem apaga é o próprio navegador: os arquivos podem estar em uso.
#[tauri::command]
pub async fn navegador_apagar_logins(app: AppHandle, janela: Webview, pasta: String) -> Result<(), String> {
    so_principal(&janela)?;
    bloqueando(move || {
        // Com a página ainda aberta: fechada, outro processo assumiria a pasta e o de antes gravaria de
        // volta. Sai do site primeiro, para ele não guardar nada no meio.
        garantir(&app, &pasta, None)?;
        let st = app.state::<Navegador>();
        let ativa = st.ativa(&pasta).map(|a| a.id);
        let outras: Vec<String> = st.projetos.lock().unwrap().get(&pasta).map(|p| p.abas.iter().map(|a| a.id.clone()).filter(|i| Some(i) != ativa.as_ref()).collect()).unwrap_or_default();
        for id in outras {
            fechar_aba(&app, &pasta, &id);
        }
        let w = webview(&app, &pasta)?;
        let _ = w.navigate(Url::parse("about:blank").unwrap());
        std::thread::sleep(Duration::from_millis(400));
        let r = w.clear_all_browsing_data().map_err(|e| format!("Não consegui apagar: {e}"));
        std::thread::sleep(Duration::from_millis(800));
        fechar_tudo(&app, &pasta);
        r
    })
    .await
}

/* ---------------- agentes (specs/031) ---------------- */

/// As páginas de verdade, para as ferramentas dos agentes.
struct Reais(AppHandle);

const RESPOSTA: Duration = Duration::from_secs(15);

impl Reais {
    fn st(&self) -> State<'_, Navegador> {
        self.0.state()
    }
}

impl Paginas for Reais {
    fn abrir(&self, pasta: &str, url: &str) -> Result<(), String> {
        let u = Url::parse(url).map_err(|e| e.to_string())?;
        let st = self.st();
        let antes = if garantir(&self.0, pasta, Some(u.clone()))? {
            Aba { iniciadas: 0, baixadas: 0, ..st.ativa(pasta).ok_or("O navegador fechou.")? }
        } else {
            let antes = st.ativa(pasta).ok_or("O navegador fechou.")?;
            let w = webview(&self.0, pasta)?;
            let sem = |u: &Url| { let mut u = u.clone(); u.set_fragment(None); u };
            let mesma = u.fragment().is_some() && w.url().is_ok_and(|a| sem(&a) == sem(&u));
            w.navigate(u).map_err(|e| e.to_string())?;
            if mesma {
                std::thread::sleep(Duration::from_millis(300));
                return Ok(());
            }
            antes
        };
        // A página em branco do começo, atrasada, não é a pedida.
        let mudou = |a: &Aba| a.id != antes.id || (a.iniciadas > antes.iniciadas && a.url != "about:blank") || a.baixadas > antes.baixadas;
        if !st.esperar(pasta, Duration::from_secs(30), mudou) {
            return Err("O site demorou demais para responder.".into());
        }
        if st.ativa(pasta).is_some_and(|a| a.id == antes.id && a.baixadas > antes.baixadas) {
            return Err("Isso é um arquivo, não uma página: foi para a pasta de downloads da pessoa.".into());
        }
        // Página que nunca termina de carregar já dá para ler.
        st.esperar(pasta, Duration::from_secs(12), |a| !a.carregando);
        Ok(())
    }

    fn endereco(&self, pasta: &str) -> Result<String, String> {
        garantir(&self.0, pasta, None)?;
        Ok(webview(&self.0, pasta)?.url().map_err(|e| e.to_string())?.to_string())
    }

    fn rodar(&self, pasta: &str, chamada: &str) -> Result<Value, String> {
        // Antes do primeiro carregamento a resposta se perderia.
        self.st().esperar(pasta, Duration::from_secs(5), |a| a.iniciadas > 0);
        let js = format!("(()=>{{try{{{ACOES}\nreturn JSON.stringify({{ok:{chamada}??null}})}}catch(e){{return JSON.stringify({{erro:String(e?.message??e)}})}}}})()");
        let (tx, rx) = std::sync::mpsc::channel();
        webview(&self.0, pasta)?.eval_with_callback(js, move |r| { let _ = tx.send(r); }).map_err(|e| e.to_string())?;
        let r = rx.recv_timeout(RESPOSTA).map_err(|_| "A página não respondeu. Pode haver um aviso dela esperando a pessoa.")?;
        resposta(&r)
    }

    /// Depois de mexer na página: se isso a levou para outro lugar, espera chegar.
    fn agir(&self, pasta: &str, chamada: &str) -> Result<(), String> {
        let st = self.st();
        let antes = st.ativa(pasta).ok_or("O navegador fechou.")?;
        self.rodar(pasta, chamada)?;
        std::thread::sleep(Duration::from_millis(250));
        let chegou = |a: &Aba| a.id != antes.id || a.iniciadas > antes.iniciadas || a.baixadas > antes.baixadas;
        // O pedido também pode ser de um quadro dentro da página, que não avisa: por isso o limite curto.
        if st.ativa(pasta).is_some_and(|a| a.id == antes.id && a.pedidas > antes.pedidas) {
            st.esperar(pasta, Duration::from_secs(4), chegou);
        }
        if st.ativa(pasta).is_some_and(|a| chegou(&a)) {
            st.esperar(pasta, Duration::from_secs(10), |a| !a.carregando);
        }
        Ok(())
    }

    #[cfg(target_os = "linux")]
    fn imagem(&self, pasta: &str) -> Result<Vec<u8>, String> {
        use webkit2gtk::WebViewExt;
        let (tx, rx) = std::sync::mpsc::channel();
        webview(&self.0, pasta)?
            .with_webview(move |w| {
                w.inner().snapshot(webkit2gtk::SnapshotRegion::Visible, webkit2gtk::SnapshotOptions::NONE, None::<&gtk::gio::Cancellable>, move |r| {
                    let _ = tx.send(r.map_err(|e| e.to_string()).and_then(|s| {
                        let s = gtk::cairo::ImageSurface::try_from(s).map_err(|_| "imagem vazia")?;
                        let p = gtk::gdk::pixbuf_get_from_surface(&s, 0, 0, s.width(), s.height()).ok_or("imagem vazia")?;
                        p.save_to_bufferv("jpeg", &[("quality", "60")]).map_err(|e| e.to_string())
                    }));
                });
            })
            .map_err(|e| e.to_string())?;
        rx.recv_timeout(RESPOSTA).map_err(|_| "a página não respondeu".to_string()).and_then(|r| r).map_err(|e| format!("Não consegui tirar a imagem: {e}"))
    }
    #[cfg(not(target_os = "linux"))]
    fn imagem(&self, _: &str) -> Result<Vec<u8>, String> {
        Err("Neste sistema ainda não há imagem da página. Use navegador_ler.".into())
    }
}

/// O resultado vem como texto JSON dentro de JSON: a forma que é igual nos três sistemas.
fn resposta(r: &str) -> Result<Value, String> {
    let v = serde_json::from_str::<Value>(r).ok().and_then(|v| serde_json::from_str::<Value>(v.as_str()?).ok());
    match v {
        Some(mut v) if v.get("ok").is_some() => Ok(v["ok"].take()),
        Some(v) => Err(v["erro"].as_str().unwrap_or("A página recusou o pedido.").to_string()),
        None => Err("A página não respondeu. Tente ler de novo.".into()),
    }
}

fn agentes(app: &AppHandle) -> Result<Arc<Nucleo>, String> {
    let b = base(app)?;
    criar_pasta(&b)?;
    let app2 = app.clone();
    Ok(app.state::<Navegador>().agentes.get_or_init(|| Nucleo::novo(b, Box::new(Reais(app.clone())), Box::new(move |nome, dados| {
        let _ = app2.emit_to("main", nome, dados);
    }))).clone())
}

/// Endereço e segredo das ferramentas desta conversa.
#[tauri::command]
pub fn navegador_agente_ligar(app: AppHandle, janela: Webview, local_id: String, pasta: String) -> Result<(String, String), String> {
    so_principal(&janela)?;
    agentes(&app)?.ligar(&local_id, &pasta)
}

#[tauri::command]
pub fn navegador_agente_decidir(app: AppHandle, janela: Webview, pedido: String, permitir: bool, sempre: bool) -> Result<(), String> {
    so_principal(&janela)?;
    agentes(&app)?.decidir(&pedido, permitir, sempre)
}

#[tauri::command]
pub fn navegador_agente_parou(app: AppHandle, janela: Webview, local_id: String) -> Result<(), String> {
    so_principal(&janela)?;
    agentes(&app)?.parou(&local_id);
    Ok(())
}

/// A pessoa assume (`true`) ou devolve (`false`) o controle do navegador do projeto.
#[tauri::command]
pub fn navegador_controle(app: AppHandle, janela: Webview, pasta: String, pessoa: bool) -> Result<(), String> {
    so_principal(&janela)?;
    agentes(&app)?.controlar(&pasta, pessoa);
    Ok(())
}

/// Esquece os sites que a pessoa liberou para os agentes neste projeto.
#[tauri::command]
pub fn navegador_esquecer_sites(app: AppHandle, janela: Webview, pasta: String) -> Result<(), String> {
    so_principal(&janela)?;
    agentes(&app)?.esquecer_sites(&pasta)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn so_paginas_da_web() {
        for u in ["http://localhost:3000", "https://exemplo.com/a?b=c", "http://app.localhost"] {
            assert!(endereco_ok(u), "{u}");
        }
        for u in ["file:///etc/passwd", "tauri://localhost", "http://tauri.localhost/", "http://TAURI.localhost./", "https://ipc.localhost/x", "javascript:alert(1)", "--help", "", "data:text/html,oi"] {
            assert!(!endereco_ok(u), "{u}");
        }
        let ir = |u: &str| pode_ir(&Url::parse(u).unwrap());
        assert!(ir("about:blank") && ir("blob:https://a.com/1") && ir("https://a.com"));
        assert!(!ir("file:///etc/passwd") && !ir("tauri://localhost") && !ir("http://tauri.localhost") && !ir("mailto:a@b.c"));
    }

    #[test]
    fn login_abre_janela_e_link_abre_aba() {
        let j = |u: &str| precisa_de_janela(&Url::parse(u).unwrap(), false);
        for u in ["about:blank", "https://accounts.google.com/o/oauth2/auth", "https://github.com/login/oauth/authorize?x=1", "https://p.firebaseapp.com/__/auth/handler"] {
            assert!(j(u), "{u}");
        }
        for u in ["https://exemplo.com/noticia", "http://localhost:3000/sobre", "https://exemplo.com/?u=/oauth"] {
            assert!(!j(u), "{u}");
        }
        assert!(precisa_de_janela(&Url::parse("https://a.com").unwrap(), true));
    }

    #[test]
    fn projeto_vira_nome_curto_e_fixo() {
        assert_eq!(chave("/home/eu/projeto").len(), 16);
        assert_eq!(chave("/a"), chave("/a"));
        assert_ne!(chave("/a"), chave("/b"));
        assert!(e_pagina(&format!("{PREFIXO}x")) && !e_pagina("main") && !e_pagina("painel"));
    }

    #[test]
    fn le_a_resposta_da_pagina() {
        assert_eq!(resposta(r#""{\"ok\":{\"a\":1}}""#).unwrap()["a"], 1);
        assert_eq!(resposta(r#""{\"ok\":null}""#).unwrap(), Value::Null);
        assert_eq!(resposta(r#""{\"erro\":\"x\"}""#).unwrap_err(), "x");
        for r in ["", "null", "{}", "\"lixo\""] {
            assert!(resposta(r).is_err(), "{r}");
        }
    }
}
