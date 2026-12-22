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
}
