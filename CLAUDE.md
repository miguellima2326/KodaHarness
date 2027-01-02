# Koda (KodaHarness)

App desktop (Tauri 2 + React + Rust) para várias sessões de agentes de código. Princípios e regras em `.specify/memory/constitution.md`: leia antes de qualquer mudança.

## Regras de trabalho

- **Método SDD com Spec Kit**: `/speckit-specify` → `/speckit-clarify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`. Specs ficam em `specs/`.
- **Sempre numa branch nova saindo de `devel`**; nunca commitar direto em `main` ou `devel`.
- Ao terminar: `git push -u origin <branch>` e entregar o link do PR para `devel`:
  `https://github.com/miguellima2326/KodaHarness/compare/devel...<branch>?expand=1`
  O dono abre, aprova e faz o merge. Nunca fazer merge sozinho.
- **Commits e PRs só com a identidade git do dono**, sem `Co-Authored-By`, sem "Generated with Claude Code" ou qualquer atribuição a IA.
- Antes do PR: `pnpm exec tsc --noEmit`, `pnpm test` e `cargo check` (em `src-tauri/`) passando.

## Mapa rápido

- `src-tauri/src/`: `engine.rs` (processos dos agentes, locais ou por ssh), `pty.rs` (terminal), `history.rs` (histórico do Claude), `store.rs` (sessões do app)
- `src/engines/`: adaptadores `claude.ts`, `agy.ts`, `acp.ts` (OpenCode/Codex)
- `src/components/`: interface; `src/git.ts`: status/diff/commit/worktree
- `src/github.ts`: PR/esteira via `gh`; `src/github-logic.ts`: regras puras, testadas com `pnpm test` (`tests/`)
- Máquinas remotas: `src-tauri/src/remote.rs` (ssh, aspas, sondagem, chaves, encerrar grupo remoto); `src/remote.ts` + `src/remote-logic.ts`. Pasta remota = `ssh://<id-da-máquina>/<caminho>`; `remoteDe()` converte antes de chamar o Rust. Teste contra máquina real: `KODA_TEST_SSH=usuario@host cargo test -- --ignored maquina_real`
- Agentes (instalar/entrar, MCP de todos, skills do agy): `src/agents.ts` + `src/agents-logic.ts` (puro, testado); tela `components/AgentsSetup.tsx`; aba MCP em `components/Extensions.tsx`; `src-tauri/src/files.rs` tira chaves de JSON (o OpenCode não tem `mcp remove`)
- Avisos: `src/notify-logic.ts` (textos, rajadas, filtro; puro, testado) + `src/notify.ts` (envio, clique, som, número); `src-tauri/src/attention.rs` (número no ícone via D-Bus no Linux, foco)
- Barra lateral: `src/sidebar-logic.ts` (recentes, fixados, escondidos; puro); limites: `src/usage-logic.ts` + `components/UsagePanel.tsx`, Codex lido por `src-tauri/src/usage.rs`
- Preparar worktree (copiar `.env*`, instalar, Rodar com porta, limpar): `src/worktree-logic.ts` (puro, testado) + `src/worktree.ts`; tela `components/PrepDialog.tsx`; cópia/leitura/escrita em `src-tauri/src/files.rs` (`copy_matching`, `read_text`, `write_text`); o terminal roda comandos em segundo plano com `rodarNoTerminal`/`observar`
- Comparar agentes: `src/comparar-logic.ts` (puro, testado) + `src/comparar.ts` (comparações em localStorage `koda.comparacoes`; "foto" do worktree = tree do git num índice temporário; trazer = commit solto + `cherry-pick --no-commit`, desfeito com `reset --merge`); telas `components/NewCompare.tsx` e `components/CompareView.tsx`. Sessões dos participantes são achadas pela pasta (cwd)
- Tokens e custo: `src/gasto-logic.ts` (puro, testado; Claude: `usage` é do turno, `total_cost_usd` acumula por processo) + `src/gasto.ts` (localStorage `koda.gastos` por id do agente e `koda.registro` por dia); `components/GastoChip.tsx` (cabeçalho) e `components/UsoView.tsx`; tokens do Codex lidos do histórico da sessão em `src-tauri/src/usage.rs`
- Sessão a partir de issue: `src/issue-logic.ts` (puro, testado: mensagem, nomes, `Closes #N`) + issues em `src/github.ts`; tela `components/IssuePicker.tsx`; a sessão guarda `issue` (Claude: localStorage `koda.issues` pelo id do agente) e `rascunho` (texto inicial da caixa)
- Aprovar pelo aviso: `src/aprovar-logic.ts` (puro, testado: o que é arriscado, fila de pendentes, botões); aviso com botões em `src-tauri/src/aviso_botoes.rs` (Linux: D-Bus org.freedesktop.Notifications; Windows: toast com botões; clique volta como evento `aviso-acao`); fila em `components/FilaPedidos.tsx`. Aviso real: `cargo test -- --ignored aviso_real` (o Plasma tira os botões se quem mandou sair do barramento)
- SDD dentro do Koda: `src/sdd-logic.ts` (puro, testado: etapas, tarefas, mensagem de cada passo, `feature.json`) + `src/sdd.ts` (lê `specs/` com `git ls-files`, local ou remoto; aponta `.specify/feature.json` para a feature antes de cada passo); tela `components/SpecsView.tsx`. Mensagem longa aparece resumida na conversa (`resumo` no item do usuário)
- Perguntas com opções (AskUserQuestion): `src/pergunta-logic.ts` (puro, testado) + `QuestionCard` em `components/Message.tsx`; a resposta vai como permissão concedida com `answers` { pergunta → "A, B" } no `updatedInput` (verificado ao vivo)
- Caixa de mensagem (specs/013): digitar sem clicar em `foco.ts`; `src/envio-logic.ts` (puro, testado) + `rascunhos.ts`, `anexar.ts`; fila em `Session.fila`, entregue no fim do turno (`proximaDaFila`). `/clear` chega como `conversation_reset`
- Nome/cor de sessão: `sessoes-logic.ts`, aplicados só na cópia que vai para a tela (`commit`)
- Conversa: `acoes-logic.ts` agrupa ações seguidas. Seletores: `components/Select.tsx` abre no `<body>` (`lista-logic.ts`). Modelos do agy/OpenCode: `modelos.ts`
- O agy sem terminal nega sozinho e responde `SUCCESS` com `denied_actions`: vira aviso (`avisoNegadoAgy`)
- Barra por lugar (specs/024): `separarPorLugar` em `sidebar-logic.ts` (este computador e cada máquina por SSH); terminal sem sessão em `components/TerminalMaquina.tsx`, com a lista no `App`
- Ordem das ativas (specs/025): `ordem-logic.ts` (puro, testado), `koda.ativas.ordem`; arraste por eventos de ponteiro na `Sidebar`
- Projetos (specs/014): `projeto-logic.ts` (worktree → pasta principal, recentes), `commit-logic.ts`, `components/NewProject.tsx`
- Abrir programas de fora: sempre `ambiente::comando` (ou `limpar_pty` no terminal), nunca `Command::new` direto; tira as variáveis do AppImage (`src-tauri/src/ambiente.rs`)
- Publicar versões (specs/021): `.github/workflows/publicar.yml` + `scripts/publicar.mjs` + `scripts/publicar-logic.mjs` (puro, testado). Merge na `devel` → canal Devel (`X.Y.1001+`); tag `v*` → rascunho do Estável. Estável sempre sobe o MENOR, e a `devel` precisa receber esse número
- Lançar Estável: `docs/releases/vX.Y.0.md` + número em `package.json`, `src-tauri/tauri.conf.json`, `Cargo.toml` e `Cargo.lock`; PR `devel` → `main`; tag `vX.Y.0`; o dono confere o rascunho e publica
- Instalar no Linux: `scripts/instalar-linux.sh` baixa o AppImage do canal (`--canal devel`) para `~/.local/bin/koda`; `--compilar` usa o código
- Atualizar o app (specs/021): `src/atualizacao-logic.ts` (puro, testado: estados, ocupado, novidades) + `src/atualizacao.ts`; aviso em `components/Atualizacao.tsx`; `src-tauri/src/atualizacao.rs` procura, baixa, confere a assinatura e troca o app. Teste local: `--features teste-atualizacao` lê o JSON de `KODA_ATUALIZACAO_JSON` (nunca na esteira)
- Som no AppImage: `scripts/som-appimage.sh` escolhe os plugins do GStreamer que entram no pacote; a esteira precisa de `GSTREAMER_PLUGINS_DIR` antes do build
- Base do pacote Linux: Ubuntu 24.04. O WebKitGTK dela vai dentro do AppImage; o do 22.04 (2.50.4) fecha o Koda ao abrir um vídeo do YouTube no navegador integrado
- Links e `.md` abertos fora do app: `src/abrir.ts` → `abrir_fora` (`ambiente.rs`). O clique é ouvido na janela: um `stopPropagation` no caminho mata o link. `src/abrir-logic.ts` (puro, testado) decide o destino; arquivo que não é `.md` só tem o caminho copiado; `ambiente::so_o_koda` impede a janela de sair do Koda
- Janelas flutuantes: rótulos `bolha` e `painel` (main.tsx escolhe pelo rótulo), estado em `painel-logic.ts`, Rust em `src-tauri/src/anexos.rs`
- Cores (specs/023): `src/tema-logic.ts` (puro, testado: contraste, cores prontas, variáveis) + `src/tema.ts` (aplica, prévia, avisa painel e bolha). No CSS, `--accent` é só fundo de botão; texto, ícone e borda usam `--accent-txt`; "deu certo" usa `--sucesso`. Cor nova: variável nos dois blocos do topo do `App.css` (escuro e `[data-tema="claro"]`); cor escrita fora deles quebra o teste. Tons do fundo: blocos `[data-tom="…"]` logo abaixo + `TONS`; o teste confere 4,5:1 nos seis. O celular recebe as cores por `celular_cores` e serve em `/tema.css` (só nomes de `CORES` e `#rrggbb`)
- Navegador integrado (specs/031 e 032): página nativa por cima do painel. `src-tauri/src/navegador.rs` (abas, lugar, logins), `navegador.js` (ler e agir na página), `navegador_agentes.rs` (MCP e permissão por site); `src/navegador.ts` + `navegador-logic.ts` (puro, testado); tela `components/Navegador.tsx`. A janela principal tem mais de uma webview: comando recebe `Webview`, nunca `WebviewWindow`
- Rodar: `pnpm tauri dev`
