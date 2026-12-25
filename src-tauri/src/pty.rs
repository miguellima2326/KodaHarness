//! Terminais embutidos: um PTY por id, com o shell do usuário na pasta da sessão.
//! A saída vai para a interface pelo evento `pty-data` (bytes em base64).

use base64::{engine::general_purpose::STANDARD, Engine as _};
use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};

use crate::remote::{sh_quote, ssh_argv, RemoteOpts};

struct Term {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn portable_pty::Child + Send + Sync>,
    remoto: bool,
}

impl Term {
    /// Tem comando rodando? O shell põe cada comando em um grupo próprio, em primeiro plano.
    /// No Windows e por ssh não dá para saber: conta como ocupado.
    fn ocupado(&self) -> bool {
        #[cfg(unix)]
        if !self.remoto {
            return match (self.master.process_group_leader(), self.child.process_id()) {
                (Some(frente), Some(shell)) => frente as u32 != shell,
                _ => false,
            };
        }
        true
    }
}

#[derive(Default, Clone)]
pub struct Terms(Arc<Mutex<HashMap<String, Term>>>);

#[derive(Serialize, Clone)]
struct PtyData {
    id: String,
    data: String, // base64
}

fn default_shell() -> String {
    if cfg!(windows) {
        // PowerShell 7 se existir, senão o PowerShell que vem no Windows.
        if which::which("pwsh.exe").is_ok() { "pwsh.exe".into() } else { "powershell.exe".into() }
    } else {
        std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".into())
    }
}

#[tauri::command]
pub fn pty_open(
    app: AppHandle,
    terms: State<Terms>,
    id: String,
    cwd: String,
    cols: u16,
    rows: u16,
    remote: Option<RemoteOpts>,
) -> Result<(), String> {
    if terms.0.lock().unwrap().contains_key(&id) {
        return Ok(());
    }
    let pair = native_pty_system()
        .openpty(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
        .map_err(|e| e.to_string())?;
    let mut cmd = if let Some(r) = &remote {
        // Terminal na máquina remota, com o shell interativo da pessoa lá (research §8).
        let script = format!("cd -- {} 2>/dev/null || cd; exec \"${{SHELL:-/bin/sh}}\" -l", sh_quote(&cwd));
        let (bin, argv) = ssh_argv(&r.target, true, &script)?;
        let mut c = CommandBuilder::new(bin);
        c.args(argv);
        if let Some(h) = dirs::home_dir() {
            c.cwd(h);
        }
        c
    } else {
        let mut c = CommandBuilder::new(default_shell());
        c.cwd(&cwd);
        c
    };
    crate::ambiente::limpar_pty(&mut cmd);
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    for k in ["CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_SESSION_ID"] {
        cmd.env_remove(k);
    }
    let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
    drop(pair.slave);
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    {
        let (app, id, terms) = (app.clone(), id.clone(), terms.inner().clone());
        std::thread::spawn(move || {
            let mut buf = [0u8; 16 * 1024];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        let _ = app.emit("pty-data", PtyData { id: id.clone(), data: STANDARD.encode(&buf[..n]) });
                    }
                }
            }
            terms.0.lock().unwrap().remove(&id);
            let _ = app.emit("pty-exit", id);
        });
    }
    terms.0.lock().unwrap().insert(id, Term { master: pair.master, writer, child, remoto: remote.is_some() });
    Ok(())
}

#[tauri::command]
pub fn pty_write(terms: State<Terms>, id: String, data: String) -> Result<(), String> {
    let mut map = terms.0.lock().unwrap();
    let t = map.get_mut(&id).ok_or("terminal fechado")?;
    t.writer.write_all(data.as_bytes()).map_err(|e| e.to_string())?;
    t.writer.flush().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pty_resize(terms: State<Terms>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    let map = terms.0.lock().unwrap();
    if let Some(t) = map.get(&id) {
        t.master
            .resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn pty_close(terms: State<Terms>, id: String) -> Result<(), String> {
    if let Some(mut t) = terms.0.lock().unwrap().remove(&id) {
        let _ = t.child.kill();
    }
    Ok(())
}

/// Quantos terminais perderiam um comando se o Koda fechasse agora (specs/021).
#[tauri::command]
pub fn terminais_ocupados(terms: State<Terms>) -> usize {
    terms.0.lock().unwrap().values().filter(|t| t.ocupado()).count()
}

pub fn kill_all(terms: &Terms) {
    for (_, mut t) in terms.0.lock().unwrap().drain() {
        let _ = t.child.kill();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(unix)]
    fn sabe_se_ha_comando_rodando() {
        let pair = native_pty_system().openpty(PtySize { rows: 24, cols: 80, pixel_width: 0, pixel_height: 0 }).unwrap();
        let mut c = CommandBuilder::new("/bin/bash");
        c.args(["--norc", "-i"]);
        let child = pair.slave.spawn_command(c).unwrap();
        drop(pair.slave);
        // Sem alguém lendo, o shell trava ao escrever.
        let mut r = pair.master.try_clone_reader().unwrap();
        std::thread::spawn(move || { let mut b = [0u8; 1024]; while matches!(r.read(&mut b), Ok(n) if n > 0) {} });
        let writer = pair.master.take_writer().unwrap();
        let mut t = Term { master: pair.master, writer, child, remoto: false };
        let espera = |t: &Term, quer: bool| (0..100).any(|_| { std::thread::sleep(std::time::Duration::from_millis(50)); t.ocupado() == quer });
        std::thread::sleep(std::time::Duration::from_millis(500));
        assert!(espera(&t, false), "shell parado não é ocupado");
        t.writer.write_all(b"sleep 30\r").unwrap();
        assert!(espera(&t, true), "sleep rodando é ocupado");
        t.writer.write_all(b"\x03").unwrap();
        assert!(espera(&t, false), "depois do Ctrl+C volta a livre");
        t.remoto = true;
        assert!(t.ocupado(), "remoto conta como ocupado");
        let _ = t.child.kill();
    }
    #[test]
    fn shell_roda_comando() {
        let pair = native_pty_system().openpty(PtySize { rows: 24, cols: 80, pixel_width: 0, pixel_height: 0 }).unwrap();
        let mut cmd = CommandBuilder::new(default_shell());
        cmd.cwd("/tmp");
        let mut child = pair.slave.spawn_command(cmd).unwrap();
        drop(pair.slave);
        let mut r = pair.master.try_clone_reader().unwrap();
        let mut w = pair.master.take_writer().unwrap();
        w.write_all(b"echo koda-$((40+2)); pwd; exit\r").unwrap();
        let mut out = Vec::new();
        let _ = r.read_to_end(&mut out);
        let _ = child.wait();
        let s = String::from_utf8_lossy(&out);
        assert!(s.contains("koda-42"), "saída: {s}");
        assert!(s.contains("/tmp"), "saída: {s}");
    }
}
