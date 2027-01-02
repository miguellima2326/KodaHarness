# Plano

- `src-tauri/src/navegador_agentes.rs`: servidor MCP (HTTP) com `tiny_http`, 10 ferramentas curtas, permissão por site e controle. Não depende do Tauri.
- Claude: `--mcp-config` com `${KODA_NAVEGADOR}` e `--allowedTools mcp__koda`. OpenCode e Codex: `mcpServers` no ACP, se o agente disser que aceita `http`.
- A resposta das ferramentas vai em partes, com sinal a cada 5 s: a pessoa pode demorar para responder sem o agente desistir.
- O pedido de site usa o mesmo cartão das permissões (aviso, fila, telinha e celular vêm juntos). O id começa com `koda-nav:` e a resposta não vai para o protocolo do agente.

## Conferido com agentes de verdade

- Claude Code 2.1.358 (Haiku) e OpenCode 2.6.7: abriram, leram e esperaram 75 s pela permissão.
