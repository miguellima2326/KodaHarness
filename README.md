# KodaHarness

**Koda** é um app desktop leve (Tauri 2 + React + Rust) para controlar várias sessões de agentes de código ao mesmo tempo: Claude Code, Codex, Antigravity (agy) e OpenCode.

## Funções

- Várias sessões em paralelo, de agentes diferentes, agrupadas por projeto
- Histórico das sessões do Claude Code (`~/.claude/projects`)
- Diffs das edições no estilo do terminal (números de linha, +/−, sintaxe colorida)
- Pedidos de permissão dentro da conversa
- Comandos `/` de cada agente, modelos e modos de permissão
- Plugins, marketplace e servidores MCP do Claude Code
- Terminal embutido com abas
- Painel de alterações do git: diff, comentários por linha enviados ao agente, commit
- Worktree isolado por sessão (branch `koda/<nome>`)

## Rodar

```bash
pnpm install
pnpm tauri dev
```

Para gerar o instalador: `pnpm tauri build`.

Os agentes precisam estar instalados e logados: `claude`, `agy`, `opencode` e, para o Codex, `codex-acp`.
