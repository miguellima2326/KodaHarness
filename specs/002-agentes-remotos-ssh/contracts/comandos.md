# Contrato: comandos

## Comandos Tauri (interface → Rust)

| Comando | Mudança | Entrada | Saída |
|---|---|---|---|
| `start_process` | `opts.remote?: { target, path? }` | pasta já sem `ssh://` | igual; a linha `KODA_PID` não chega à interface |
| `run_capture` | `remote?: { target, path? }` | idem | igual |
| `pty_open` | `remote?: { target, path? }` | idem | igual |
| `remote_probe` | novo | `target` | `{ ok, code, stdout, stderr }` cru; a interface interpreta (`remote-logic.ts`) |
| `remote_host_keys` | novo | `target` | `{ host, lines: string[], fingerprints: string[] }` |
| `trust_host_keys` | novo | `lines: string[]` | acrescenta ao `~/.ssh/known_hosts`; só aceita linhas `host tipo chave-base64` com tipos conhecidos |

## Saída do `remote_probe` (linhas marcadas)

```
KODA_OS <sistema> <versão>
KODA_HOME <pasta pessoal>
KODA_PATH <PATH>
KODA_BIN <programa> <caminho ou vazio>
```

## Mensagens do ssh traduzidas

| Trecho do ssh | Tipo |
|---|---|
| `Host key verification failed` / `No ... host key is known` | chave-desconhecida |
| `REMOTE HOST IDENTIFICATION HAS CHANGED` | chave-mudou |
| `Permission denied` | sem-chave |
| `Could not resolve hostname` | nome-desconhecido |
| `Connection timed out` / `No route to host` / `Connection refused` / `Operation timed out` | nao-respondeu |
| `KODA_OS` diferente de Linux | nao-suportado |
