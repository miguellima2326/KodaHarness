//! Chamar a atenção da pessoa (specs/004): número de sessões esperando no ícone e no título,
//! e trazer a janela para frente quando ela clica num aviso.

use tauri::{AppHandle, Manager, Window};

/// A janela, e não a `WebviewWindow`: com o navegador integrado aberto ela tem mais de uma página dentro.
fn main_window(app: &AppHandle) -> Result<Window, String> {
    app.get_window("main").ok_or_else(|| "janela principal não encontrada".into())
}

/// Linux: sinal `com.canonical.Unity.LauncherEntry.Update`, que o gerenciador de tarefas do
/// Plasma (e docks como o do Ubuntu) lê. Não depende da libunity (research §2).
#[cfg(target_os = "linux")]
fn linux_badge(count: i64) -> Result<(), String> {
    use std::collections::HashMap;
    use std::sync::OnceLock;
    use zbus::zvariant::Value;
    static CONN: OnceLock<Option<zbus::blocking::Connection>> = OnceLock::new();
    let Some(conn) = CONN.get_or_init(|| zbus::blocking::Connection::session().ok()) else {
        return Err("sem barramento D-Bus da sessão".into());
    };
    for uri in ["application://koda.desktop", "application://Koda.desktop"] {
        let mut props: HashMap<&str, Value> = HashMap::new();
        props.insert("count", Value::from(count));
        props.insert("count-visible", Value::from(count > 0));
        conn.emit_signal(
            None::<&str>,
            "/com/canonical/unity/launcherentry/koda",
            "com.canonical.Unity.LauncherEntry",
            "Update",
            &(uri, props),
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Windows: sem número no ícone; um ponto âmbar sobreposto (research §2).
#[cfg(windows)]
fn dot_icon() -> tauri::image::Image<'static> {
    const N: u32 = 16;
    let mut rgba = vec![0u8; (N * N * 4) as usize];
    let c = (N as f32 - 1.0) / 2.0;
    for y in 0..N {
        for x in 0..N {
            let d = ((x as f32 - c).powi(2) + (y as f32 - c).powi(2)).sqrt();
            let a = (c + 0.5 - d).clamp(0.0, 1.0);
            let i = ((y * N + x) * 4) as usize;
            rgba[i..i + 4].copy_from_slice(&[0xe3, 0xa9, 0x48, (a * 255.0) as u8]);
        }
    }
    tauri::image::Image::new_owned(rgba, N, N)
}

/// Mostra `count` sessões esperando no ícone da barra de tarefas e no título ("(2) Koda").
#[tauri::command]
pub fn set_badge(app: AppHandle, count: i64) -> Result<(), String> {
    let w = main_window(&app)?;
    let title = if count > 0 { format!("({count}) Koda") } else { "Koda".to_string() };
    let _ = w.set_title(&title);
    #[cfg(target_os = "linux")]
    let _ = linux_badge(count);
    #[cfg(target_os = "macos")]
    let _ = w.set_badge_count(if count > 0 { Some(count) } else { None });
    #[cfg(windows)]
    let _ = w.set_overlay_icon(if count > 0 { Some(dot_icon()) } else { None });
    Ok(())
}

/// Traz a janela para frente (clique no aviso). Se o sistema recusar o foco, ela pisca na barra.
#[tauri::command]
pub fn focus_main(app: AppHandle) -> Result<(), String> {
    let w = main_window(&app)?;
    let _ = w.unminimize();
    let _ = w.show();
    if w.set_focus().is_err() || !w.is_focused().unwrap_or(false) {
        let _ = w.request_user_attention(Some(tauri::UserAttentionType::Informational));
    }
    Ok(())
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    /// Emite o sinal de verdade no barramento da sessão (ver com `dbus-monitor`).
    #[test]
    #[ignore]
    fn badge_real() {
        super::linux_badge(3).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(300));
        super::linux_badge(0).unwrap();
    }
}
