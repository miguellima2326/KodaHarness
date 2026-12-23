//! Anexos da mensagem e janela flutuante (specs/013).

use base64::{Engine, engine::general_purpose::STANDARD};
use serde::Serialize;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const LIMITE: u64 = 5 * 1024 * 1024;

#[derive(Serialize)]
pub struct Anexo {
    pasta: bool,
    tamanho: u64,
    /// Conteúdo em base64, só quando pedido e dentro do limite.
    dados: Option<String>,
}

#[tauri::command]
pub async fn ler_anexo(caminho: String, conteudo: bool) -> Result<Anexo, String> {
    let m = std::fs::metadata(&caminho).map_err(|e| e.to_string())?;
    let dados = if conteudo && m.is_file() && m.len() <= LIMITE {
        Some(STANDARD.encode(std::fs::read(&caminho).map_err(|e| e.to_string())?))
    } else {
        None
    };
    Ok(Anexo { pasta: m.is_dir(), tamanho: m.len(), dados })
}

/// Grava uma imagem colada num arquivo temporário e devolve o caminho.
#[tauri::command]
pub async fn salvar_anexo(nome: String, dados: String) -> Result<String, String> {
    let bytes = STANDARD.decode(dados).map_err(|e| e.to_string())?;
    let limpo: String = nome.chars().map(|c| if c.is_alphanumeric() || "._-".contains(c) { c } else { '-' }).collect();
    let pasta = std::env::temp_dir().join("koda-anexos");
    std::fs::create_dir_all(&pasta).map_err(|e| e.to_string())?;
    let destino = pasta.join(format!("{}-{limpo}", uuid::Uuid::new_v4().simple()));
    std::fs::write(&destino, bytes).map_err(|e| e.to_string())?;
    Ok(destino.to_string_lossy().into())
}

fn criar_painel(app: &AppHandle) -> Result<(), String> {
    let mut b = WebviewWindowBuilder::new(app, "painel", WebviewUrl::App("index.html".into()))
        .title("Rodando")
        .inner_size(340.0, 320.0)
        .min_inner_size(260.0, 160.0)
        .always_on_top(true)
        .skip_taskbar(true);
    // Abre ao lado do ícone (no Wayland o sistema não informa posições e isso é ignorado).
    if let Some(bolha) = app.get_webview_window("bolha") {
        if let (Ok(p), Ok(f)) = (bolha.outer_position(), bolha.scale_factor()) {
            let p = p.to_logical::<f64>(f);
            let x = if p.x > 360.0 { p.x - 350.0 } else { p.x + 70.0 };
            b = b.position(x, (p.y - 130.0).max(0.0));
        }
    }
    b.build().map(|_| ()).map_err(|e| e.to_string())
}

/// Liga ou desliga o ícone flutuante do Koda, que fica por cima de tudo (specs/013).
/// Precisa ser `async`: criar janela num comando síncrono trava no Windows.
#[tauri::command]
pub async fn alternar_bolha(app: AppHandle, x: Option<f64>, y: Option<f64>) -> Result<(), String> {
    if let Some(bolha) = app.get_webview_window("bolha") {
        if let Some(p) = app.get_webview_window("painel") {
            p.close().map_err(|e| e.to_string())?;
        }
        return bolha.close().map_err(|e| e.to_string());
    }
    let mut b = WebviewWindowBuilder::new(&app, "bolha", WebviewUrl::App("index.html".into()))
        .title("Koda")
        .inner_size(60.0, 60.0)
        // No Linux, `resizable(false)` ignora tamanho pequeno (vira 200×200): trava por mínimo e máximo.
        .min_inner_size(60.0, 60.0)
        .max_inner_size(60.0, 60.0)
        .maximizable(false)
        .decorations(false)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true);
    // No macOS a transparência exige uma API privada; lá o ícone fica num quadrado.
    #[cfg(not(target_os = "macos"))]
    {
        b = b.transparent(true);
    }
    // Sem posição salva, nasce no canto de baixo à direita (não em cima do que a pessoa está lendo).
    match (x, y) {
        (Some(x), Some(y)) => b = b.position(x, y),
        _ => {
            if let Ok(Some(m)) = app.primary_monitor() {
                let t = m.size().to_logical::<f64>(m.scale_factor());
                b = b.position(t.width - 84.0, t.height - 140.0);
            }
        }
    }
    b.build().map(|_| ()).map_err(|e| e.to_string())
}

/// Clique no ícone: abre ou fecha a telinha.
#[tauri::command]
pub async fn alternar_painel(app: AppHandle) -> Result<(), String> {
    match app.get_webview_window("painel") {
        Some(w) => w.close().map_err(|e| e.to_string()),
        None => criar_painel(&app),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::async_runtime::block_on;

    #[test]
    fn salva_e_le_de_volta() {
        let caminho = block_on(salvar_anexo("print com espaço/..png".into(), STANDARD.encode(b"abc"))).unwrap();
        assert!(!caminho.ends_with("/..png"));
        let a = block_on(ler_anexo(caminho.clone(), true)).unwrap();
        assert!(!a.pasta);
        assert_eq!((a.tamanho, a.dados), (3, Some(STANDARD.encode(b"abc"))));
        assert!(block_on(ler_anexo(caminho.clone(), false)).unwrap().dados.is_none());
        std::fs::remove_file(caminho).unwrap();
        assert!(block_on(ler_anexo(std::env::temp_dir().to_string_lossy().into(), true)).unwrap().pasta);
    }
}
