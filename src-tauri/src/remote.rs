//! Máquinas remotas por SSH (specs/002-agentes-remotos-ssh).
//! Usa o `ssh` do sistema: herda chaves, `~/.ssh/config`, apelidos e VPN da pessoa.
//! Nunca pede senha (`BatchMode=yes`) e nunca aceita chave de máquina sem confirmação.

use crate::engine::resolve_program;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RemoteOpts {
    pub target: String,
    /// PATH capturado no teste da máquina (o `.zshrc` não roda em ssh não interativo).
    #[serde(default)]
    pub path: Option<String>,
}

/// Aspas simples de shell POSIX: `it's` → `'it'\''s'`.
pub fn sh_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

fn valid_env_key(k: &str) -> bool {
    let mut c = k.chars();
    matches!(c.next(), Some(ch) if ch == '_' || ch.is_ascii_alphabetic()) && c.all(|ch| ch == '_' || ch.is_ascii_alphanumeric())
}

/// Script POSIX que roda na máquina remota (research §3).
pub fn remote_script(
    cwd: Option<&str>,
    program: &str,
    args: &[String],
    env: &HashMap<String, String>,
    path: Option<&str>,
    announce_pid: bool,
) -> String {
    let mut s = String::new();
    if announce_pid {
        // O sshd faz do comando um líder de sessão: pid = grupo. O Rust usa isso para parar tudo.
        s.push_str("printf 'KODA_PID %s\\n' $$ >&2\n");
    }
    if let Some(d) = cwd.filter(|d| !d.is_empty()) {
        let q = sh_quote(d);
        s.push_str(&format!("cd -- {q} || {{ printf 'Koda: pasta não encontrada na máquina remota: %s\\n' {q} >&2; exit 97; }}\n"));
    }
    if let Some(p) = path.filter(|p| !p.is_empty()) {
        s.push_str(&format!("PATH={}; export PATH\n", sh_quote(p)));
    }
    let mut keys: Vec<_> = env.keys().filter(|k| valid_env_key(k)).collect();
    keys.sort();
    for k in keys {
        s.push_str(&format!("{k}={}; export {k}\n", sh_quote(&env[k])));
    }
    s.push_str("exec");
    for a in std::iter::once(program).chain(args.iter().map(String::as_str)) {
        s.push(' ');
        s.push_str(&sh_quote(a));
    }
    s.push('\n');
    s
}

/// Separa `usuario@host:porta` (o ssh não aceita `:porta` no destino).
fn split_target(target: &str) -> Result<(String, Option<String>), String> {
    let t = target.trim();
    if t.is_empty() || t.starts_with('-') || t.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("endereço da máquina inválido".into());
    }
    if let Some((h, p)) = t.rsplit_once(':') {
        if !h.contains(':') && !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()) {
            return Ok((h.to_string(), Some(p.to_string())));
        }
    }
    Ok((t.to_string(), None))
}

fn ssh_bin() -> Result<PathBuf, String> {
    resolve_program("ssh").ok_or_else(|| "não encontrei o `ssh` neste computador (OpenSSH).".into())
}

fn base_opts(tty: bool) -> Vec<String> {
    let mut v: Vec<String> = vec![if tty { "-tt" } else { "-T" }.into()];
    for o in ["BatchMode=yes", "ConnectTimeout=10", "ServerAliveInterval=15", "ServerAliveCountMax=3"] {
        v.push("-o".into());
        v.push(o.into());
    }
    // Multiplexação: o painel de alterações faz várias chamadas seguidas (research §5).
    // O ssh.exe do Windows não suporta ControlMaster.
    if !cfg!(windows) {
        let dir = std::env::var_os("XDG_RUNTIME_DIR").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
        v.push("-o".into());
        v.push("ControlMaster=auto".into());
        v.push("-o".into());
        v.push(format!("ControlPath={}", dir.join("koda-ssh-%C").to_string_lossy()));
        v.push("-o".into());
        v.push("ControlPersist=60".into());
    }
    v
}

/// Argumentos completos do `ssh` para rodar `script` na máquina.
pub fn ssh_argv(target: &str, tty: bool, script: &str) -> Result<(PathBuf, Vec<String>), String> {
    let (host, port) = split_target(target)?;
    let mut v = base_opts(tty);
    if let Some(p) = port {
        v.push("-p".into());
        v.push(p);
    }
    v.push("--".into());
    v.push(host);
    v.push(format!("exec /bin/sh -c {}", sh_quote(script)));
    Ok((ssh_bin()?, v))
}

pub fn ssh_command(target: &str, script: &str) -> Result<Command, String> {
    let (bin, argv) = ssh_argv(target, false, script)?;
    let mut c = crate::ambiente::comando(bin);
    c.args(argv);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    Ok(c)
}

/// Roda e espera no máximo `secs`; mata o processo se passar.
pub(crate) fn output_timeout(mut cmd: Command, stdin: Option<String>, secs: u64) -> Result<(Option<i32>, String, String), String> {
    cmd.stdin(if stdin.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    if let (Some(text), Some(mut w)) = (stdin, child.stdin.take()) {
        let _ = w.write_all(text.as_bytes());
    }
    let (mut out, mut err) = (child.stdout.take().unwrap(), child.stderr.take().unwrap());
    let to = std::thread::spawn(move || {
        let mut s = String::new();
        let _ = std::io::Read::read_to_string(&mut out, &mut s);
        s
    });
    let te = std::thread::spawn(move || {
        let mut s = String::new();
        let _ = std::io::Read::read_to_string(&mut err, &mut s);
        s
    });
    let start = Instant::now();
    let code = loop {
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            break st.code();
        }
        if start.elapsed() > Duration::from_secs(secs) {
            let _ = child.kill();
            let _ = child.wait();
            break None;
        }
        std::thread::sleep(Duration::from_millis(50));
    };
    Ok((code, to.join().unwrap_or_default(), te.join().unwrap_or_default()))
}

#[derive(Serialize)]
pub struct RawOut {
    code: Option<i32>,
    stdout: String,
    stderr: String,
}

const PROBE: &str = r#"
printf 'KODA_OS %s %s\n' "$(uname -s)" "$(uname -r)"
printf 'KODA_HOME %s\n' "$HOME"
T=""; command -v timeout >/dev/null 2>&1 && T="timeout 8"
P=$($T "${SHELL:-/bin/sh}" -lic 'printf "\nKODA_PATH=%s\n" "$PATH"' </dev/null 2>/dev/null | sed -n 's/^KODA_PATH=//p' | tail -n 1)
[ -n "$P" ] && PATH="$P"
printf 'KODA_PATH %s\n' "$PATH"
for p in claude codex-acp codex opencode agy git gh npm; do printf 'KODA_BIN %s %s\n' "$p" "$(command -v "$p" 2>/dev/null)"; done
"#;

/// Testa a máquina: sistema, pasta pessoal, PATH do shell interativo e programas encontrados.
#[tauri::command]
pub async fn remote_probe(target: String) -> Result<RawOut, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let cmd = ssh_command(&target, PROBE)?;
        let (code, stdout, stderr) = output_timeout(cmd, None, 25)?;
        Ok(RawOut { code, stdout, stderr })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
pub struct HostKeys {
    host: String,
    lines: Vec<String>,
    fingerprints: Vec<String>,
}

/// Chaves que a máquina apresenta agora, para a pessoa conferir antes de confiar.
#[tauri::command]
pub async fn remote_host_keys(target: String) -> Result<HostKeys, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (host, port) = split_target(&target)?;
        // Resolve apelidos do ~/.ssh/config para o nome/porta reais.
        let mut g = crate::ambiente::comando(ssh_bin()?);
        g.arg("-G");
        if let Some(p) = &port {
            g.args(["-p", p]);
        }
        g.arg("--").arg(&host);
        let (_, cfg, _) = output_timeout(g, None, 10)?;
        let get = |k: &str| cfg.lines().find_map(|l| l.strip_prefix(&format!("{k} ")).map(str::to_string));
        let real = get("hostname").unwrap_or(host.clone());
        let real_port = get("port").unwrap_or_else(|| "22".into());

        let scan = resolve_program("ssh-keyscan").ok_or("não encontrei o `ssh-keyscan`")?;
        let mut k = crate::ambiente::comando(scan);
        k.args(["-T", "5", "-p", &real_port, "--", &real]);
        let (_, out, _) = output_timeout(k, None, 15)?;
        let lines: Vec<String> = out.lines().filter(|l| !l.starts_with('#') && valid_key_line(l)).map(str::to_string).collect();
        if lines.is_empty() {
            return Err("a máquina não apresentou chaves (não respondeu?)".into());
        }
        let kg = resolve_program("ssh-keygen").ok_or("não encontrei o `ssh-keygen`")?;
        let mut f = crate::ambiente::comando(kg);
        f.args(["-l", "-f", "-"]);
        let (_, fp, _) = output_timeout(f, Some(lines.join("\n") + "\n"), 10)?;
        let fingerprints = fp.lines().map(str::to_string).filter(|l| l.contains("SHA256:")).collect();
        let host = if real_port == "22" { real } else { format!("[{real}]:{real_port}") };
        Ok(HostKeys { host, lines, fingerprints })
    })
    .await
    .map_err(|e| e.to_string())?
}

const KEY_TYPES: &[&str] = &[
    "ssh-ed25519", "ssh-rsa", "ecdsa-sha2-nistp256", "ecdsa-sha2-nistp384", "ecdsa-sha2-nistp521",
    "sk-ssh-ed25519@openssh.com", "sk-ecdsa-sha2-nistp256@openssh.com",
];

fn valid_key_line(l: &str) -> bool {
    let p: Vec<&str> = l.split_whitespace().collect();
    p.len() == 3
        && !p[0].starts_with('-')
        && p[0].chars().all(|c| c.is_ascii_alphanumeric() || "[]:.-_,".contains(c))
        && KEY_TYPES.contains(&p[1])
        && p[2].chars().all(|c| c.is_ascii_alphanumeric() || "+/=".contains(c))
}

/// Acrescenta ao `~/.ssh/known_hosts` exatamente as linhas que a pessoa conferiu.
#[tauri::command]
pub fn trust_host_keys(lines: Vec<String>) -> Result<(), String> {
    if lines.is_empty() || !lines.iter().all(|l| valid_key_line(l)) {
        return Err("chaves inválidas".into());
    }
    let dir = dirs::home_dir().ok_or("sem pasta pessoal")?.join(".ssh");
    if !dir.exists() {
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700));
        }
    }
    let path = dir.join("known_hosts");
    let mut f = std::fs::OpenOptions::new().create(true).append(true).open(&path).map_err(|e| e.to_string())?;
    let mut text = String::new();
    if std::fs::metadata(&path).map(|m| m.len() > 0).unwrap_or(false) {
        text.push('\n');
    }
    text.push_str(&lines.join("\n"));
    text.push('\n');
    f.write_all(text.as_bytes()).map_err(|e| e.to_string())
}

/// Encerra o grupo de processos do agente na máquina remota (research §4):
/// TERM, 2 s de espera e KILL. Fechar o ssh não basta: o processo sobreviveria lá.
pub fn kill_remote_group(target: &str, pid: u32, max_wait: Duration) {
    if pid <= 1 {
        return;
    }
    let script = format!("kill -TERM -- -{pid} 2>/dev/null || exit 0; sleep 2; kill -KILL -- -{pid} 2>/dev/null; exit 0");
    if let Ok(cmd) = ssh_command(target, &script) {
        let _ = output_timeout(cmd, None, max_wait.as_secs().max(1));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aspas() {
        assert_eq!(sh_quote("a b"), "'a b'");
        assert_eq!(sh_quote("it's"), "'it'\\''s'");
        assert_eq!(sh_quote("$HOME `x`"), "'$HOME `x`'");
    }

    #[test]
    fn script_com_pid_pasta_path_e_env() {
        let mut env = HashMap::new();
        env.insert("API_KEY".into(), "x'y".into());
        env.insert("1RUIM".into(), "z".into());
        let s = remote_script(Some("/home/u/meu projeto"), "claude", &["-p".into(), "--x=1".into()], &env, Some("/a:/b"), true);
        assert!(s.starts_with("printf 'KODA_PID %s\\n' $$ >&2\n"));
        assert!(s.contains("cd -- '/home/u/meu projeto' ||"));
        assert!(s.contains("PATH='/a:/b'; export PATH\n"));
        assert!(s.contains("API_KEY='x'\\''y'; export API_KEY\n"));
        assert!(!s.contains("1RUIM"));
        assert!(s.ends_with("exec 'claude' '-p' '--x=1'\n"));
        let sem = remote_script(None, "git", &[], &HashMap::new(), None, false);
        assert_eq!(sem, "exec 'git'\n");
    }

    #[test]
    fn destino() {
        assert_eq!(split_target("u@h").unwrap(), ("u@h".into(), None));
        assert_eq!(split_target("u@h:2222").unwrap(), ("u@h".into(), Some("2222".into())));
        assert_eq!(split_target("pc3060").unwrap(), ("pc3060".into(), None));
        assert!(split_target("-oProxyCommand=x").is_err());
        assert!(split_target("u@h x").is_err());
        assert!(split_target("").is_err());
    }

    #[test]
    fn linhas_de_chave() {
        assert!(valid_key_line("192.168.1.3 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI+/="));
        assert!(valid_key_line("[h.local]:2222 ecdsa-sha2-nistp256 AAAA"));
        assert!(!valid_key_line("h ssh-ed25519 AAAA extra"));
        assert!(!valid_key_line("h ssh-dss AAAA"));
        assert!(!valid_key_line("h ssh-ed25519 AA;rm"));
        assert!(!valid_key_line("-h ssh-ed25519 AAAA"));
    }

    /// Contra uma máquina de verdade: `KODA_TEST_SSH=usuario@host cargo test -- --ignored maquina_real`
    #[test]
    #[ignore]
    fn maquina_real() {
        let Ok(t) = std::env::var("KODA_TEST_SSH") else { return };
        // 1) sondagem
        let (c, out, err) = output_timeout(ssh_command(&t, PROBE).unwrap(), None, 25).unwrap();
        assert_eq!(c, Some(0), "probe falhou: {err}");
        assert!(out.contains("KODA_OS Linux"), "{out}");
        let path = out.lines().find_map(|l| l.strip_prefix("KODA_PATH ")).unwrap().to_string();
        // 2) "agente" que anuncia o PID, deixa um filho vivo e fica esperando
        let script = remote_script(Some("/tmp"), "sh", &["-c".into(), "sleep 300 & echo pronto; wait".into()], &HashMap::new(), Some(&path), true);
        let mut child = ssh_command(&t, &script).unwrap().stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().unwrap();
        let mut err = std::io::BufReader::new(child.stderr.take().unwrap());
        let mut line = String::new();
        std::io::BufRead::read_line(&mut err, &mut line).unwrap();
        let pid: u32 = line.strip_prefix("KODA_PID ").unwrap().trim().parse().unwrap();
        let mut outp = std::io::BufReader::new(child.stdout.take().unwrap());
        let mut l2 = String::new();
        std::io::BufRead::read_line(&mut outp, &mut l2).unwrap();
        assert_eq!(l2.trim(), "pronto");
        let vivos = |pid: u32| {
            let (_, o, _) = output_timeout(ssh_command(&t, &format!("pgrep -g {pid} | wc -l")).unwrap(), None, 15).unwrap();
            o.trim().parse::<u32>().unwrap_or(99)
        };
        assert!(vivos(pid) >= 2, "esperava o sh e o sleep vivos");
        // 3) parar: grupo remoto e depois o ssh local
        kill_remote_group(&t, pid, Duration::from_secs(8));
        let _ = child.kill();
        let _ = child.wait();
        assert_eq!(vivos(pid), 0, "sobrou processo na máquina remota");
        // 4) pasta inexistente → código 97
        let s = remote_script(Some("/nao/existe"), "true", &[], &HashMap::new(), None, false);
        let (c, _, e) = output_timeout(ssh_command(&t, &s).unwrap(), None, 15).unwrap();
        assert_eq!(c, Some(97), "{e}");
    }
}
