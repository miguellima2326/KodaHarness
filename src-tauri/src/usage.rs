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

/// Log da sessão `id` (o nome do arquivo termina com o id), até 4 níveis abaixo de `dir`.
fn session_jsonl(dir: &Path, id: &str, depth: u8) -> Option<PathBuf> {
    let rd = std::fs::read_dir(dir).ok()?;
    for e in rd.flatten() {
        let p = e.path();
        if p.is_dir() {
            if depth > 0 {
                if let Some(f) = session_jsonl(&p, id, depth - 1) {
                    return Some(f);
                }
            }
        } else if p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.ends_with(&format!("{id}.jsonl"))) {
            return Some(p);
        }
    }
    None
}

/// `info` (tokens da sessão e janela de contexto) do último `token_count` (specs/008).
pub fn last_token_info(text: &str) -> Option<Value> {
    for line in text.lines().rev() {
        if !line.contains("\"token_count\"") {
            continue;
        }
        let Ok(v) = serde_json::from_str::<Value>(line) else { continue };
        let info = &v["payload"]["info"];
        if info.is_object() {
            return Some(info.clone());
        }
    }
    None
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

/// `{ rate_limits, timestamp, info }` do log mais recente do Codex (ou do log da sessão
/// `session`, quando informado), ou `null`.
#[tauri::command]
pub async fn codex_rate_limits(session: Option<String>) -> Result<Option<Value>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(home) = codex_home() else { return Ok(None) };
        let dir = home.join("sessions");
        let path = match session.filter(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')) {
            Some(id) => match session_jsonl(&dir, &id, 4) {
                Some(p) => p,
                None => return Ok(None),
            },
            None => {
                let mut best = None;
                newest_jsonl(&dir, 4, &mut best);
                let Some((_, p)) = best else { return Ok(None) };
                p
            }
        };
        let mut f = std::fs::File::open(&path).map_err(|e| e.to_string())?;
        let len = f.metadata().map(|m| m.len()).unwrap_or(0);
        let start = len.saturating_sub(2 * 1024 * 1024);
        f.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
        let mut buf = Vec::new();
        f.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        let text = String::from_utf8_lossy(&buf);
        let info = last_token_info(&text);
        Ok(match last_rate_limits(&text) {
            Some(mut v) => {
                v["info"] = info.unwrap_or(Value::Null);
                Some(v)
            }
            None => info.map(|i| serde_json::json!({ "rate_limits": null, "info": i })),
        })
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

    #[test]
    fn tokens_e_arquivo_da_sessao() {
        let log = concat!(
            r#"{"payload":{"type":"token_count","info":{"total_token_usage":{"total_tokens":10}}}}"#, "\n",
            r#"{"payload":{"type":"token_count","info":{"total_token_usage":{"total_tokens":25}},"rate_limits":null}}"#, "\n",
            r#"{"payload":{"type":"token_count","info":null}}"#, "\n",
        );
        assert_eq!(last_token_info(log).unwrap()["total_token_usage"]["total_tokens"], 25);
        let base = std::env::temp_dir().join(format!("koda-codex-{}", std::process::id()));
        std::fs::create_dir_all(base.join("2026/12/22")).unwrap();
        std::fs::write(base.join("2026/12/22/rollout-2026-12-22T10-00-00-abc-123.jsonl"), log).unwrap();
        assert!(session_jsonl(&base, "abc-123", 4).is_some());
        assert!(session_jsonl(&base, "zzz", 4).is_none());
        std::fs::remove_dir_all(&base).unwrap();
    }
}
