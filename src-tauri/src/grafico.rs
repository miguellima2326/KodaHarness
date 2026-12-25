//! Ajuste de vídeo antes de abrir a janela (só Linux).
//!
//! Com o driver da NVIDIA no Wayland, o WebKitGTK fecha o app ao abrir com
//! "Error 71 (Protocol error) dispatching to Wayland display". Desligar a
//! sincronização explícita do driver resolve sem perder a aceleração gráfica.

const VARIAVEL: &str = "__NV_DISABLE_EXPLICIT_SYNC";

/// Quem já definiu a variável (com qualquer valor) decide por conta própria.
fn precisa_ajuste(wayland: bool, nvidia: bool, ja_definida: bool) -> bool {
    wayland && nvidia && !ja_definida
}

/// Chamar no começo do `run`, antes do Tauri: o driver lê a variável ao carregar.
pub fn preparar() {
    let wayland = std::env::var_os("WAYLAND_DISPLAY").is_some_and(|v| !v.is_empty());
    let nvidia = std::path::Path::new("/proc/driver/nvidia/version").exists();
    if precisa_ajuste(wayland, nvidia, std::env::var_os(VARIAVEL).is_some()) {
        // SAFETY: roda antes de o app criar qualquer thread.
        unsafe { std::env::set_var(VARIAVEL, "1") };
    }
}

#[cfg(test)]
mod tests {
    use super::precisa_ajuste;

    #[test]
    fn so_ajusta_nvidia_no_wayland() {
        assert!(precisa_ajuste(true, true, false));
        assert!(!precisa_ajuste(false, true, false));
        assert!(!precisa_ajuste(true, false, false));
    }

    #[test]
    fn respeita_o_valor_da_pessoa() {
        assert!(!precisa_ajuste(true, true, true));
    }
}
