//! Navegador integrado, opcional (specs/030).
//!
//! O motor é o agent-browser (Apache-2.0): um programa pequeno que controla um Chrome sem janela e
//! transmite a página como imagens. Nada disso vem no instalador: a pessoa baixa se quiser.
//! Cada projeto tem o seu navegador, com perfil próprio, separado do navegador da pessoa.

use crate::navegador_agentes::Nucleo;
use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::ipc::Channel;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};
use tokio_tungstenite::tungstenite::Message;

const MOTOR_VERSAO: &str = "0.45.1";
const MOTOR_URL: &str = "https://github.com/vercel-labs/agent-browser/releases/download";
const CHROME_JSON: &str = "https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json";
const CHROME_URL: &str = "https://storage.googleapis.com/chrome-for-testing-public/";

/// Arquivo do motor neste sistema e o SHA-256 dele, conferido antes de usar.
fn motor_do_sistema() -> Option<(&'static str, &'static str)> {
    Some(match (std::env::consts::OS, std::env::consts::ARCH) {
        ("linux", "x86_64") => ("agent-browser-linux-x64", "02a8212b11c45807eea77cee4dd3cd394f5b7574106d3b7f9d289fc23b934603"),
        ("linux", "aarch64") => ("agent-browser-linux-arm64", "dfb777dc8730ed24ddbb9f832265307d3027c302660a04bd6c83f60fc7dc78c3"),
        ("macos", "aarch64") => ("agent-browser-darwin-arm64", "2d066f18d715ef7e89eb5bd4026cd2a266e9532c9e1dcd07fe018bdf87183fc7"),
        ("macos", "x86_64") => ("agent-browser-darwin-x64", "8bedfd15ffc822f171ea835272d2afb0524489ecbf1204ea4d52d8c8dcf17e7b"),
        ("windows", "x86_64") => ("agent-browser-win32-x64.exe", "a90d64f8b010b0fcba570b4835ccbf8e5b6ca3b0ac9bc325ecb03fa96b19fa29"),
        _ => return None,
    })
}

fn chrome_plataforma() -> &'static str {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("linux", "aarch64") => "linux-arm64",
        ("macos", "aarch64") => "mac-arm64",
        ("macos", _) => "mac-x64",
        ("windows", _) => "win64",
        _ => "linux64",
    }
}

#[derive(Default)]
pub struct Navegador {
    /// Quem está mostrando cada projeto: o número distingue uma tela nova da anterior.
    telas: Mutex<HashMap<String, (u64, UnboundedSender<String>)>>,
    baixando: Mutex<Option<tauri::async_runtime::JoinHandle<Result<(), String>>>>,
    agentes: std::sync::OnceLock<Arc<Nucleo>>,
    /// Só há o que encerrar na saída se algum navegador foi aberto.
    usado: AtomicBool,
}

/* ---------------- pastas ---------------- */

fn base(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("navegador"))
}

fn motor(base: &Path) -> PathBuf {
    base.join("motor").join(if cfg!(windows) { "agent-browser.exe" } else { "agent-browser" })
}

/// Nome do projeto para o motor: só letras e números, curto (o caminho do soquete tem limite).
pub(crate) fn chave(pasta: &str) -> String {
    Sha256::digest(pasta.as_bytes()).iter().take(8).map(|b| format!("{b:02x}")).collect()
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

/* ---------------- Chrome ---------------- */

/// Chrome já instalado. Os do Snap ficam de fora: não conseguem usar a pasta de dados do Koda.
fn chrome_do_sistema() -> Option<PathBuf> {
    #[cfg(target_os = "macos")]
    let fixos: Vec<PathBuf> = ["Google Chrome", "Chromium", "Brave Browser", "Microsoft Edge"]
        .iter()
        .map(|n| PathBuf::from(format!("/Applications/{n}.app/Contents/MacOS/{n}")))
        .collect();
    #[cfg(windows)]
    let fixos: Vec<PathBuf> = ["ProgramFiles", "ProgramFiles(x86)", "LocalAppData"]
        .iter()
        .filter_map(std::env::var_os)
        .flat_map(|d| {
            [r"Google\Chrome\Application\chrome.exe", r"BraveSoftware\Brave-Browser\Application\brave.exe", r"Microsoft\Edge\Application\msedge.exe"]
                .map(|r| PathBuf::from(&d).join(r))
        })
        .collect();
    #[cfg(not(any(target_os = "macos", windows)))]
    let fixos: Vec<PathBuf> = ["google-chrome-stable", "google-chrome", "chromium", "brave", "brave-browser", "microsoft-edge-stable"]
        .iter()
        .filter_map(|n| which::which(n).ok())
        .filter(|p| !p.starts_with("/snap"))
        .collect();
    fixos.into_iter().find(|p| p.is_file())
}

/// O baixado pelo Koda: `chrome/<versão>/chrome-headless-shell-<plataforma>/chrome-headless-shell`.
fn chrome_baixado(base: &Path) -> Option<(PathBuf, String)> {
    let nome = if cfg!(windows) { "chrome-headless-shell.exe" } else { "chrome-headless-shell" };
    std::fs::read_dir(base.join("chrome")).ok()?.flatten().find_map(|d| {
        let p = d.path().join(format!("chrome-headless-shell-{}", chrome_plataforma())).join(nome);
        p.is_file().then(|| (p, d.file_name().to_string_lossy().into_owned()))
    })
}

fn chrome(base: &Path) -> Option<PathBuf> {
    chrome_baixado(base).map(|(p, _)| p).or_else(chrome_do_sistema)
}

/* ---------------- situação, baixar e remover ---------------- */

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Info {
    /// Existe motor para este sistema.
    suportado: bool,
    pronto: bool,
    /// Chrome da pessoa que será aproveitado, se houver.
    chrome_do_sistema: Option<String>,
    chrome_versao: Option<String>,
    tamanho: u64,
    /// Projetos com login guardado.
    perfis: usize,
}

fn tamanho(p: &Path) -> u64 {
    let Ok(m) = p.symlink_metadata() else { return 0 };
    if !m.is_dir() {
        return m.len();
    }
    std::fs::read_dir(p).map(|d| d.flatten().map(|e| tamanho(&e.path())).sum()).unwrap_or(0)
}

#[tauri::command]
pub async fn navegador_info(app: AppHandle) -> Result<Info, String> {
    let b = base(&app)?;
    bloqueando(move || {
        let baixado = chrome_baixado(&b);
        let sistema = chrome_do_sistema();
        Ok(Info {
            suportado: motor_do_sistema().is_some(),
            pronto: motor(&b).is_file() && (baixado.is_some() || sistema.is_some()),
            chrome_do_sistema: if baixado.is_some() { None } else { sistema.map(|p| p.to_string_lossy().into()) },
            chrome_versao: baixado.map(|(_, v)| v),
            tamanho: tamanho(&b.join("motor")) + tamanho(&b.join("chrome")),
            perfis: std::fs::read_dir(b.join("perfis")).map(|d| d.count()).unwrap_or(0),
        })
    })
    .await
}

async fn bloqueando<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

fn so_principal(w: &WebviewWindow) -> Result<(), String> {
    if w.label() == "main" { Ok(()) } else { Err("só a janela principal usa o navegador".into()) }
}

#[derive(Serialize, Clone)]
struct Progresso {
    etapa: &'static str,
    baixado: u64,
    total: Option<u64>,
}

fn erro_rede(_: reqwest::Error) -> String {
    "O download falhou. Confira a internet e tente de novo.".into()
}

/// Baixa para `destino` e devolve o SHA-256 do que foi gravado.
async fn baixar(avisar: &(impl Fn(Progresso) + Sync), http: &reqwest::Client, url: &str, destino: &Path, etapa: &'static str) -> Result<String, String> {
    use std::io::Write;
    let mut r = http.get(url).send().await.and_then(|r| r.error_for_status()).map_err(erro_rede)?;
    let total = r.content_length();
    let mut arq = std::fs::File::create(destino).map_err(erro_io)?;
    let (mut soma, mut baixado, mut avisado) = (Sha256::new(), 0u64, 0u64);
    while let Some(parte) = r.chunk().await.map_err(erro_rede)? {
        arq.write_all(&parte).map_err(erro_io)?;
        soma.update(&parte);
        baixado += parte.len() as u64;
        if baixado - avisado >= 1024 * 1024 || Some(baixado) == total {
            avisado = baixado;
            avisar(Progresso { etapa, baixado, total });
        }
    }
    Ok(soma.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

/// Versão estável e endereço do Chrome sem janela, no anúncio do Google.
fn chrome_do_anuncio(anuncio: &Value, plataforma: &str) -> Option<(String, String)> {
    let e = &anuncio["channels"]["Stable"];
    let versao = e["version"].as_str().filter(|v| !v.is_empty() && v.chars().all(|c| c.is_ascii_digit() || c == '.'))?;
    let url = e["downloads"]["chrome-headless-shell"]
        .as_array()?
        .iter()
        .find(|d| d["platform"] == plataforma)?["url"]
        .as_str()
        .filter(|u| u.starts_with(CHROME_URL))?;
    Some((versao.into(), url.into()))
}

/// Baixa e confere tudo em `baixando/`. Devolve a versão do Chrome, se precisou baixar um.
async fn preparar(b: &Path, com_chrome: bool, avisar: impl Fn(Progresso) + Sync) -> Result<Option<String>, String> {
    let (arquivo, sha) = motor_do_sistema().ok_or("Ainda não há navegador integrado para este sistema.")?;
    // O updater usa o mesmo provedor; se ele já registrou, o erro não importa.
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let http = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(20))
        .read_timeout(Duration::from_secs(60))
        .build()
        .map_err(erro_rede)?;
    let tmp = b.join("baixando");
    let _ = std::fs::remove_dir_all(&tmp);
    criar_pasta(b)?;
    criar_pasta(&tmp)?;

    let novo = tmp.join("motor");
    if baixar(&avisar, &http, &format!("{MOTOR_URL}/v{MOTOR_VERSAO}/{arquivo}"), &novo, "motor").await? != sha {
        return Err("O arquivo baixado não confere com o original. Nada foi instalado.".into());
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&novo, std::fs::Permissions::from_mode(0o755)).map_err(erro_io)?;
    }

    if !com_chrome {
        return Ok(None);
    }
    let anuncio = http.get(CHROME_JSON).send().await.and_then(|r| r.error_for_status()).map_err(erro_rede)?.bytes().await.map_err(erro_rede)?;
    let (versao, url) = serde_json::from_slice(&anuncio)
        .ok()
        .and_then(|a| chrome_do_anuncio(&a, chrome_plataforma()))
        .ok_or("Não achei o Chrome para este sistema. Instale o Chrome ou o Chromium e tente de novo.")?;
    let zip = tmp.join("chrome.zip");
    baixar(&avisar, &http, &url, &zip, "chrome").await?;
    avisar(Progresso { etapa: "abrindo", baixado: 0, total: None });
    bloqueando(move || {
        let arq = std::fs::File::open(zip).map_err(erro_io)?;
        zip::ZipArchive::new(arq).and_then(|mut z| z.extract(tmp.join("chrome"))).map_err(|_| "O Chrome baixado veio com defeito. Tente de novo.".to_string())
    })
    .await?;
    Ok(Some(versao))
}

/// Põe no lugar o que `preparar` deixou pronto.
fn trocar(b: &Path, versao: Option<String>) -> Result<(), String> {
    let tmp = b.join("baixando");
    std::fs::create_dir_all(b.join("motor")).map_err(erro_io)?;
    std::fs::rename(tmp.join("motor"), motor(b)).map_err(erro_io)?;
    if let Some(v) = versao {
        apagar(&b.join("chrome"))?;
        std::fs::create_dir_all(b.join("chrome")).map_err(erro_io)?;
        std::fs::rename(tmp.join("chrome"), b.join("chrome").join(v)).map_err(erro_io)?;
    }
    Ok(())
}

async fn instalar(app: AppHandle, b: PathBuf) -> Result<(), String> {
    let com_chrome = chrome_do_sistema().is_none();
    let versao = preparar(&b, com_chrome, |p| { let _ = app.emit_to("main", "navegador-progresso", p); }).await?;
    // Só mexe no que está em uso depois de ter tudo pronto.
    fechar_todos(&app).await;
    bloqueando(move || trocar(&b, versao)).await
}

#[tauri::command]
pub async fn navegador_baixar(app: AppHandle, janela: WebviewWindow) -> Result<(), String> {
    so_principal(&janela)?;
    let b = base(&app)?;
    let st = app.state::<Navegador>();
    let (tx, rx) = tokio::sync::oneshot::channel();
    {
        let mut vaga = st.baixando.lock().unwrap();
        if vaga.is_some() {
            return Err("O download já está em andamento.".into());
        }
        let (app, b) = (app.clone(), b.clone());
        *vaga = Some(tauri::async_runtime::spawn(async move {
            let r = instalar(app, b).await;
            let _ = tx.send(());
            r
        }));
    }
    // Cancelar derruba a tarefa, e com ela o canal.
    let terminou = rx.await.is_ok();
    let tarefa = st.baixando.lock().unwrap().take();
    let r = match tarefa {
        Some(t) if terminou => t.await.map_err(|_| "Download cancelado.".to_string()).and_then(|r| r),
        _ => Err("Download cancelado.".into()),
    };
    let _ = std::fs::remove_dir_all(b.join("baixando"));
    r
}

#[tauri::command]
pub fn navegador_cancelar(janela: WebviewWindow, st: State<Navegador>) -> Result<(), String> {
    so_principal(&janela)?;
    if let Some(t) = st.baixando.lock().unwrap().as_ref() {
        t.abort();
    }
    Ok(())
}

#[tauri::command]
pub async fn navegador_remover(app: AppHandle, janela: WebviewWindow, logins: bool) -> Result<(), String> {
    so_principal(&janela)?;
    if app.state::<Navegador>().baixando.lock().unwrap().is_some() {
        return Err("Espere o download terminar ou cancele.".into());
    }
    fechar_todos(&app).await;
    let b = base(&app)?;
    bloqueando(move || {
        for p in ["motor", "chrome", "baixando"].into_iter().chain(logins.then_some("perfis")) {
            apagar(&b.join(p))?;
        }
        Ok(())
    })
    .await
}

fn apagar(p: &Path) -> Result<(), String> {
    match std::fs::remove_dir_all(p) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(erro_io(e)),
        _ => Ok(()),
    }
}

/* ---------------- comandos do motor ---------------- */

fn comando(b: &Path, sessao: &str, args: &[&str]) -> Result<std::process::Command, String> {
    let s = b.join("s");
    criar_pasta(&s)?;
    // Arquivo próprio: o do usuário e o da pasta do projeto não mudam o navegador do Koda.
    let cfg = s.join("config.json");
    if !cfg.exists() {
        std::fs::write(&cfg, "{}").map_err(erro_io)?;
    }
    let mut c = crate::ambiente::comando(motor(b));
    for (k, _) in std::env::vars_os() {
        let n = k.to_string_lossy();
        if n.starts_with("AGENT_BROWSER_") || n == "CLAUDECODE" || n.starts_with("CLAUDE_CODE_") {
            c.env_remove(&k);
        }
    }
    c.args(["--json", "--session", sessao]).args(args).current_dir(&s).env("AGENT_BROWSER_SOCKET_DIR", &s).env("AGENT_BROWSER_CONFIG", &cfg);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    Ok(c)
}

/// Roda um comando curto do motor e devolve o `data` da resposta.
pub(crate) fn rodar(b: &Path, sessao: &str, args: &[&str], limite: Duration) -> Result<Value, String> {
    let perfil = b.join("perfis").join(sessao);
    criar_pasta(&perfil)?;
    let mut c = comando(b, sessao, args)?;
    c.env("AGENT_BROWSER_PROFILE", &perfil);
    if let Some(p) = chrome(b) {
        c.env("AGENT_BROWSER_EXECUTABLE_PATH", p);
    }
    let saida = esperar(c, limite)?;
    resposta(&saida)
}

/// A saída vai para um arquivo, e não para um cano: o navegador que fica rodando herdaria o cano,
/// e a leitura nunca terminaria.
fn esperar(mut c: std::process::Command, limite: Duration) -> Result<String, String> {
    static N: AtomicU64 = AtomicU64::new(0);
    let arq = std::env::temp_dir().join(format!("koda-nav-{}-{}", std::process::id(), N.fetch_add(1, Ordering::Relaxed)));
    let mut op = std::fs::OpenOptions::new();
    op.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        op.mode(0o600);
    }
    let f = op.open(&arq).map_err(erro_io)?;
    let r = (|| {
        let mut filho = c.stdin(Stdio::null()).stdout(f).stderr(Stdio::null()).spawn().map_err(|e| format!("Não consegui abrir o navegador: {e}"))?;
        let inicio = Instant::now();
        loop {
            match filho.try_wait() {
                Ok(Some(_)) => break std::fs::read_to_string(&arq).map_err(erro_io),
                Ok(None) if inicio.elapsed() < limite => std::thread::sleep(Duration::from_millis(4)),
                _ => {
                    let _ = filho.kill();
                    let _ = filho.wait();
                    break Err("O navegador demorou demais para responder.".into());
                }
            }
        }
    })();
    let _ = std::fs::remove_file(&arq);
    r
}

fn resposta(saida: &str) -> Result<Value, String> {
    let mut v: Value = saida
        .lines()
        .rev()
        .find_map(|l| serde_json::from_str(l).ok())
        .ok_or("O navegador não respondeu.")?;
    if v["success"] == true {
        Ok(v["data"].take())
    } else {
        Err(v["error"].as_str().unwrap_or("O navegador recusou o pedido.").to_string())
    }
}

pub(crate) const CURTO: Duration = Duration::from_secs(15);
pub(crate) const PAGINA: Duration = Duration::from_secs(45);

/// Só páginas da web: o motor também abriria `file://`.
pub(crate) fn endereco_ok(url: &str) -> bool {
    tauri::Url::parse(url).is_ok_and(|u| matches!(u.scheme(), "http" | "https") && u.host_str().is_some())
}

fn medida(n: u32) -> String {
    n.clamp(200, 4000).to_string()
}

/// Abre (ou reencontra) o navegador do projeto e passa a transmitir para `canal`.
#[tauri::command]
pub async fn navegador_abrir(app: AppHandle, janela: WebviewWindow, pasta: String, largura: u32, altura: u32, canal: Channel<String>) -> Result<u64, String> {
    so_principal(&janela)?;
    let b = base(&app)?;
    if !motor(&b).is_file() {
        return Err("Baixe o navegador em Extensões.".into());
    }
    let s = chave(&pasta);
    let st = app.state::<Navegador>();
    st.usado.store(true, Ordering::SeqCst);
    let sessao = s.clone();
    let porta = bloqueando(move || {
        // Sem endereço: liga o navegador se ele estiver desligado, e não mexe na página aberta.
        rodar(&b, &sessao, &["open"], PAGINA)?;
        rodar(&b, &sessao, &["set", "viewport", &medida(largura), &medida(altura)], CURTO)?;
        rodar(&b, &sessao, &["stream", "status"], CURTO)?["port"].as_u64().ok_or("O navegador não abriu a transmissão.".to_string())
    })
    .await?;
    let ws = ligar(porta).await?;
    let (tx, rx) = unbounded_channel::<String>();
    static N: AtomicU64 = AtomicU64::new(1);
    let n = N.fetch_add(1, Ordering::Relaxed);
    // Substituir o canal derruba a tela anterior do mesmo projeto.
    st.telas.lock().unwrap().insert(s.clone(), (n, tx));
    let app2 = app.clone();
    tauri::async_runtime::spawn(async move {
        transmitir(ws, rx, |t| canal.send(t).is_ok()).await;
        // Só avisa se o navegador fechou sozinho (ficou parado muito tempo, ou caiu).
        let st = app2.state::<Navegador>();
        let mut telas = st.telas.lock().unwrap();
        if telas.get(&s).is_some_and(|t| t.0 == n) {
            telas.remove(&s);
            let _ = canal.send(r#"{"type":"fim"}"#.into());
        }
    });
    Ok(n)
}

type Ws = tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>;

/// `ack`: uma imagem por vez. Se a tela atrasa, o motor pula imagens em vez de acumular.
async fn ligar(porta: u64) -> Result<Ws, String> {
    let r = tokio_tungstenite::connect_async(format!("ws://127.0.0.1:{porta}/?pacing=ack&maxFps=30")).await;
    Ok(r.map_err(|_| "Não consegui ligar a tela ao navegador.")?.0)
}

/// Leva as imagens para a tela e o mouse e o teclado para a página, até um dos lados fechar.
async fn transmitir(ws: Ws, mut rx: UnboundedReceiver<String>, mostrar: impl Fn(String) -> bool) {
    let (mut saida, mut entrada) = ws.split();
    loop {
        tokio::select! {
            m = rx.recv() => match m {
                Some(m) => if saida.send(Message::text(m)).await.is_err() { return },
                None => { let _ = saida.close().await; return }
            },
            m = entrada.next() => match m {
                Some(Ok(Message::Text(t))) => if interessa(&t) && !mostrar(t.to_string()) { return },
                Some(Ok(_)) => {}
                _ => return,
            },
        }
    }
}

/// O motor também transmite os comandos e respostas dele, que a tela não usa.
fn interessa(t: &str) -> bool {
    #[derive(serde::Deserialize)]
    struct Tipo<'a> {
        #[serde(borrow, rename = "type")]
        tipo: std::borrow::Cow<'a, str>,
    }
    serde_json::from_str::<Tipo>(t).is_ok_and(|t| matches!(&*t.tipo, "frame" | "tabs" | "url" | "status"))
}

/// Mouse, teclado e a confirmação de cada imagem, na ordem em que aconteceram.
#[tauri::command]
pub fn navegador_enviar(janela: WebviewWindow, st: State<Navegador>, pasta: String, msgs: Vec<Value>) -> Result<(), String> {
    so_principal(&janela)?;
    if msgs.iter().any(|m| !matches!(m["type"].as_str(), Some("input_mouse" | "input_keyboard" | "ack"))) {
        return Err("mensagem desconhecida".into());
    }
    if let Some((_, tx)) = st.telas.lock().unwrap().get(&chave(&pasta)) {
        for m in msgs {
            let _ = tx.send(m.to_string());
        }
    }
    Ok(())
}

/// Traduz o pedido da tela em um comando do motor.
fn args_de(acao: &str, valor: &str, largura: u32, altura: u32) -> Result<Vec<String>, String> {
    let fixo = |a: &[&str]| Ok(a.iter().map(|s| s.to_string()).collect());
    // `t1`, `t2`…: o número da aba no motor.
    let aba = || valor.strip_prefix('t').is_some_and(|n| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()));
    match acao {
        "abrir" if endereco_ok(valor) => fixo(&["open", valor]),
        "abrir" => Err("Só abro endereços http e https.".into()),
        "voltar" => fixo(&["back"]),
        "avancar" => fixo(&["forward"]),
        "recarregar" => fixo(&["reload"]),
        "texto" if !valor.is_empty() => fixo(&["keyboard", "inserttext", "--", valor]),
        // O motor só percebe uma aba aberta por um clique quando recebe um comando.
        "abas" => fixo(&["tab", "list"]),
        "aba" if aba() => fixo(&["tab", valor]),
        "fechar-aba" if aba() => fixo(&["tab", "close", valor]),
        "tamanho" => fixo(&["set", "viewport", &medida(largura), &medida(altura)]),
        _ => Err("pedido desconhecido".into()),
    }
}

#[tauri::command]
pub async fn navegador_ir(app: AppHandle, janela: WebviewWindow, pasta: String, acao: String, valor: Option<String>, largura: Option<u32>, altura: Option<u32>) -> Result<(), String> {
    so_principal(&janela)?;
    let args = args_de(&acao, valor.as_deref().unwrap_or(""), largura.unwrap_or(800), altura.unwrap_or(600))?;
    let b = base(&app)?;
    bloqueando(move || {
        let args: Vec<&str> = args.iter().map(String::as_str).collect();
        rodar(&b, &chave(&pasta), &args, PAGINA).map(|_| ())
    })
    .await
}

/// Texto selecionado na página, para o Ctrl+C. Campo de senha fica de fora, como em todo navegador.
#[tauri::command]
pub async fn navegador_copiar(app: AppHandle, janela: WebviewWindow, pasta: String) -> Result<String, String> {
    so_principal(&janela)?;
    let b = base(&app)?;
    bloqueando(move || {
        let js = "(()=>{const e=document.activeElement;if(e&&e.type==='password')return '';\
                  try{if(e&&e.value!=null&&e.selectionStart!=null)return e.value.slice(e.selectionStart,e.selectionEnd)}catch{}\
                  return String(getSelection())})()";
        Ok(rodar(&b, &chave(&pasta), &["eval", js], CURTO)?["result"].as_str().unwrap_or("").to_string())
    })
    .await
}

/// `tela`: para de transmitir só se ainda for esta. Sem ela, fecha o navegador e libera a memória.
#[tauri::command]
pub async fn navegador_fechar(app: AppHandle, janela: WebviewWindow, pasta: String, tela: Option<u64>) -> Result<(), String> {
    so_principal(&janela)?;
    let s = chave(&pasta);
    {
        let st = app.state::<Navegador>();
        let mut telas = st.telas.lock().unwrap();
        if tela.is_none() || telas.get(&s).is_some_and(|t| Some(t.0) == tela) {
            telas.remove(&s);
        }
    }
    if tela.is_some() {
        return Ok(());
    }
    let b = base(&app)?;
    bloqueando(move || fechar_sessao(&b, &s)).await
}

fn fechar_sessao(b: &Path, sessao: &str) -> Result<(), String> {
    resposta(&esperar(comando(b, sessao, &["close"])?, CURTO)?).map(|_| ())
}

#[tauri::command]
pub async fn navegador_apagar_logins(app: AppHandle, janela: WebviewWindow, pasta: String) -> Result<(), String> {
    navegador_fechar(app.clone(), janela, pasta.clone(), None).await?;
    let p = base(&app)?.join("perfis").join(chave(&pasta));
    bloqueando(move || apagar(&p)).await
}

/* ---------------- agentes (specs/031) ---------------- */

fn agentes(app: &AppHandle) -> Result<Arc<Nucleo>, String> {
    let b = base(app)?;
    let app2 = app.clone();
    Ok(app.state::<Navegador>().agentes.get_or_init(|| Nucleo::novo(b, Box::new(move |nome, dados| {
        // O agente pode ter reaberto o navegador depois de um `encerrar`.
        app2.state::<Navegador>().usado.store(true, Ordering::SeqCst);
        let _ = app2.emit_to("main", nome, dados);
    }))).clone())
}

/// Endereço e segredo das ferramentas desta conversa, ou nada se o navegador não está instalado.
#[tauri::command]
pub fn navegador_agente_ligar(app: AppHandle, janela: WebviewWindow, local_id: String, pasta: String) -> Result<Option<(String, String)>, String> {
    so_principal(&janela)?;
    let b = base(&app)?;
    if !motor(&b).is_file() || chrome(&b).is_none() {
        return Ok(None);
    }
    app.state::<Navegador>().usado.store(true, Ordering::SeqCst);
    agentes(&app)?.ligar(&local_id, &pasta).map(Some)
}

#[tauri::command]
pub fn navegador_agente_decidir(app: AppHandle, janela: WebviewWindow, pedido: String, permitir: bool, sempre: bool) -> Result<(), String> {
    so_principal(&janela)?;
    agentes(&app)?.decidir(&pedido, permitir, sempre)
}

#[tauri::command]
pub fn navegador_agente_parou(app: AppHandle, janela: WebviewWindow, local_id: String) -> Result<(), String> {
    so_principal(&janela)?;
    agentes(&app)?.parou(&local_id);
    Ok(())
}

/// A pessoa assume (`true`) ou devolve (`false`) o controle do navegador do projeto.
#[tauri::command]
pub fn navegador_controle(app: AppHandle, janela: WebviewWindow, pasta: String, pessoa: bool) -> Result<(), String> {
    so_principal(&janela)?;
    agentes(&app)?.controlar(&pasta, pessoa);
    Ok(())
}

#[tauri::command]
pub fn navegador_sites(app: AppHandle, pasta: String, esquecer: bool) -> Result<Vec<String>, String> {
    let n = agentes(&app)?;
    if esquecer {
        n.esquecer_sites(&pasta)?;
    }
    Ok(n.sites(&pasta))
}

async fn fechar_todos(app: &AppHandle) {
    let app = app.clone();
    let _ = bloqueando(move || { encerrar(&app); Ok(()) }).await;
}

/// Na saída do Koda, antes de trocar de versão e antes de remover.
pub fn encerrar(app: &AppHandle) {
    let st = app.state::<Navegador>();
    st.telas.lock().unwrap().clear();
    if !st.usado.swap(false, Ordering::SeqCst) {
        return;
    }
    if let Ok(b) = base(app) {
        // `--all` só alcança os navegadores desta pasta de soquetes: os do Koda.
        let _ = comando(&b, "koda", &["close", "--all"]).and_then(|c| esperar(c, Duration::from_secs(6)));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn so_paginas_da_web() {
        for u in ["http://localhost:3000", "https://exemplo.com/a?b=c"] {
            assert!(endereco_ok(u), "{u}");
        }
        for u in ["file:///etc/passwd", "chrome://version", "javascript:alert(1)", "--help", "", "data:text/html,oi"] {
            assert!(!endereco_ok(u), "{u}");
        }
    }

    #[test]
    fn pedidos_viram_comandos() {
        assert_eq!(args_de("aba", "t2", 0, 0).unwrap(), ["tab", "t2"]);
        assert_eq!(args_de("tamanho", "", 10, 90000).unwrap(), ["set", "viewport", "200", "4000"]);
        for (a, v) in [("aba", "--all"), ("fechar-aba", ""), ("fechar-aba", "t"), ("abrir", "file:///x"), ("eval", "1")] {
            assert!(args_de(a, v, 0, 0).is_err(), "{a} {v}");
        }
    }

    #[test]
    fn projeto_vira_nome_curto_e_fixo() {
        assert_eq!(chave("/home/eu/projeto").len(), 16);
        assert_eq!(chave("/a"), chave("/a"));
        assert_ne!(chave("/a"), chave("/b"));
    }

    #[test]
    fn le_a_resposta_do_motor() {
        assert_eq!(resposta("aviso\n{\"success\":true,\"data\":{\"port\":9}}\n").unwrap()["port"], 9);
        assert_eq!(resposta("{\"success\":false,\"error\":\"net::ERR_X\"}").unwrap_err(), "net::ERR_X");
        assert!(resposta("").is_err());
    }

    #[test]
    fn chrome_so_do_endereco_do_google() {
        let com = |url: &str, v: &str| json!({"channels":{"Stable":{"version":v,"downloads":{"chrome-headless-shell":[{"platform":"linux64","url":url}]}}}});
        let bom = format!("{CHROME_URL}1.2/linux64/x.zip");
        assert_eq!(chrome_do_anuncio(&com(&bom, "1.2"), "linux64").unwrap().0, "1.2");
        assert!(chrome_do_anuncio(&com(&bom, "1.2"), "win64").is_none());
        assert!(chrome_do_anuncio(&com("https://outro.com/x.zip", "1.2"), "linux64").is_none());
        assert!(chrome_do_anuncio(&com(&bom, "../fora"), "linux64").is_none());
    }

    /// Com o motor e o Chrome de verdade, e uma página comprida (3000 px) em 127.0.0.1:8931: `KODA_NAV_BASE=<pasta> cargo test navegador -- --ignored`.
    #[test]
    #[ignore]
    fn de_verdade() {
        let b = PathBuf::from(std::env::var("KODA_NAV_BASE").unwrap());
        let s = chave("/teste");
        rodar(&b, &s, &["open"], PAGINA).unwrap();
        rodar(&b, &s, &["open", "http://127.0.0.1:8931/"], PAGINA).unwrap();
        rodar(&b, &s, &["open"], PAGINA).unwrap();
        assert_eq!(rodar(&b, &s, &["get", "url"], CURTO).unwrap()["url"], "http://127.0.0.1:8931/");
        assert!(rodar(&b, &s, &["stream", "status"], CURTO).unwrap()["port"].as_u64().is_some());
        assert!(rodar(&b, &s, &["open", "http://naoexiste.invalid"], PAGINA).unwrap_err().contains("NAME_NOT_RESOLVED"));
        rodar(&b, &s, &["open", "http://127.0.0.1:8931/"], PAGINA).unwrap();
        let porta = rodar(&b, &s, &["stream", "status"], CURTO).unwrap()["port"].as_u64().unwrap();
        tauri::async_runtime::block_on(async {
            let ws = ligar(porta).await.unwrap();
            let (tx, rx) = unbounded_channel();
            let quadros = AtomicU64::new(0);
            let tela = Mutex::new(Some(tx));
            let fim = transmitir(ws, rx, |t| {
                let v: Value = serde_json::from_str(&t).unwrap();
                if v["type"] == "frame" {
                    let mut tela = tela.lock().unwrap();
                    if quadros.fetch_add(1, Ordering::Relaxed) >= 3 {
                        tela.take(); // soltar o canal encerra a transmissão
                    } else if let Some(tx) = tela.as_ref() {
                        tx.send(json!({"type":"ack","seq":v["seq"]}).to_string()).unwrap();
                        tx.send(json!({"type":"input_mouse","eventType":"mouseWheel","x":300,"y":300,"deltaX":0,"deltaY":200,"button":"none","clickCount":0}).to_string()).unwrap();
                    }
                }
                true
            });
            tokio::time::timeout(Duration::from_secs(20), fim).await.expect("a transmissão não terminou");
            assert!(quadros.load(Ordering::Relaxed) > 3);
        });
        fechar_sessao(&b, &s).unwrap();
    }

    /// Baixa tudo de verdade (~150 MB) em `KODA_NAV_BASE` e abre uma página com o que baixou.
    #[test]
    #[ignore]
    fn baixa_de_verdade() {
        let b = PathBuf::from(std::env::var("KODA_NAV_BASE").unwrap()).join("novo");
        let ultimo = Mutex::new(Vec::new());
        let v = tauri::async_runtime::block_on(preparar(&b, true, |p| ultimo.lock().unwrap().push((p.etapa, p.baixado, p.total)))).unwrap();
        trocar(&b, v).unwrap();
        eprintln!("{:?} {:?} {} MB", chrome_baixado(&b), ultimo.lock().unwrap().iter().rev().take(2).collect::<Vec<_>>(), tamanho(&b) / 1_000_000);
        rodar(&b, "x", &["open", "https://example.com"], PAGINA).unwrap();
        fechar_sessao(&b, "x").unwrap();
    }

    #[test]
    fn so_passa_o_que_a_tela_usa() {
        assert!(interessa(r#"{"data":"abc","type":"frame"}"#));
        assert!(!interessa(r#"{"type":"command","params":{"script":"x"}}"#));
        assert!(!interessa("lixo"));
    }
}
