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

- `src-tauri/src/`: `engine.rs` (processos dos agentes), `pty.rs` (terminal), `history.rs` (histórico do Claude), `store.rs` (sessões do app)
- `src/engines/`: adaptadores `claude.ts`, `agy.ts`, `acp.ts` (OpenCode/Codex)
- `src/components/`: interface; `src/git.ts`: status/diff/commit/worktree
- `src/github.ts`: PR/esteira via `gh`; `src/github-logic.ts`: regras puras, testadas com `pnpm test` (`tests/`)
- Rodar: `pnpm tauri dev`
