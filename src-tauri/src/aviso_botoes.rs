//! Avisos com botões Permitir/Negar (specs/010). O plugin de avisos do Tauri não tem botões no
//! desktop, então falamos direto com o sistema: no Linux pelo D-Bus
//! (org.freedesktop.Notifications, o mesmo barramento do número no ícone) e no Windows pelos
//! botões do próprio toast. O clique volta para a interface como o evento `aviso-acao`
//! { chave, acao }, com acao = id do botão ou "default" (clique no corpo).
//! Devolve `false` quando o sistema não suporta botões: a interface usa o aviso comum.

use tauri::AppHandle;
#[cfg(windows)]
use tauri::Emitter;

#[cfg(any(target_os = "linux", windows))]
#[derive(Clone, serde::Serialize)]
struct Acao {
    chave: String,
    acao: String,
}

#[cfg(target_os = "linux")]
mod linux {
    use super::Acao;
    use std::collections::HashMap;
    use std::sync::{Mutex, OnceLock};
    use tauri::{AppHandle, Emitter};
    use zbus::blocking::{Connection, Proxy};
    use zbus::zvariant::Value;

    const DEST: &str = "org.freedesktop.Notifications";
    const PATH: &str = "/org/freedesktop/Notifications";

    struct Estado {
        conn: Connection,
        abertos: Mutex<HashMap<u32, String>>,
    }
    static ESTADO: OnceLock<Option<Estado>> = OnceLock::new();

    fn estado(app: &AppHandle) -> Option<&'static Estado> {
        ESTADO
            .get_or_init(|| {
                let conn = Connection::session().ok()?;
                let e = Estado { conn: conn.clone(), abertos: Mutex::new(HashMap::new()) };
                // Uma thread escuta os cliques nos botões de todos os avisos.
                let app = app.clone();
                std::thread::spawn(move || {
                    let Ok(p) = Proxy::new(&conn, DEST, PATH, DEST) else { return };
                    let Ok(sinais) = p.receive_signal("ActionInvoked") else { return };
                    for m in sinais {
                        let Ok((id, acao)) = m.body().deserialize::<(u32, String)>() else { continue };
                        let chave = ESTADO
                            .get()
                            .and_then(|e| e.as_ref())
                            .and_then(|e| e.abertos.lock().ok()?.remove(&id));
                        if let Some(chave) = chave {
                            let _ = app.emit("aviso-acao", Acao { chave, acao });
                        }
                    }
                });
                Some(e)
            })
            .as_ref()
    }

    pub fn escapar(t: &str) -> String {
        t.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
    }

    /// Envia o aviso com botões; `None` se o servidor não tem botões.
    pub fn notificar(conn: &Connection, titulo: &str, corpo: &str, botoes: &[(String, String)]) -> Result<Option<u32>, String> {
        let p = Proxy::new(conn, DEST, PATH, DEST).map_err(|x| x.to_string())?;
        let caps: Vec<String> = p.call("GetCapabilities", &()).map_err(|x| x.to_string())?;
        if !caps.iter().any(|c| c == "actions") {
            return Ok(None);
        }
        let mut acoes: Vec<&str> = vec!["default", "Abrir"];
        for (id, rotulo) in botoes {
            acoes.push(id);
            acoes.push(rotulo);
        }
        let mut hints: HashMap<&str, Value> = HashMap::new();
        hints.insert("desktop-entry", Value::from("koda"));
        hints.insert("urgency", Value::from(1u8));
        // O servidor pode ler marcação no corpo: `a && b` ou `<x>` quebrariam o texto.
        let corpo = escapar(corpo);
        let id: u32 = p
            .call("Notify", &("Koda", 0u32, "koda", titulo, corpo.as_str(), acoes, hints, -1i32))
            .map_err(|x| x.to_string())?;
        Ok(Some(id))
    }

    pub fn mostrar(app: &AppHandle, titulo: &str, corpo: &str, botoes: &[(String, String)], chave: String) -> Result<bool, String> {
        let Some(e) = estado(app) else { return Ok(false) };
        let Some(id) = notificar(&e.conn, titulo, corpo, botoes)? else { return Ok(false) };
        if let Ok(mut m) = e.abertos.lock() {
            if m.len() > 200 {
                m.clear();
            }
            m.insert(id, chave);
        }
        Ok(true)
    }
}

#[cfg(windows)]
fn mostrar_windows(app: &AppHandle, titulo: &str, corpo: &str, botoes: &[(String, String)], chave: String) -> Result<bool, String> {
    use tauri_winrt_notification::Toast;
    // Como o plugin de avisos: o id do app só vale no app instalado.
    let exe = tauri::utils::platform::current_exe().map_err(|e| e.to_string())?;
    let dir = exe.parent().map(|d| d.display().to_string()).unwrap_or_default();
    let dev = dir.ends_with("\\target\\debug") || dir.ends_with("\\target\\release");
    let id = app.config().identifier.clone();
    let mut t = Toast::new(if dev { Toast::POWERSHELL_APP_ID } else { &id }).title(titulo).text1(corpo);
    for (acao, rotulo) in botoes {
        t = t.add_button(rotulo, acao);
    }
    let app = app.clone();
    t.on_activated(move |a| {
        let _ = app.emit("aviso-acao", Acao { chave: chave.clone(), acao: a.unwrap_or_else(|| "default".into()) });
        Ok(())
    })
    .show()
    .map_err(|e| e.to_string())?;
    Ok(true)
}

/// Mostra um aviso com botões. `botoes` = [(id, rótulo)].
#[tauri::command]
pub fn aviso_com_botoes(app: AppHandle, titulo: String, corpo: String, botoes: Vec<(String, String)>, chave: String) -> Result<bool, String> {
    #[cfg(target_os = "linux")]
    return linux::mostrar(&app, &titulo, &corpo, &botoes, chave);
    #[cfg(windows)]
    return mostrar_windows(&app, &titulo, &corpo, &botoes, chave);
    #[cfg(not(any(target_os = "linux", windows)))]
    {
        let _ = (app, titulo, corpo, botoes, chave);
        Ok(false)
    }
}

#[cfg(all(test, target_os = "linux"))]
mod testes {
    #[test]
    fn escapa_marcacao() {
        assert_eq!(super::linux::escapar("a && b <x>"), "a &amp;&amp; b &lt;x&gt;");
    }

    /// Mostra um aviso de verdade com os botões (rodar à mão: `cargo test -- --ignored aviso_real`).
    #[test]
    #[ignore]
    fn aviso_real() {
        let conn = zbus::blocking::Connection::session().expect("sem D-Bus");
        let b = vec![("allow".to_string(), "Permitir".to_string()), ("deny".to_string(), "Negar".to_string()), ("open".to_string(), "Abrir".to_string())];
        let id = super::linux::notificar(&conn, "Claude · loja — esperando você", "Quer rodar `pnpm test && pnpm lint <x>`", &b).unwrap();
        assert!(id.is_some(), "servidor sem botões");
        // O Plasma tira os botões quando quem mandou sai do barramento: espera um pouco.
        std::thread::sleep(std::time::Duration::from_secs(8));
    }
}
