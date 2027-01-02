//! Ambiente dos processos que o Koda abre quando ele roda como AppImage (só Linux).
//!
//! O AppImage aponta `LD_LIBRARY_PATH`, `PYTHONHOME` e outras variáveis para as bibliotecas
//! que ele carrega. O Koda precisa delas, mas os programas do sistema (python, node, curl,
//! git por https) quebram se as herdarem. Por isso a limpeza é feita em cada processo aberto,
//! e nunca no ambiente do próprio Koda.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;

/// Variáveis que o AppImage cria e que não servem para mais ninguém.
const DO_APPIMAGE: &[&str] = &["APPDIR", "APPIMAGE", "ARGV0", "OWD", "GTK_THEME", "PYTHONDONTWRITEBYTECODE",
    "GST_REGISTRY_1_0", "GST_REGISTRY_REUSE_PLUGIN_SCANNER"];

/// O que mudar no ambiente: valor novo, ou `None` para remover.
type Mudancas = Vec<(OsString, Option<OsString>)>;

/// Tira das listas (`PATH`, `LD_LIBRARY_PATH`…) só os caminhos de dentro do AppImage.
fn calcular(vars: impl Iterator<Item = (OsString, OsString)>, appdir: &Path) -> Mudancas {
    vars.filter_map(|(k, v)| {
        if DO_APPIMAGE.iter().any(|n| k == *n) {
            return Some((k, None));
        }
        let (de_dentro, resto): (Vec<_>, Vec<_>) = std::env::split_paths(&v).partition(|p| p.starts_with(appdir));
        if de_dentro.is_empty() {
            return None;
        }
        let resto: Vec<_> = resto.into_iter().filter(|p| !p.as_os_str().is_empty()).collect();
        // O AppImage acrescenta `/usr/share` por conta própria: sozinho, ele esconderia
        // o padrão do sistema, que também tem `/usr/local/share`.
        let so_o_padrao = k == "XDG_DATA_DIRS" && resto.iter().all(|p| p == Path::new("/usr/share"));
        if resto.is_empty() || so_o_padrao {
            return Some((k, None));
        }
        let novo = std::env::join_paths(resto).ok()?;
        Some((k, Some(novo)))
    })
    .collect()
}

/// A pasta do AppImage em que o Koda roda, ou `None` fora dele. Um `APPDIR` herdado de outro
/// programa não conta: o executável do Koda precisa estar dentro dele.
fn appdir() -> Option<PathBuf> {
    if !cfg!(target_os = "linux") {
        return None;
    }
    let appdir = PathBuf::from(std::env::var_os("APPDIR")?);
    let real = appdir.canonicalize().ok()?;
    let dentro = appdir.is_absolute() && real != Path::new("/") && std::env::current_exe().ok()?.starts_with(real);
    dentro.then_some(appdir)
}

fn mudancas() -> Mudancas {
    appdir().map(|d| calcular(std::env::vars_os(), &d)).unwrap_or_default()
}

/// Chamar no começo do `run`. O GStreamer do AppImage guarda a lista de plugins num arquivo próprio:
/// o padrão é o mesmo dos programas do sistema, e cada um refaria a lista do outro.
#[cfg(target_os = "linux")]
pub fn preparar_som() {
    if let (Some(_), Some(cache)) = (appdir(), dirs::cache_dir()) {
        // SAFETY: roda antes de o app criar qualquer thread.
        unsafe { std::env::set_var("GST_REGISTRY_1_0", cache.join("dev.miguel.cockpit/gstreamer.bin")) };
    }
}

/// `Command::new` com o ambiente do sistema. Usar para todo programa de fora do Koda.
pub fn comando(programa: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = Command::new(programa);
    limpar(&mut c);
    c
}

fn limpar(c: &mut Command) {
    let m = mudancas();
    #[cfg(target_os = "linux")]
    if !m.is_empty() {
        use std::os::unix::process::CommandExt;
        // O AppImage fica montado enquanto alguém tiver o arquivo de controle dele aberto. Um
        // programa que sobrevive ao Koda (navegador, a versão nova depois de atualizar) o seguraria.
        // SAFETY: só uma chamada de sistema entre o fork e o exec; se falhar, segue como antes.
        unsafe {
            c.pre_exec(|| {
                libc::syscall(libc::SYS_close_range, 3u32, u32::MAX, libc::CLOSE_RANGE_CLOEXEC);
                Ok(())
            });
        }
    }
    for (k, v) in m {
        match v {
            Some(v) => c.env(k, v),
            None => c.env_remove(k),
        };
    }
}

/// O mesmo para o terminal embutido.
pub fn limpar_pty(c: &mut portable_pty::CommandBuilder) {
    for (k, v) in mudancas() {
        match v {
            Some(v) => c.env(k, v),
            None => c.env_remove(k),
        }
    }
}

/// O que o Koda aceita abrir fora dele: links e arquivos `.md` da pasta pessoal, sem passar por
/// pastas ocultas.
fn pode_abrir(alvo: &str, home: &Path) -> bool {
    let minusculo = alvo.to_ascii_lowercase();
    if ["http://", "https://", "mailto:", "tel:"].iter().any(|p| minusculo.starts_with(p)) {
        return !alvo.chars().any(char::is_control);
    }
    let (Ok(p), Ok(home)) = (Path::new(alvo).canonicalize(), home.canonicalize()) else {
        return false;
    };
    let Ok(dentro) = p.strip_prefix(&home) else {
        return false;
    };
    p.is_file()
        && p.extension().is_some_and(|e| e.eq_ignore_ascii_case("md"))
        && !dentro.components().any(|c| c.as_os_str().to_string_lossy().starts_with('.'))
}

/// A janela do Koda só mostra o Koda: um endereço de fora tomaria o lugar do app, sem volta.
fn e_do_koda(url: &tauri::Url) -> bool {
    match (url.scheme(), url.host_str()) {
        ("about", _) => true,
        ("tauri", _) | ("http" | "https", Some("tauri.localhost")) => matches!(url.path(), "" | "/" | "/index.html"),
        ("http", Some("localhost")) => cfg!(debug_assertions) && url.port() == Some(1420),
        _ => false,
    }
}

/// Rede de segurança do `src/abrir.ts`: pega o que não passa pelo clique, como o menu do botão direito.
pub fn so_o_koda<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("so-o-koda")
        .on_navigation(|w, url| {
            // O navegador integrado tem as próprias regras (navegador.rs).
            if crate::navegador::e_pagina(w.label()) {
                return true;
            }
            let fica = e_do_koda(url);
            if !fica && matches!(url.scheme(), "http" | "https") && url.host_str() != Some("tauri.localhost") {
                tauri::async_runtime::spawn(abrir_fora(url.to_string()));
            }
            fica
        })
        .build()
}

/// Abre no programa padrão do sistema, sem as variáveis do AppImage.
#[tauri::command]
pub async fn abrir_fora(alvo: String) -> Result<(), String> {
    if !pode_abrir(&alvo, &dirs::home_dir().unwrap_or_default()) {
        return Err("o Koda não abre este endereço".into());
    }
    #[cfg(target_os = "linux")]
    {
        use std::process::Stdio;
        for mut c in open::commands(&alvo) {
            limpar(&mut c);
            c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
            if let Ok(mut filho) = c.spawn() {
                // O `xdg-open` pode esperar o programa fechar.
                std::thread::spawn(move || filho.wait());
                return Ok(());
            }
        }
        Err("não encontrei um programa para abrir".into())
    }
    #[cfg(not(target_os = "linux"))]
    open::that_detached(&alvo).map_err(|e| e.to_string())
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;

    #[test]
    fn abre_so_links_e_md_da_pasta_pessoal() {
        let home = std::env::temp_dir().join(format!("koda-abrir-{}", std::process::id()));
        std::fs::create_dir_all(home.join("p/.oculta")).unwrap();
        for f in ["p/spec.md", "p/roda.sh", "p/.oculta/a.md"] {
            std::fs::write(home.join(f), "x").unwrap();
        }
        std::os::unix::fs::symlink("/etc/hostname", home.join("p/fora.md")).unwrap();
        let arq = |f: &str| pode_abrir(home.join(f).to_str().unwrap(), &home);
        assert!(pode_abrir("https://github.com/x", &home) && pode_abrir("MAILTO:a@b.c", &home));
        assert!(!pode_abrir("file:///etc/passwd", &home) && !pode_abrir("javascript:1", &home) && !pode_abrir("-x", &home));
        assert!(arq("p/spec.md"));
        assert!(!arq("p/roda.sh") && !arq("p/.oculta/a.md") && !arq("p/fora.md") && !arq("p/nada.md"));
        assert!(!pode_abrir("/etc/hostname", &home));
        std::fs::remove_dir_all(home).unwrap();
    }

    #[test]
    fn a_janela_nao_sai_do_koda() {
        let ok = |u: &str| e_do_koda(&u.parse().unwrap());
        assert!(ok("tauri://localhost") && ok("tauri://localhost/index.html") && ok("http://tauri.localhost/") && ok("about:blank"));
        assert!(!ok("tauri://localhost/src/App.tsx") && !ok("http://tauri.localhost/README.md"));
        assert!(!ok("https://example.com/") && !ok("http://localhost:3000/") && !ok("file:///etc/hostname"));
    }

    const DIR: &str = "/tmp/.mount_Koda_x";

    fn rodar(k: &str, v: &str) -> Option<Option<String>> {
        let m = calcular([(k.into(), v.into())].into_iter(), Path::new(DIR));
        m.into_iter().next().map(|(_, v)| v.map(|v| v.into_string().unwrap()))
    }

    #[test]
    fn tira_so_os_caminhos_do_appimage() {
        let path = format!("{DIR}/usr/bin/:{DIR}//bin:/home/eu/.local/bin:/usr/bin");
        assert_eq!(rodar("PATH", &path), Some(Some("/home/eu/.local/bin:/usr/bin".into())));
        assert_eq!(rodar("LD_LIBRARY_PATH", &format!("{DIR}/usr/lib/:/opt/cuda/lib")), Some(Some("/opt/cuda/lib".into())));
    }

    #[test]
    fn remove_o_que_era_so_do_appimage() {
        assert_eq!(rodar("PYTHONHOME", &format!("{DIR}/usr/")), Some(None));
        assert_eq!(rodar("LD_LIBRARY_PATH", &format!("{DIR}/usr/lib/:{DIR}/lib/:")), Some(None));
        assert_eq!(rodar("APPIMAGE", "/home/eu/Koda.AppImage"), Some(None));
        assert_eq!(rodar("GST_PLUGIN_PATH_1_0", &format!("{DIR}/usr/lib/gstreamer-1.0")), Some(None));
        assert_eq!(rodar("GST_REGISTRY_1_0", "/home/eu/.cache/dev.miguel.cockpit/gstreamer.bin"), Some(None));
    }

    #[test]
    fn nao_mexe_no_resto() {
        assert_eq!(rodar("PATH", "/usr/bin::/bin"), None);
        assert_eq!(rodar("HOME", "/home/eu"), None);
        assert_eq!(rodar("LD_LIBRARY_PATH", &format!("{DIR}-outro/lib")), None);
    }

    #[test]
    fn pastas_de_dados_voltam_ao_padrao() {
        assert_eq!(rodar("XDG_DATA_DIRS", &format!("{DIR}/usr/share:/usr/share:")), Some(None));
        assert_eq!(
            rodar("XDG_DATA_DIRS", &format!("{DIR}/usr/share:/usr/share:/var/lib/flatpak/exports/share")),
            Some(Some("/usr/share:/var/lib/flatpak/exports/share".into()))
        );
    }

    /// Só faz sentido com este teste rodando no lugar do Koda dentro de um AppImage extraído:
    /// copiar o binário de teste para `squashfs-root/usr/bin/koda` e rodar
    /// `squashfs-root/AppRun --ignored appimage_real --nocapture`.
    #[test]
    #[ignore]
    fn appimage_real() {
        assert!(!mudancas().is_empty(), "não está dentro de um AppImage");
        let script = "python3 -c 'import json, ssl' && node -e 1 && curl --version >/dev/null && git ls-remote https://github.com/miguellima2326/KodaHarness.git HEAD >/dev/null && echo tudo-$((40+2))";
        let cru = Command::new("sh").args(["-c", script]).output().unwrap();
        assert!(!cru.status.success(), "sem a limpeza deveria falhar");
        let out = comando("sh").args(["-c", script]).output().unwrap();
        assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));

        let pty = portable_pty::native_pty_system().openpty(Default::default()).unwrap();
        let mut c = portable_pty::CommandBuilder::new("sh");
        c.args(["-c", script]);
        limpar_pty(&mut c);
        let mut filho = pty.slave.spawn_command(c).unwrap();
        drop(pty.slave);
        let mut saida = Vec::new();
        let _ = std::io::Read::read_to_end(&mut pty.master.try_clone_reader().unwrap(), &mut saida);
        assert!(filho.wait().unwrap().success(), "{}", String::from_utf8_lossy(&saida));
    }
}
