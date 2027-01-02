mod ambiente;
mod anexos;
mod engine;
mod files;
#[cfg(target_os = "linux")]
mod grafico;
mod atualizacao;
mod attention;
mod aviso_botoes;
mod celular;
mod usage;
mod history;
mod navegador;
mod navegador_agentes;
mod pty;
mod remote;
mod store;

use tauri::{Manager, RunEvent, WindowEvent};

#[tauri::command]
fn home_dir() -> String {
    dirs::home_dir().map(|p| p.to_string_lossy().into()).unwrap_or_default()
}

/// Página do navegador integrado não chama o Koda, venha de onde vier.
fn so_do_koda(f: impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static) -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
    move |i| {
        if navegador::e_pagina(i.message.webview_ref().label()) {
            i.resolver.reject("não permitido");
            return true;
        }
        f(i)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "linux")]
    {
        grafico::preparar();
        ambiente::preparar_som();
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(ambiente::so_o_koda())
        .manage(engine::Engines::default())
        .manage(pty::Terms::default())
        .manage(celular::Celular::default())
        .manage(atualizacao::Atualizacao::default())
        .manage(navegador::Navegador::default())
        .setup(|app| {
            atualizacao::limpar_cache(app.handle());
            navegador::limpar_antigo(app.handle());
            Ok(())
        })
        .invoke_handler(so_do_koda(tauri::generate_handler![
            home_dir,
            history::list_sessions,
            history::load_session,
            engine::which_program,
            engine::run_capture,
            engine::start_process,
            engine::write_stdin,
            engine::stop_process,
            store::save_app_session,
            store::list_app_sessions,
            store::delete_app_session,
            pty::pty_open,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_close,
            pty::terminais_ocupados,
            ambiente::abrir_fora,
            atualizacao::atualizacao_info,
            atualizacao::atualizacao_procurar,
            atualizacao::atualizacao_baixar,
            atualizacao::atualizacao_cancelar,
            atualizacao::atualizacao_instalar,
            remote::remote_probe,
            remote::remote_host_keys,
            remote::trust_host_keys,
            files::json_remove_keys,
            files::copy_matching,
            files::read_text,
            files::write_text,
            attention::set_badge,
            attention::focus_main,
            aviso_botoes::aviso_com_botoes,
            usage::codex_rate_limits,
            anexos::ler_anexo,
            anexos::salvar_anexo,
            anexos::alternar_bolha,
            anexos::alternar_painel,
            celular::celular_estado,
            celular::celular_ligar,
            celular::celular_desligar,
            celular::celular_qr,
            celular::celular_decidir,
            celular::celular_remover,
            celular::celular_publicar,
            celular::celular_resultado,
            celular::celular_cores,
            navegador::navegador_mostrar,
            navegador::navegador_posicionar,
            navegador::navegador_ir,
            navegador::navegador_abas,
            navegador::navegador_travar,
            navegador::navegador_fechar,
            navegador::navegador_apagar_logins,
            navegador::navegador_agente_ligar,
            navegador::navegador_agente_decidir,
            navegador::navegador_agente_parou,
            navegador::navegador_controle,
            navegador::navegador_esquecer_sites,
        ]))
        // Fechou a janela principal: o ícone e o painel flutuantes não ficam sozinhos (specs/013).
        .on_window_event(|w, e| {
            if w.label() == "main" && matches!(e, WindowEvent::Destroyed) {
                for nome in ["painel", "bolha"] {
                    if let Some(p) = w.app_handle().get_webview_window(nome) {
                        let _ = p.close();
                    }
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("erro ao iniciar o app")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                engine::kill_all(&app.state::<engine::Engines>());
                pty::kill_all(&app.state::<pty::Terms>());
                atualizacao::reabrir_se_preciso(app);
            }
        });
}
