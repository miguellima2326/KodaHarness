//! Atualização do próprio Koda (specs/021): procurar, baixar, instalar e reabrir.
//!
//! A interface só escolhe o canal. Endereços, chave pública e arquivo ficam aqui, e nada é
//! instalado sem a assinatura conferir com a chave que veio no app e com a versão anunciada.

use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::utils::config::BundleType;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

const REPO: &str = "https://github.com/miguellima2326/KodaHarness/releases";

/// Endereço do anúncio de cada canal (contracts/anuncio.md).
fn endereco(canal: &str) -> Result<String, String> {
    let fixo = match canal {
        "estavel" => format!("{REPO}/latest/download/latest.json"),
        "devel" => format!("{REPO}/download/canal-devel/devel.json"),
        _ => return Err("canal desconhecido".into()),
    };
    // Só em builds de teste, nunca na esteira: anúncio servido na própria máquina.
    #[cfg(feature = "teste-atualizacao")]
    if let Ok(teste) = std::env::var("KODA_ATUALIZACAO_JSON") {
        return Ok(teste);
    }
    Ok(fixo)
}

fn pagina(canal: &str, versao: &str) -> String {
    format!("{REPO}/tag/{}{versao}", if canal == "devel" { "devel-v" } else { "v" })
}

/// Como o app foi instalado: decide se dá para atualizar por aqui.
fn nome_do_tipo(b: Option<BundleType>, dev: bool, appimage_aberto: bool) -> &'static str {
    if dev {
        return "dev";
    }
    match b {
        // Extraído à mão, não há um arquivo AppImage para trocar.
        Some(BundleType::AppImage) if appimage_aberto => "appimage",
        Some(BundleType::Nsis) => "nsis",
        Some(BundleType::Msi) => "msi",
        Some(BundleType::Deb) => "deb",
        Some(BundleType::Rpm) => "rpm",
        Some(BundleType::App) => "app",
        _ => "solto",
    }
}

fn tipo(app: &AppHandle) -> &'static str {
    #[cfg(target_os = "linux")]
    let aberto = app.env().appimage.is_some();
    #[cfg(not(target_os = "linux"))]
    let aberto = { let _ = app; false };
    nome_do_tipo(tauri::utils::platform::bundle_type(), cfg!(debug_assertions), aberto)
}

/// "app": troca por aqui; "pagina": abre a página do release; "nao": nem procura.
/// O macOS passa para "app" depois do teste em um Mac (T035).
fn modo(tipo: &str) -> &'static str {
    match tipo {
        "appimage" | "nsis" => "app",
        "msi" | "deb" | "rpm" | "app" => "pagina",
        _ => "nao",
    }
}

fn mensagem(e: &Error) -> String {
    match e {
        Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) | Error::SignedVersionMismatch { .. } | Error::MissingSignedVersion =>
            "A assinatura do arquivo não confere. Nada foi instalado.".into(),
        Error::Io(e) => mensagem_io(e),
        Error::Reqwest(_) | Error::Network(_) => "Não consegui falar com o GitHub. Confira a internet e tente de novo.".into(),
        Error::ReleaseNotFound => "Não encontrei versões publicadas neste canal. Tente de novo em alguns minutos.".into(),
        Error::Serialization(_) | Error::Semver(_) => "O anúncio de versões veio com defeito. Tente de novo mais tarde.".into(),
        Error::TempDirNotOnSameMountPoint | Error::TempDirNotFound => "Sem permissão para trocar o Koda na pasta em que ele está.".into(),
        Error::PreviousAppNotRestored(p) => format!("A troca falhou. A versão anterior do Koda está em {}.", p.display()),
        _ => "Não consegui atualizar. A versão atual continua instalada.".into(),
    }
}

fn mensagem_io(e: &std::io::Error) -> String {
    use std::io::ErrorKind::*;
    match e.kind() {
        PermissionDenied | ReadOnlyFilesystem => "Sem permissão para trocar o Koda na pasta em que ele está.".into(),
        StorageFull => "Sem espaço em disco para a atualização.".into(),
        NotFound => "O arquivo da atualização sumiu. Baixe de novo.".into(),
        _ => "Não consegui gravar a atualização. A versão atual continua instalada.".into(),
    }
}

#[derive(Default)]
pub struct Atualizacao {
    achada: Mutex<Option<Update>>,
    baixando: Mutex<Option<tauri::async_runtime::JoinHandle<Result<Vec<u8>, Error>>>>,
    instalando: AtomicBool,
    reabrir: AtomicBool,
}

#[derive(Serialize)]
pub struct Info {
    versao: String,
    tipo: &'static str,
    modo: &'static str,
}

#[derive(Serialize)]
pub struct Versao {
    versao: String,
    notas: String,
    data: Option<String>,
    pagina: String,
}

#[derive(Serialize, Clone)]
struct Progresso {
    baixado: u64,
    total: Option<u64>,
}

fn so_principal(w: &WebviewWindow) -> Result<(), String> {
    if w.label() == "main" { Ok(()) } else { Err("só a janela principal atualiza o Koda".into()) }
}

fn pasta(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_cache_dir().map_err(|e| e.to_string())?.join("atualizacao"))
}

/// Sobras de um download que não foi usado.
pub fn limpar_cache(app: &AppHandle) {
    if let Ok(p) = pasta(app) {
        let _ = std::fs::remove_dir_all(p);
    }
}

fn encerrar_tudo(app: &AppHandle) {
    crate::engine::kill_all(&app.state::<crate::engine::Engines>());
    crate::pty::kill_all(&app.state::<crate::pty::Terms>());
    crate::navegador::encerrar(app);
}

fn parar_download(st: &Atualizacao) {
    if let Some(t) = st.baixando.lock().unwrap().take() {
        t.abort();
    }
}

#[tauri::command]
pub fn atualizacao_info(app: AppHandle) -> Info {
    let t = tipo(&app);
    Info { versao: app.package_info().version.to_string(), tipo: t, modo: modo(t) }
}

#[tauri::command]
pub async fn atualizacao_procurar(app: AppHandle, janela: WebviewWindow, canal: String) -> Result<Option<Versao>, String> {
    so_principal(&janela)?;
    if modo(tipo(&app)) == "nao" {
        return Err("Esta instalação não se atualiza sozinha.".into());
    }
    let url = endereco(&canal)?.parse().map_err(|_| "endereço inválido")?;
    let fechar = app.clone();
    let r = app
        .updater_builder()
        .endpoints(vec![url])
        .map_err(|e| mensagem(&e))?
        .timeout(Duration::from_secs(20))
        // No Windows o plugin encerra o processo na hora, sem passar pelo `RunEvent::Exit`.
        .on_before_exit(move || {
            encerrar_tudo(&fechar);
            fechar.cleanup_before_exit();
        })
        .build()
        .map_err(|e| mensagem(&e))?
        .check()
        .await;
    let achada = match r {
        Ok(u) => u,
        // A versão existe, mas o instalador desta plataforma falhou na esteira.
        Err(Error::TargetNotFound(_) | Error::TargetsNotFound(_)) => None,
        Err(e) => return Err(mensagem(&e)),
    };
    let versao = achada.as_ref().map(|u| Versao {
        versao: u.version.clone(),
        notas: u.body.clone().unwrap_or_default(),
        data: u.raw_json.get("pub_date").and_then(|d| d.as_str()).map(str::to_string),
        pagina: pagina(&canal, &u.version),
    });
    *app.state::<Atualizacao>().achada.lock().unwrap() = achada;
    Ok(versao)
}

#[tauri::command]
pub async fn atualizacao_baixar(app: AppHandle, janela: WebviewWindow) -> Result<(), String> {
    so_principal(&janela)?;
    if modo(tipo(&app)) != "app" {
        return Err("Esta instalação atualiza pela página de download.".into());
    }
    let st = app.state::<Atualizacao>();
    let u = st.achada.lock().unwrap().clone().ok_or("procure a atualização antes")?;
    parar_download(&st);
    let (tx, rx) = tokio::sync::oneshot::channel();
    let avisos = app.clone();
    let tarefa = tauri::async_runtime::spawn(async move {
        let (mut baixado, mut avisado) = (0u64, 0u64);
        let r = u
            .download(
                |n, total| {
                    baixado += n as u64;
                    // Um aviso a cada 512 KB basta para a barra andar.
                    if baixado - avisado >= 512 * 1024 || Some(baixado) == total {
                        avisado = baixado;
                        let _ = avisos.emit_to("main", "atualizacao-progresso", Progresso { baixado, total });
                    }
                },
                || {},
            )
            .await;
        let _ = tx.send(());
        r
    });
    *st.baixando.lock().unwrap() = Some(tarefa);
    // Cancelar derruba a tarefa, e com ela o canal.
    if rx.await.is_err() {
        return Err("Download cancelado.".into());
    }
    let tarefa = st.baixando.lock().unwrap().take().ok_or("Download cancelado.")?;
    let bytes = tarefa.await.map_err(|_| "Download cancelado.")?.map_err(|e| mensagem(&e))?;
    // Em disco, para não segurar o instalador na memória enquanto os agentes terminam.
    let p = pasta(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::create_dir_all(&p)?;
        std::fs::write(p.join("koda.novo"), bytes)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| mensagem_io(&e))
}

#[tauri::command]
pub fn atualizacao_cancelar(app: AppHandle, janela: WebviewWindow, st: State<Atualizacao>) -> Result<(), String> {
    so_principal(&janela)?;
    if st.instalando.load(Ordering::SeqCst) {
        return Err("a instalação já começou".into());
    }
    parar_download(&st);
    limpar_cache(&app);
    Ok(())
}

/// Só volta se der erro. Quem confere se há agente trabalhando é a interface.
#[tauri::command]
pub async fn atualizacao_instalar(app: AppHandle, janela: WebviewWindow) -> Result<(), String> {
    so_principal(&janela)?;
    if modo(tipo(&app)) != "app" {
        return Err("Esta instalação atualiza pela página de download.".into());
    }
    let st = app.state::<Atualizacao>();
    let u = st.achada.lock().unwrap().clone().ok_or("procure a atualização antes")?;
    let arquivo = pasta(&app)?.join("koda.novo");
    if st.instalando.swap(true, Ordering::SeqCst) {
        return Err("a instalação já começou".into());
    }
    // `install` confere a assinatura de novo: o arquivo ficou um tempo no disco.
    let r = tauri::async_runtime::spawn_blocking(move || u.install(std::fs::read(arquivo)?)).await;
    st.instalando.store(false, Ordering::SeqCst);
    r.map_err(|e| e.to_string())?.map_err(|e| mensagem(&e))?;
    limpar_cache(&app);
    st.reabrir.store(true, Ordering::SeqCst);
    app.exit(0);
    Ok(())
}

/// Chamado na saída, com agentes e terminais já encerrados.
pub fn reabrir_se_preciso(app: &AppHandle) {
    if !app.state::<Atualizacao>().reabrir.load(Ordering::SeqCst) {
        return;
    }
    // O reinício padrão do Tauri passaria adiante as variáveis do AppImage antigo.
    if let Ok(p) = tauri::process::current_binary(&app.env()) {
        let _ = crate::ambiente::comando(p).spawn();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(not(feature = "teste-atualizacao"))]
    fn canal_vira_endereco_fixo() {
        assert!(endereco("estavel").unwrap().ends_with("/releases/latest/download/latest.json"));
        assert!(endereco("devel").unwrap().ends_with("/releases/download/canal-devel/devel.json"));
        assert!(endereco("https://exemplo.com/x.json").is_err());
        assert!(pagina("devel", "0.2.1001").ends_with("/tag/devel-v0.2.1001"));
        assert!(pagina("estavel", "0.3.0").ends_with("/tag/v0.3.0"));
    }

    #[test]
    fn so_troca_o_que_sabe_trocar() {
        assert_eq!(modo(nome_do_tipo(Some(BundleType::AppImage), false, true)), "app");
        assert_eq!(nome_do_tipo(Some(BundleType::AppImage), false, false), "solto");
        assert_eq!(modo(nome_do_tipo(Some(BundleType::Nsis), false, false)), "app");
        for b in [BundleType::Msi, BundleType::Deb, BundleType::Rpm, BundleType::App] {
            assert_eq!(modo(nome_do_tipo(Some(b), false, false)), "pagina");
        }
        assert_eq!(modo(nome_do_tipo(None, false, false)), "nao");
        assert_eq!(modo(nome_do_tipo(Some(BundleType::Nsis), true, false)), "nao");
    }

    #[test]
    fn erros_em_portugues() {
        assert!(mensagem(&Error::MissingSignedVersion).contains("assinatura"));
        assert!(mensagem(&Error::Io(std::io::ErrorKind::PermissionDenied.into())).contains("permissão"));
        assert!(mensagem(&Error::Io(std::io::ErrorKind::StorageFull.into())).contains("espaço"));
        assert!(mensagem(&Error::ReleaseNotFound).contains("canal"));
    }
}
