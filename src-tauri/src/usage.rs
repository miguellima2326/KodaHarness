//! Uso do Codex (specs/005, História 4): o Codex grava os limites em cada `token_count` dos
//! logs das sessões (`$CODEX_HOME/sessions/AAAA/MM/DD/rollout-*.jsonl`). O Koda só lê a última
//! linha com `rate_limits` do log mais recente; nenhuma credencial é lida.

use serde_json::Value;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

fn codex_home() -> Option<PathBuf> {
    if let Ok(h) = std::env::var("CODEX_HOME") {
        if !h.is_empty() {
            return Some(PathBuf::from(h));
        }
    }
    dirs_home().map(|h| h.join(".codex"))
}

fn dirs_home() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

/// Log `.jsonl` mais recente (por data de modificação), até 4 níveis abaixo de `dir`.
fn newest_jsonl(dir: &Path, depth: u8, best: &mut Option<(SystemTime, PathBuf)>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let Ok(md) = e.metadata() else { continue };
        if md.is_dir() {
            if depth > 0 {
                newest_jsonl(&p, depth - 1, best);
            }
        } else if p.extension().is_some_and(|x| x == "jsonl") {
            let t = md.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            if best.as_ref().is_none_or(|(bt, _)| t > *bt) {
                *best = Some((t, p));
            }
        }
    }
}

/// Última linha com `rate_limits` não nulo, lendo só o fim do arquivo.
pub fn last_rate_limits(text: &str) -> Option<Value> {
    for line in text.lines().rev() {
        if !line.contains("\"rate_limits\"") {
            continue;
        }
        let Ok(v) = serde_json::from_str::<Value>(line) else { continue };
        let rl = &v["payload"]["rate_limits"];
        if rl.is_object() {
            return Some(serde_json::json!({ "rate_limits": rl, "timestamp": v["timestamp"] }));
        }
    }
    None
}

/// `{ rate_limits, timestamp }` do log mais recente do Codex, ou `null`.
#[tauri::command]
pub async fn codex_rate_limits() -> Result<Option<Value>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(home) = codex_home() else { return Ok(None) };
        let mut best = None;
        newest_jsonl(&home.join("sessions"), 4, &mut best);
        let Some((_, path)) = best else { return Ok(None) };
        let mut f = std::fs::File::open(&path).map_err(|e| e.to_string())?;
        let len = f.metadata().map(|m| m.len()).unwrap_or(0);
        let start = len.saturating_sub(2 * 1024 * 1024);
        f.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
        let mut buf = Vec::new();
        f.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        Ok(last_rate_limits(&String::from_utf8_lossy(&buf)))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pega_a_ultima_linha_com_limites() {
        let log = concat!(
            r#"{"timestamp":"t1","type":"event_msg","payload":{"type":"token_count","rate_limits":{"primary":{"used_percent":10.0}}}}"#, "\n",
            r#"{"timestamp":"t2","type":"event_msg","payload":{"type":"token_count","rate_limits":{"primary":{"used_percent":44.0}}}}"#, "\n",
            r#"{"timestamp":"t3","type":"event_msg","payload":{"type":"token_count","rate_limits":null}}"#, "\n",
            "linha quebrada {\n",
        );
        let v = last_rate_limits(log).unwrap();
        assert_eq!(v["timestamp"], "t2");
        assert_eq!(v["rate_limits"]["primary"]["used_percent"], 44.0);
        assert!(last_rate_limits("nada").is_none());
    }
}
