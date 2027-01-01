//! Leitura do histórico do Claude Code (~/.claude/projects/<projeto>/<sessão>.jsonl).

use rayon::prelude::*;
use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SessionMeta {
    pub id: String,
    pub engine: String,
    pub path: String,
    pub cwd: String,
    pub title: String,
    pub branch: Option<String>,
    pub updated_ms: u64,
    pub size_bytes: u64,
}

fn projects_dir() -> Option<PathBuf> {
    let base = std::env::var_os("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .or_else(|| dirs::home_dir().map(|h| h.join(".claude")))?;
    Some(base.join("projects"))
}

/// Extrai o texto de um `message.content` que pode ser string ou lista de blocos.
fn content_text(content: &Value) -> Option<String> {
    match content {
        Value::String(s) => Some(s.clone()),
        Value::Array(blocks) => blocks.iter().find_map(|b| {
            (b.get("type")?.as_str()? == "text")
                .then(|| b.get("text")?.as_str().map(str::to_owned))
                .flatten()
        }),
        _ => None,
    }
}

fn clean_prompt(s: &str) -> String {
    let s = s.trim();
    // Prompts que começam com tags internas (comandos, avisos) não servem de título.
    let first = s.lines().find(|l| !l.trim().is_empty() && !l.trim_start().starts_with('<'));
    let t = first.unwrap_or(s).trim();
    t.chars().take(90).collect()
}

fn read_meta(path: &Path) -> Option<SessionMeta> {
    let md = fs::metadata(path).ok()?;
    let updated_ms = md.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64;
    let id = path.file_stem()?.to_string_lossy().to_string();
    let reader = BufReader::new(fs::File::open(path).ok()?);

    let (mut cwd, mut branch, mut ai_title, mut custom_title, mut first_prompt) =
        (None::<String>, None::<String>, None::<String>, None::<String>, None::<String>);
    let mut has_messages = false;

    for line in reader.lines().map_while(Result::ok) {
        // Atalho barato: só faz parse das linhas que interessam.
        let interesting = line.contains("\"ai-title\"")
            || line.contains("\"custom-title\"")
            || (line.contains("\"type\":\"user\"") && (cwd.is_none() || first_prompt.is_none()))
            || line.contains("\"type\":\"assistant\"") && !has_messages;
        if !interesting {
            continue;
        }
        let Ok(v) = serde_json::from_str::<Value>(&line) else { continue };
        match v.get("type").and_then(Value::as_str) {
            Some("ai-title") => ai_title = v.get("aiTitle").and_then(Value::as_str).map(str::to_owned),
            Some("custom-title") => {
                custom_title = v.get("customTitle").and_then(Value::as_str).map(str::to_owned)
            }
            Some("assistant") => has_messages = true,
            Some("user") => {
                has_messages = true;
                if cwd.is_none() {
                    cwd = v.get("cwd").and_then(Value::as_str).map(str::to_owned);
                    branch = v.get("gitBranch").and_then(Value::as_str).map(str::to_owned);
                }
                let human = v.pointer("/origin/kind").and_then(Value::as_str) == Some("human")
                    || v.get("promptId").is_some();
                if first_prompt.is_none() && human {
                    if let Some(t) = v.pointer("/message/content").and_then(content_text) {
                        let t = clean_prompt(&t);
                        if !t.is_empty() {
                            first_prompt = Some(t);
                        }
                    }
                }
            }
            _ => {}
        }
    }
    if !has_messages {
        return None;
    }
    Some(SessionMeta {
        id,
        engine: "claude".into(),
        path: path.to_string_lossy().into(),
        cwd: cwd.unwrap_or_default(),
        title: custom_title
            .or(ai_title)
            .or(first_prompt)
            .unwrap_or_else(|| "(sem título)".into()),
        branch: branch.filter(|b| b != "HEAD"),
        updated_ms,
        size_bytes: md.len(),
    })
}

#[tauri::command]
pub fn list_sessions() -> Vec<SessionMeta> {
    let Some(dir) = projects_dir() else { return vec![] };
    let files: Vec<PathBuf> = fs::read_dir(&dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().is_dir())
        .flat_map(|d| fs::read_dir(d.path()).into_iter().flatten().flatten())
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "jsonl"))
        .collect();
    let mut out: Vec<SessionMeta> = files.par_iter().filter_map(|p| read_meta(p)).collect();
    out.sort_by(|a, b| b.updated_ms.cmp(&a.updated_ms));
    out
}

/// Devolve só as linhas de conversa (user/assistant) de uma sessão, na ordem.
#[tauri::command]
pub fn load_session(path: String) -> Result<Vec<Value>, String> {
    let root = projects_dir().ok_or("sem diretório de projetos")?;
    let p = PathBuf::from(&path);
    let canon = p.canonicalize().map_err(|e| e.to_string())?;
    if !canon.starts_with(root.canonicalize().map_err(|e| e.to_string())?) {
        return Err("caminho fora de ~/.claude/projects".into());
    }
    let reader = BufReader::new(fs::File::open(&canon).map_err(|e| e.to_string())?);
    Ok(reader
        .lines()
        .map_while(Result::ok)
        .filter(|l| l.contains("\"type\":\"user\"") || l.contains("\"type\":\"assistant\"") || l.contains("\"type\":\"queued_command\""))
        .filter_map(|l| serde_json::from_str::<Value>(&l).ok())
        .filter(|v| v.get("isSidechain").and_then(Value::as_bool) != Some(true))
        .filter_map(|v| match v.get("type").and_then(Value::as_str) {
            Some("user" | "assistant") => Some(v),
            // Mensagem da pessoa que entrou no meio do trabalho (specs/028).
            _ => v
                .get("attachment")
                .filter(|a| a["type"] == "queued_command" && a["commandMode"] == "prompt" && a["isMeta"] != true)
                .map(|a| serde_json::json!({ "type": "queued", "prompt": a["prompt"], "timestamp": v["timestamp"] })),
        })
        .map(|v| {
            serde_json::json!({
                "type": v.get("type"),
                "prompt": v.get("prompt"),
                "message": v.get("message"),
                "isMeta": v.get("isMeta"),
                "isCompactSummary": v.get("isCompactSummary"),
                // Só o necessário para desenhar diffs (o arquivo original inteiro fica de fora).
                "toolUseResult": v.get("toolUseResult").and_then(|r| r.as_object()).map(|r| serde_json::json!({
                    "type": r.get("type"),
                    "filePath": r.get("filePath"),
                    "structuredPatch": r.get("structuredPatch"),
                })),
                "timestamp": v.get("timestamp"),
            })
        })
        .collect())
}
