# Contrato: comandos externos e Tauri

Comandos externos: tabelas de research §1 (instalar/entrar/verificar) e §3 (MCP). Todos rodam pelo `run_capture` (local ou `remote`) e o PTY (instalar/entrar).

## Tauri novo
| Comando | Entrada | Efeito |
|---|---|---|
| `json_remove_keys` | `path`, `keys: string[][]`, `remote?` | lê o JSON (local ou por ssh), remove cada caminho de chaves que existir, grava formatado; erro se o arquivo tiver comentários ou não for JSON. Devolve quantas chaves removeu. |

## Saídas interpretadas
- `claude auth status`: JSON `{ loggedIn, authMethod }`.
- `codex mcp list --json`: lista `{ name, enabled, transport: { type, url? , command?, args? }, auth_status }`.
- `opencode mcp list`: linhas `<símbolo> <nome>  <estado>`; "No MCP servers configured".
- `agy mcp list`: cabeçalho `NAME TYPE STATUS COMMAND/URL` e linhas em colunas.
- `SKILL.md`: frontmatter YAML simples entre `---` com `name:` e `description:`.
