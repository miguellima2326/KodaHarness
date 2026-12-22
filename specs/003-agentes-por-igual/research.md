# Pesquisa (Fase 0): todos os agentes no mesmo nível

Levantado neste notebook em 2026-12-22 (Claude Code, Codex 0.179, OpenCode 2.2.1, agy 1.4.10) e na documentação oficial do Antigravity.

## 1. Receitas oficiais (instalar / entrar / verificar)

| Agente | Instalar (Linux/macOS) | Instalar (Windows) | Entrar | Verificar login |
|---|---|---|---|---|
| Claude | `curl -fsSL https://claude.ai/install.sh \| bash` | `irm https://claude.ai/install.ps1 \| iex` | `claude auth login` | `claude auth status` → JSON `loggedIn` |
| Codex | `npm i -g @openai/codex @zed-industries/codex-acp` | idem | `codex login` | `codex login status` (código 0 = logado) |
| OpenCode | `curl -fsSL https://opencode.ai/install \| bash` | `npm i -g opencode-ai` | `opencode auth login` (opcional) | `opencode auth list` ("No authenticated integrations" = sem conta) |
| Antigravity | `curl -fsSL https://antigravity.google/cli/install.sh \| bash` | `irm https://antigravity.google/cli/install.ps1 \| iex` | `agy login` (versões novas) ou `agy` (login no primeiro uso) | `agy login --status` (0 = logado, 1 = não); versões antigas não têm `login` |

- **Codex**: o Koda conversa pelo adaptador ACP `codex-acp` (`@zed-industries/codex-acp` 0.16, binário `codex-acp`). Instalar = os dois pacotes num comando (FR-005). Se o `codex` já existe e falta só o adaptador, a situação é "falta o adaptador" e Instalar instala só ele.
- **OpenCode**: funciona sem conta (modelos grátis do OpenCode Zen), então sem login ele já é *pronto*; Entrar fica como "conectar uma conta (opcional)". A escolha de provedor e a chave de API acontecem dentro do `opencode auth login`.
- **Antigravity antigo** (`agy login` inexistente: erro "unexpected argument"): situação "instalado, login no primeiro uso", e Entrar abre o `agy` interativo.
- **npm** (Codex; OpenCode no Windows): verificar `npm` antes; se faltar, avisar e mostrar https://nodejs.org (FR premissa).
- Fonte do Antigravity: https://antigravity.google/docs/getting-started?tab=cli e https://antigravity.google/docs/cli/install.

## 2. Onde rodar Instalar e Entrar

- **Decisão**: no terminal embutido (PTY já existente), escrevendo o comando no shell (fica visível antes de rodar, FR-003) seguido de uma linha que avisa o fim. Máquina remota: o terminal remoto da spec 002.
- Enquanto o terminal estiver aberto, a situação é verificada de novo a cada 4 s e ao fechar (FR-006); ao ficar *pronto*, o agente é ativado nas Configurações.
- Login com navegador: o CLI abre o navegador local; na máquina remota, os CLIs mostram uma URL e pedem o código (fluxo "sem navegador" que todos oferecem).

## 3. MCP por agente

| Agente | Listar | Adicionar | Remover |
|---|---|---|---|
| Claude | `claude mcp list` (texto, já interpretado hoje) | `claude mcp add [-e K=V] <nome> <cmd> [args…]` / `--transport http <nome> <url>` | `claude mcp remove <nome>` |
| Codex | `codex mcp list --json` | `codex mcp add <nome> [--env K=V] -- <cmd…>` / `--url <url>` | `codex mcp remove <nome>` |
| OpenCode | `opencode mcp list` (texto: `<símbolo> <nome> <estado>`) | `opencode mcp add --global <nome> [--env K=V] -- <cmd…>` / `--url <url>` | **não existe**: o Koda edita `~/.config/opencode/opencode.json[c]` |
| Antigravity | `agy mcp list` (tabela `NAME TYPE STATUS COMMAND/URL`) | `agy mcp add [-e K=V] <nome> <cmd> [args…]` (URL detectada sozinha) | `agy mcp remove <nome>` |

- **OpenCode, remover**: a configuração real deste notebook usa o formato antigo (`"mcp": { "Neon": {…} }`), enquanto o `add` atual grava `"mcp": { "servers": { … } }`. O Koda remove a chave nos dois formatos. Só edita JSON sem comentários; com comentários, explica e mostra o caminho do arquivo (FR-010).
- Observado: `opencode mcp list` lê de `~/.config/opencode` mesmo com `XDG_CONFIG_HOME` trocado. O Koda usa o mesmo caminho.

## 4. Comandos "/" do Antigravity

- O `init` do stream-json do `agy` traz ferramentas e modo, **mas não a lista de comandos**; ele expande comandos/skills no modo print (`--disable-slash-commands` existe).
- **Decisão**: montar a lista a partir dos `SKILL.md` (frontmatter `name`/`description`) em: `.agents/skills` (e `.agent/`, `_agents/`, `_agent/`) subindo da pasta da sessão até a raiz do repositório; `~/.gemini/config/skills`; `~/.gemini/antigravity-cli/builtin/skills`. Lido por um comando de shell (funciona na máquina remota) quando a sessão começa; guardado no cache de comandos do agente (FR-011).

## 5. Testes

- Lógica pura (`src/agents-logic.ts`): receitas por sistema, situação a partir das saídas, leitura das listas de MCP dos quatro formatos, argumentos de `add`, leitura do frontmatter das skills, remoção nos dois formatos do OpenCode.
- Rust: teste da edição de JSON (remover chave; recusar comentários).
- Contra os CLIs reais com configuração temporária (`CODEX_HOME`, cópia do config do OpenCode) para adicionar/remover sem mexer na configuração da pessoa.
