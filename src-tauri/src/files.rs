//! Edição pontual de arquivos de configuração de agentes (specs/003, research §3):
//! o OpenCode não tem `mcp remove`, então o Koda tira a chave do JSON dele.
//! Funciona no computador local ou na máquina remota (spec 002).

use crate::remote::{output_timeout, remote_script, ssh_command, RemoteOpts};
use serde_json::Value;
use std::collections::HashMap;

/// Remove de `doc` cada caminho de chaves que existir; devolve quantas removeu.
pub fn remove_keys(doc: &mut Value, keys: &[Vec<String>]) -> usize {
    let esc = |k: &str| k.replace('~', "~0").replace('/', "~1");
    let mut n = 0;
    for path in keys {
        let Some((last, parents)) = path.split_last() else { continue };
        let ptr: String = parents.iter().map(|k| format!("/{}", esc(k))).collect();
        if let Some(obj) = doc.pointer_mut(&ptr).and_then(Value::as_object_mut) {
            if obj.shift_remove(last).is_some() {
                n += 1;
            }
        }
    }
    n
}

fn read(path: &str, remote: &Option<RemoteOpts>) -> Result<String, String> {
    match remote {
        None => std::fs::read_to_string(path).map_err(|e| format!("não consegui ler {path}: {e}")),
        Some(r) => {
            let s = remote_script(None, "cat", &["--".into(), path.into()], &HashMap::new(), r.path.as_deref(), false);
            let (code, out, err) = output_timeout(ssh_command(&r.target, &s)?, None, 20)?;
            if code == Some(0) { Ok(out) } else { Err(format!("não consegui ler {path}: {}", err.trim())) }
        }
    }
}

fn write(path: &str, text: &str, remote: &Option<RemoteOpts>) -> Result<(), String> {
    match remote {
        None => {
            let tmp = format!("{path}.koda-tmp");
            std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
            std::fs::rename(&tmp, path).map_err(|e| e.to_string())
        }
        Some(r) => {
            let args = ["-c".into(), "cat > \"$1.koda-tmp\" && mv \"$1.koda-tmp\" \"$1\"".into(), "sh".into(), path.to_string()];
            let s = remote_script(None, "sh", &args, &HashMap::new(), r.path.as_deref(), false);
            let (code, _, err) = output_timeout(ssh_command(&r.target, &s)?, Some(text.to_string()), 20)?;
            if code == Some(0) { Ok(()) } else { Err(format!("não consegui gravar {path}: {}", err.trim())) }
        }
    }
}

/// Lê o JSON, remove os caminhos de chaves e grava de volta (mesma ordem das outras chaves).
/// Recusa arquivo com comentários ou que não seja JSON, para não estragar a configuração.
#[tauri::command]
pub async fn json_remove_keys(path: String, keys: Vec<Vec<String>>, remote: Option<RemoteOpts>) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let text = read(&path, &remote)?;
        let mut doc: Value = serde_json::from_str(&text)
            .map_err(|_| format!("{path} não é JSON puro (tem comentários?). Edite à mão e remova o servidor da seção \"mcp\"."))?;
        let n = remove_keys(&mut doc, &keys);
        if n > 0 {
            let mut out = serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())?;
            out.push('\n');
            write(&path, &out, &remote)?;
        }
        Ok(n)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Padrão de arquivo seguro: relativo, sem `..`, curingas só `*` e `?` (specs/006).
pub fn valid_pattern(p: &str) -> bool {
    let p = p.trim();
    !p.is_empty()
        && !p.starts_with('/')
        && !p.starts_with('\\')
        && !(p.len() > 1 && p.as_bytes()[1] == b':')
        && p.split(['/', '\\']).all(|s| !s.is_empty() && s != "..")
        && p.chars().all(|c| c.is_alphanumeric() || "_.*?@+-/".contains(c))
}

/// `*` e `?` num nome de arquivo.
pub fn wildcard(pat: &str, name: &str) -> bool {
    fn go(p: &[char], n: &[char]) -> bool {
        match (p.first(), n.first()) {
            (None, None) => true,
            (Some('*'), _) => go(&p[1..], n) || (!n.is_empty() && go(p, &n[1..])),
            (Some('?'), Some(_)) => go(&p[1..], &n[1..]),
            (Some(a), Some(b)) if a == b => go(&p[1..], &n[1..]),
            _ => false,
        }
    }
    go(&pat.chars().collect::<Vec<_>>(), &name.chars().collect::<Vec<_>>())
}

fn copy_local(root: &str, patterns: &[String], dest: Option<&str>) -> Result<Vec<String>, String> {
    let root = std::path::Path::new(root);
    let mut out = Vec::new();
    for pat in patterns.iter().filter(|p| valid_pattern(p)) {
        let pat = pat.replace('\\', "/");
        let (dir, name) = pat.rsplit_once('/').unwrap_or(("", &pat));
        let Ok(rd) = std::fs::read_dir(root.join(dir)) else { continue };
        let mut found: Vec<String> = rd
            .flatten()
            .filter(|e| e.file_type().map(|t| t.is_file()).unwrap_or(false))
            .filter_map(|e| e.file_name().to_str().map(String::from))
            .filter(|n| wildcard(name, n))
            .collect();
        found.sort();
        for n in found {
            let rel = if dir.is_empty() { n.clone() } else { format!("{dir}/{n}") };
            if let Some(d) = dest {
                let target = std::path::Path::new(d).join(&rel);
                if !target.exists() {
                    if let Some(parent) = target.parent() {
                        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                    }
                    std::fs::copy(root.join(&rel), &target).map_err(|e| format!("{rel}: {e}"))?;
                }
            }
            if !out.contains(&rel) {
                out.push(rel);
            }
        }
    }
    Ok(out)
}

const COPY_SH: &str = r#"cd -- "$1" || exit 1; d="$2"; shift 2
for p in "$@"; do for f in $p; do [ -f "$f" ] || continue; echo "$f"
if [ -n "$d" ] && [ ! -e "$d/$f" ]; then mkdir -p "$d/$(dirname "$f")" && cp -p -- "$f" "$d/$f" || exit 2; fi
done; done"#;

/// Arquivos de `root` que casam com os padrões; com `dest`, copia os que ainda não existem lá.
/// Devolve os caminhos relativos encontrados (specs/006, FR-001).
#[tauri::command]
pub async fn copy_matching(root: String, patterns: Vec<String>, dest: Option<String>, remote: Option<RemoteOpts>) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let patterns: Vec<String> = patterns.into_iter().filter(|p| valid_pattern(p)).collect();
        match &remote {
            None => copy_local(&root, &patterns, dest.as_deref()),
            Some(r) => {
                let mut args = vec!["-c".to_string(), COPY_SH.to_string(), "sh".into(), root.clone(), dest.clone().unwrap_or_default()];
                args.extend(patterns);
                let s = remote_script(None, "sh", &args, &HashMap::new(), r.path.as_deref(), false);
                let (code, out, err) = output_timeout(ssh_command(&r.target, &s)?, None, 30)?;
                if code != Some(0) {
                    return Err(format!("não consegui copiar: {}", err.trim()));
                }
                Ok(out.lines().map(String::from).filter(|l| !l.is_empty()).collect())
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Lê um arquivo de texto; `None` se não existir.
#[tauri::command]
pub async fn read_text(path: String, remote: Option<RemoteOpts>) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || match &remote {
        None => match std::fs::read_to_string(&path) {
            Ok(t) => Ok(Some(t)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(format!("não consegui ler {path}: {e}")),
        },
        Some(r) => {
            let args = ["-c".into(), "[ -f \"$1\" ] || exit 3; cat -- \"$1\"".into(), "sh".into(), path.clone()];
            let s = remote_script(None, "sh", &args, &HashMap::new(), r.path.as_deref(), false);
            let (code, out, err) = output_timeout(ssh_command(&r.target, &s)?, None, 20)?;
            match code {
                Some(0) => Ok(Some(out)),
                Some(3) => Ok(None),
                _ => Err(format!("não consegui ler {path}: {}", err.trim())),
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Grava um arquivo de texto, criando a pasta se preciso.
#[tauri::command]
pub async fn write_text(path: String, text: String, remote: Option<RemoteOpts>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        if remote.is_none() {
            if let Some(parent) = std::path::Path::new(&path).parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
        } else if let Some(r) = &remote {
            let args = ["-c".into(), "mkdir -p \"$(dirname \"$1\")\"".into(), "sh".into(), path.clone()];
            let s = remote_script(None, "sh", &args, &HashMap::new(), r.path.as_deref(), false);
            output_timeout(ssh_command(&r.target, &s)?, None, 20)?;
        }
        write(&path, &text, &remote)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn k(p: &[&str]) -> Vec<String> {
        p.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn remove_nos_dois_formatos_mantendo_ordem() {
        let mut v: Value = serde_json::from_str(r#"{"z":1,"mcp":{"Neon":{"url":"u"},"servers":{"fs":{},"web":{}}},"a":2}"#).unwrap();
        assert_eq!(remove_keys(&mut v, &[k(&["mcp", "Neon"]), k(&["mcp", "servers", "Neon"])]), 1);
        assert_eq!(remove_keys(&mut v, &[k(&["mcp", "fs"]), k(&["mcp", "servers", "fs"])]), 1);
        assert_eq!(serde_json::to_string(&v).unwrap(), r#"{"z":1,"mcp":{"servers":{"web":{}}},"a":2}"#);
        assert_eq!(remove_keys(&mut v, &[k(&["nada", "aqui"])]), 0);
        let mut s = json!("texto");
        assert_eq!(remove_keys(&mut s, &[k(&["mcp"])]), 0);
    }

    #[test]
    fn arquivo_local() {
        let dir = std::env::temp_dir().join(format!("koda-files-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("opencode.json");
        std::fs::write(&p, "{\n  \"mcp\": { \"a\": {}, \"b\": {} }\n}\n").unwrap();
        let ps = p.to_string_lossy().to_string();
        let n = tauri::async_runtime::block_on(json_remove_keys(ps.clone(), vec![k(&["mcp", "a"])], None)).unwrap();
        assert_eq!(n, 1);
        let v: Value = serde_json::from_str(&std::fs::read_to_string(&p).unwrap()).unwrap();
        assert_eq!(v, json!({"mcp": {"b": {}}}));
        std::fs::write(&p, "{\n  // comentário\n  \"mcp\": {}\n}").unwrap();
        let e = tauri::async_runtime::block_on(json_remove_keys(ps.clone(), vec![k(&["mcp", "b"])], None)).unwrap_err();
        assert!(e.contains("comentários"), "{e}");
        assert!(std::fs::read_to_string(&p).unwrap().contains("comentário"), "não pode mexer no arquivo com comentário");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn padroes_e_copia() {
        assert!(valid_pattern(".env*") && valid_pattern("apps/web/.env.local"));
        for bad in ["../x", "/etc", "C:\\x", "a//b", "a b", "$(x)", ""] {
            assert!(!valid_pattern(bad), "{bad}");
        }
        assert!(wildcard(".env*", ".env") && wildcard(".env*", ".env.local") && !wildcard(".env*", "env"));
        assert!(wildcard("*.json", "a.json") && wildcard("?.txt", "a.txt") && !wildcard("?.txt", "ab.txt"));

        let base = std::env::temp_dir().join(format!("koda-copy-{}", std::process::id()));
        let (src, dst) = (base.join("repo"), base.join("wt"));
        std::fs::create_dir_all(src.join("apps/web")).unwrap();
        std::fs::create_dir_all(&dst).unwrap();
        std::fs::write(src.join(".env"), "A=1").unwrap();
        std::fs::write(src.join(".env.local"), "B=2").unwrap();
        std::fs::write(src.join("apps/web/.env"), "C=3").unwrap();
        std::fs::write(dst.join(".env.local"), "já existe").unwrap();
        let pats = vec![".env*".to_string(), "apps/web/.env".into(), "../fora".into(), "nada*".into()];
        let r = tauri::async_runtime::block_on(copy_matching(src.to_string_lossy().into(), pats, Some(dst.to_string_lossy().into()), None)).unwrap();
        assert_eq!(r, vec![".env", ".env.local", "apps/web/.env"]);
        assert_eq!(std::fs::read_to_string(dst.join(".env")).unwrap(), "A=1");
        assert_eq!(std::fs::read_to_string(dst.join(".env.local")).unwrap(), "já existe", "não sobrescreve");
        assert_eq!(std::fs::read_to_string(dst.join("apps/web/.env")).unwrap(), "C=3");
        let t = dst.join(".koda/worktree.json").to_string_lossy().to_string();
        assert_eq!(tauri::async_runtime::block_on(read_text(t.clone(), None)).unwrap(), None);
        tauri::async_runtime::block_on(write_text(t.clone(), "{}".into(), None)).unwrap();
        assert_eq!(tauri::async_runtime::block_on(read_text(t, None)).unwrap().as_deref(), Some("{}"));
        std::fs::remove_dir_all(&base).unwrap();
    }
}
