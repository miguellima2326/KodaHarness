# Guia de validação

```bash
pnpm test && (cd src-tauri && cargo test) && pnpm tauri dev
```

1. **Situação**: abrir Agentes prontos? (barra lateral). *Esperado neste notebook*: Claude pronto (claude.ai), Codex "falta o adaptador", OpenCode pronto (sem conta: modelos grátis), Antigravity "login no primeiro uso".
2. **Instalar o adaptador do Codex**: clicar Instalar no Codex. *Esperado*: o terminal mostra `npm i -g @openai/codex @zed-industries/codex-acp`; no fim o Codex fica pronto; uma sessão com o Codex responde.
3. **Entrar no OpenCode**: Conectar conta → o `opencode auth login` aparece no terminal; cancelar com Ctrl+C mantém "sem conta".
4. **Primeira vez**: apagar `koda.setupVisto` do armazenamento com nenhum agente pronto (ou numa máquina limpa). *Esperado*: a tela abre sozinha.
5. **Remota**: escolher PC 3060 na tela. *Esperado*: Claude e OpenCode prontos/sem conta, Codex e Antigravity não instalados.
6. **MCP**: Extensões → MCP → escolher Codex → adicionar `teste` (comando `npx -y @modelcontextprotocol/server-everything`) → aparece → remover. Repetir com OpenCode e Antigravity.
7. **Comandos do Antigravity**: sessão do Antigravity, digitar "/". *Esperado*: lista com as skills (ex.: automation, run-workflow).
