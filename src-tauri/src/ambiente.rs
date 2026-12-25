//! Ambiente dos processos que o Koda abre quando ele roda como AppImage (só Linux).
//!
//! O AppImage aponta `LD_LIBRARY_PATH`, `PYTHONHOME` e outras variáveis para as bibliotecas
//! que ele carrega. O Koda precisa delas, mas os programas do sistema (python, node, curl,
//! git por https) quebram se as herdarem. Por isso a limpeza é feita em cada processo aberto,
//! e nunca no ambiente do próprio Koda.

use std::ffi::OsString;
use std::path::Path;
use std::process::Command;

/// Variáveis que o AppImage cria e que não servem para mais ninguém.
const DO_APPIMAGE: &[&str] = &["APPDIR", "APPIMAGE", "ARGV0", "OWD", "GTK_THEME", "PYTHONDONTWRITEBYTECODE"];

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

/// Vazio fora do AppImage. Um `APPDIR` herdado de outro programa não conta:
/// o executável do Koda precisa estar dentro dele.
fn mudancas() -> Mudancas {
    if !cfg!(target_os = "linux") {
        return Vec::new();
    }
    let Some(appdir) = std::env::var_os("APPDIR").filter(|d| Path::new(d).is_absolute()) else {
        return Vec::new();
    };
    let appdir = Path::new(&appdir);
    let dentro = match (std::env::current_exe(), appdir.canonicalize()) {
        (Ok(exe), Ok(real)) => real != Path::new("/") && exe.starts_with(real),
        _ => false,
    };
    if dentro { calcular(std::env::vars_os(), appdir) } else { Vec::new() }
}

/// `Command::new` com o ambiente do sistema. Usar para todo programa de fora do Koda.
pub fn comando(programa: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = Command::new(programa);
    for (k, v) in mudancas() {
        match v {
            Some(v) => c.env(k, v),
            None => c.env_remove(k),
        };
    }
    c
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

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;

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
