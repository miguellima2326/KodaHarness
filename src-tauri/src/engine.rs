//! Gerenciador genérico de processos de agentes (claude, agy, opencode, codex…).
//! O protocolo de cada motor fica na interface (src/engines); aqui só iniciamos
//! o processo, escrevemos linhas JSON no stdin e emitimos cada linha do stdout.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};

use crate::remote::{kill_remote_group, remote_script, ssh_command, RemoteOpts};
use std::time::Duration;

struct Live {
    /// Distingue o processo atual de um anterior da mesma sessão.
    geracao: u64,
    child: Child,
    stdin: ChildStdin,
    /// Sessão remota: destino ssh e o grupo de processos anunciado pela máquina (KODA_PID).
    remote: Option<(String, Arc<Mutex<Option<u32>>>)>,
}

impl Live {
    fn remote_pid(&self) -> Option<(String, u32)> {
        self.remote.as_ref().and_then(|(t, p)| p.lock().unwrap().map(|pid| (t.clone(), pid)))
    }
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
    #[serde(default)]
    pub remote: Option<RemoteOpts>,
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
        let _ = std::process::Command::new("taskkill")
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
    remote: Option<RemoteOpts>,
) -> Result<CaptureOut, String> {
    if let Some(r) = remote {
        // Na máquina remota: o programa é procurado lá, com o PATH capturado no teste.
        return tauri::async_runtime::spawn_blocking(move || {
            let script = remote_script(cwd.as_deref(), &program, &args, &env.unwrap_or_default(), r.path.as_deref(), false);
            let out = ssh_command(&r.target, &script)?.stdin(Stdio::null()).output().map_err(|e| e.to_string())?;
            Ok(CaptureOut {
                code: out.status.code(),
                stdout: String::from_utf8_lossy(&out.stdout).into_owned(),
                stderr: String::from_utf8_lossy(&out.stderr).into_owned(),
            })
        })
        .await
        .map_err(|e| e.to_string())?;
    }
    let bin = resolve_program(&program).ok_or(format!("`{program}` não encontrado"))?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = crate::ambiente::comando(bin);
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
    let remote_pid = Arc::new(Mutex::new(None::<u32>));
    let mut cmd = if let Some(r) = &opts.remote {
        let script = remote_script(Some(&opts.cwd), &opts.program, &opts.args, &opts.env, r.path.as_deref(), true);
        ssh_command(&r.target, &script)?
    } else {
        let bin = resolve_program(&opts.program)
            .ok_or_else(|| format!("não encontrei o executável `{}`. Ajuste o caminho nas Configurações.", opts.program))?;
        let mut c = crate::ambiente::comando(bin);
        c.args(&opts.args).current_dir(&opts.cwd);
        c
    };
    cmd.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    // Se o app foi aberto de dentro de outra sessão do Claude Code, não vaza esse contexto.
    for (k, _) in std::env::vars() {
        if k == "CLAUDECODE" || k.starts_with("CLAUDE_CODE_") || k == "CLAUDE_PID" || k == "CLAUDE_EFFORT" {
            cmd.env_remove(k);
        }
    }
    if opts.remote.is_none() {
        for (k, v) in &opts.env {
            cmd.env(k, v);
        }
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
    static GERACAO: AtomicU64 = AtomicU64::new(0);
    let geracao = GERACAO.fetch_add(1, Ordering::Relaxed);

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
            // Só quem terminou sozinho avisa; o encerrado pelo app é tratado em `stop_process`.
            let meu = {
                let mut m = engines.0.lock().unwrap();
                if m.get(&id).is_some_and(|l| l.geracao == geracao) { m.remove(&id) } else { None }
            };
            if let Some(mut l) = meu {
                let code = l.child.wait().ok().and_then(|s| s.code());
                emit(&app, &id, "exit", json!({ "code": code }));
            }
        });
    }
    {
        let (app, id, pid) = (app.clone(), id.clone(), remote_pid.clone());
        let remote = opts.remote.is_some();
        std::thread::spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                if remote {
                    if let Some(n) = line.strip_prefix("KODA_PID ").and_then(|n| n.trim().parse::<u32>().ok()) {
                        *pid.lock().unwrap() = Some(n);
                        continue;
                    }
                }
                emit(&app, &id, "stderr", json!(line));
            }
        });
    }
    let remote = opts.remote.map(|r| (r.target, remote_pid));
    engines.0.lock().unwrap().insert(id, Live { geracao, child, stdin, remote });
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
pub fn stop_process(app: AppHandle, engines: State<Engines>, local_id: String, silencioso: Option<bool>) -> Result<(), String> {
    let live = engines.0.lock().unwrap().remove(&local_id);
    if let Some(mut live) = live {
        // Primeiro o grupo na máquina remota (em segundo plano), depois o ssh local.
        if let Some((target, pid)) = live.remote_pid() {
            std::thread::spawn(move || kill_remote_group(&target, pid, Duration::from_secs(8)));
        }
        kill_tree(&mut live.child);
        // Num reinício não há o que avisar: o processo novo vem em seguida.
        if silencioso != Some(true) {
            emit(&app, &local_id, "exit", json!({ "code": Value::Null }));
        }
    }
    Ok(())
}

pub fn kill_all(engines: &Engines) {
    let all: Vec<Live> = engines.0.lock().unwrap().drain().map(|(_, l)| l).collect();
    // Ao fechar o Koda: encerra os grupos remotos em paralelo, esperando no máximo ~4 s.
    let remotes: Vec<_> = all
        .iter()
        .filter_map(Live::remote_pid)
        .map(|(t, pid)| std::thread::spawn(move || kill_remote_group(&t, pid, Duration::from_secs(4))))
        .collect();
    for mut live in all {
        kill_tree(&mut live.child);
    }
    for h in remotes {
        let _ = h.join();
    }
}
