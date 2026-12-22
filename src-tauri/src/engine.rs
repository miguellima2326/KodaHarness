//! Gerenciador genérico de processos de agentes (claude, agy, opencode, codex…).
//! O protocolo de cada motor fica na interface (src/engines); aqui só iniciamos
//! o processo, escrevemos linhas JSON no stdin e emitimos cada linha do stdout.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};

struct Live {
    child: Child,
    stdin: ChildStdin,
}

#[derive(Default, Clone)]
pub struct Engines(Arc<Mutex<HashMap<String, Live>>>);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartOpts {
    pub local_id: String,
    pub program: String,
    pub args: Vec<String>,
    pub cwd: String,
    #[serde(default)]
    pub env: HashMap<String, String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct EngineEvent {
    local_id: String,
    kind: &'static str, // "line" | "stderr" | "exit"
    data: Value,
}

/// Apps abertos pelo menu do sistema nem sempre herdam o PATH do shell,
/// então procuramos também nos lugares de instalação comuns.
pub fn resolve_program(name: &str) -> Option<PathBuf> {
    let p = PathBuf::from(name);
    if p.is_absolute() {
        return p.exists().then_some(p);
    }
    if let Ok(found) = which::which(name) {
        return Some(found);
    }
    let home = dirs::home_dir().unwrap_or_default();
    let dirs = [
        home.join(".local/bin"),
        home.join(".claude/local"),
        home.join(".npm-global/bin"),
        home.join(".bun/bin"),
        home.join(".opencode/bin"),
        home.join(".cargo/bin"),
        PathBuf::from("/usr/local/bin"),
        PathBuf::from("/opt/homebrew/bin"),
        PathBuf::from("/usr/bin"),
        home.join("AppData/Roaming/npm"),
        home.join("AppData/Local/Programs"),
        home.join("scoop/shims"),
        home.join(".local/share/pnpm"),
        home.join("AppData/Local/pnpm"),
    ];
    let exts: &[&str] = if cfg!(windows) { &[".exe", ".cmd", ""] } else { &[""] };
    dirs.iter()
        .flat_map(|d| exts.iter().map(move |e| d.join(format!("{name}{e}"))))
        .find(|p| p.exists())
}

/// Encerra o processo e os filhos dele. No Windows os CLIs do npm são scripts `.cmd`
/// que abrem o `node` por baixo: matar só o `.cmd` deixaria o agente rodando escondido.
fn kill_tree(child: &mut Child) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("taskkill")
            .args(["/PID", &child.id().to_string(), "/T", "/F"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(0x0800_0000)
            .status();
    }
    let _ = child.kill();
    let _ = child.wait();
}

fn emit(app: &AppHandle, local_id: &str, kind: &'static str, data: Value) {
    let _ = app.emit("engine-event", EngineEvent { local_id: local_id.to_owned(), kind, data });
}

#[tauri::command]
pub fn which_program(name: String) -> Option<String> {
    resolve_program(&name).map(|p| p.to_string_lossy().into())
}

/// Roda um comando curto (ex.: `claude plugin list --json`) e devolve a saída.
#[derive(Serialize)]
pub struct CaptureOut {
    code: Option<i32>,
    stdout: String,
    stderr: String,
}

#[tauri::command]
pub async fn run_capture(
    program: String,
    args: Vec<String>,
    cwd: Option<String>,
    env: Option<HashMap<String, String>>,
) -> Result<CaptureOut, String> {
    let bin = resolve_program(&program).ok_or(format!("`{program}` não encontrado"))?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = Command::new(bin);
        cmd.args(args).stdin(Stdio::null());
        if let Some(d) = cwd.filter(|d| !d.is_empty()) {
            cmd.current_dir(d);
        }
        for (k, _) in std::env::vars() {
            if k == "CLAUDECODE" || k.starts_with("CLAUDE_CODE_") {
                cmd.env_remove(k);
            }
        }
        for (k, v) in env.unwrap_or_default() {
            cmd.env(k, v);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000);
        }
        let out = cmd.output().map_err(|e| e.to_string())?;
        Ok(CaptureOut {
            code: out.status.code(),
            stdout: String::from_utf8_lossy(&out.stdout).into_owned(),
            stderr: String::from_utf8_lossy(&out.stderr).into_owned(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn start_process(app: AppHandle, engines: State<Engines>, opts: StartOpts) -> Result<(), String> {
    if engines.0.lock().unwrap().contains_key(&opts.local_id) {
        return Ok(());
    }
    let bin = resolve_program(&opts.program)
        .ok_or_else(|| format!("não encontrei o executável `{}`. Ajuste o caminho nas Configurações.", opts.program))?;
    let mut cmd = Command::new(bin);
    cmd.args(&opts.args)
        .current_dir(&opts.cwd)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    // Se o app foi aberto de dentro de outra sessão do Claude Code, não vaza esse contexto.
    for (k, _) in std::env::vars() {
        if k == "CLAUDECODE" || k.starts_with("CLAUDE_CODE_") || k == "CLAUDE_PID" || k == "CLAUDE_EFFORT" {
            cmd.env_remove(k);
        }
    }
    for (k, v) in &opts.env {
        cmd.env(k, v);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }

    let mut child = cmd.spawn().map_err(|e| format!("falha ao iniciar {}: {e}", opts.program))?;
    let stdout = child.stdout.take().unwrap();
    let stderr = child.stderr.take().unwrap();
    let stdin = child.stdin.take().unwrap();
    let id = opts.local_id.clone();

    {
        let (app, id, engines) = (app.clone(), id.clone(), engines.inner().clone());
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                match serde_json::from_str::<Value>(&line) {
                    Ok(v) => emit(&app, &id, "line", v),
                    Err(_) if line.trim().is_empty() => {}
                    Err(_) => emit(&app, &id, "stderr", json!(line)),
                }
            }
            let code = engines
                .0
                .lock()
                .unwrap()
                .remove(&id)
                .and_then(|mut l| l.child.wait().ok())
                .and_then(|s| s.code());
            emit(&app, &id, "exit", json!({ "code": code }));
        });
    }
    {
        let (app, id) = (app.clone(), id.clone());
        std::thread::spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                emit(&app, &id, "stderr", json!(line));
            }
        });
    }
    engines.0.lock().unwrap().insert(id, Live { child, stdin });
    Ok(())
}

#[tauri::command]
pub fn write_stdin(engines: State<Engines>, local_id: String, msg: Value) -> Result<(), String> {
    let mut map = engines.0.lock().unwrap();
    let live = map.get_mut(&local_id).ok_or("a sessão não está rodando")?;
    let mut line = serde_json::to_string(&msg).map_err(|e| e.to_string())?;
    line.push('\n');
    live.stdin.write_all(line.as_bytes()).map_err(|e| e.to_string())?;
    live.stdin.flush().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn stop_process(engines: State<Engines>, local_id: String) -> Result<(), String> {
    let live = engines.0.lock().unwrap().remove(&local_id);
    if let Some(mut live) = live {
        kill_tree(&mut live.child);
    }
    Ok(())
}

pub fn kill_all(engines: &Engines) {
    let all: Vec<Live> = engines.0.lock().unwrap().drain().map(|(_, l)| l).collect();
    for mut live in all {
        kill_tree(&mut live.child);
    }
}
