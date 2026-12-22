---
description: "Lista de tarefas: todos os agentes no mesmo nível"
---

# Tarefas: todos os agentes no mesmo nível

**Entrada**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/comandos.md](./contracts/comandos.md)

## Fase 1: Base

- [x] T001 `src/agents-logic.ts`: `RECEITAS` (data-model Receita.instalar/entrar/entrarOpcional/precisa/docs, por sistema) e `situacao(engine, sondagem)` (SituacaoAgente.estado/detalhe, research §1)
- [x] T002 [P] Em `src/agents-logic.ts`: parsers de MCP `mcpClaude`, `mcpCodex`, `mcpOpencode`, `mcpAgy` (ServidorMcp.nome/tipo/destino/estado/tom) e `argsAdd(engine, NovoServidorMcp)` (research §3)
- [x] T003 [P] Em `src/agents-logic.ts`: `lerSkill(texto)` (frontmatter `name`/`description`) e `chavesOpencode(nome)` (os dois formatos)
- [x] T004 `tests/agents.test.ts` cobrindo T001–T003 com as saídas reais vistas no levantamento
- [x] T005 `src-tauri/src/files.rs`: `json_remove_keys(path, keys, remote)` com teste (remove; recusa comentários; arquivo ausente); registrar em `lib.rs`
- [x] T006 `src/agents.ts`: `verificarAgentes(onde)` (local via which_program/run_capture; remoto via máquina da spec 002), `listarMcp/adicionarMcp/removerMcp(engine, onde)`, `skillsAgy(pasta)`

## Fase 2: História 1, agentes prontos (P1) 🎯

- [x] T007 [H1] `src/components/Terminal.tsx`: `runInTerminal(id, cwd, comando)` abre o terminal (local/remoto) e escreve o comando
- [x] T008 [H1] `src/components/AgentsSetup.tsx`: seletor de máquina, cartões dos quatro agentes com SituacaoAgente, botões Instalar/Entrar/Verificar de novo, aviso de npm ausente, terminal embutido, nova verificação a cada 4 s com o terminal aberto e ativação do agente quando ficar pronto (FR-001..007)
- [x] T009 [H1] `src/App.tsx`: vista "setup"; abre sozinha na primeira vez sem agente pronto (`koda.setupVisto`); atalhos em `Sidebar.tsx` e `Settings.tsx`; `installHint` dos adaptadores apontando para a tela

## Fase 3: História 2, MCP de todos (P2)

- [x] T010 [H2] `src/components/Extensions.tsx`: aba MCP com seletor de agente; lista via `listarMcp`; formulário (nome, tipo comando/web, comando, variáveis); remover com confirmação; ações ausentes ocultas com explicação (FR-008..010)

## Fase 4: História 3, comandos "/" do Antigravity (P3)

- [x] T011 [H3] `src/engines/agy.ts`: `onStarted` carrega `skillsAgy(pasta)` → `cacheCommands("agy")` e `ctx.patch` com `commands`

## Fase 5: Acabamento

- [x] T012 [P] README (seção de primeiros passos e MCP) e mapa do `CLAUDE.md`
- [x] T013 `pnpm test`, `tsc`, `cargo test`, `cargo check` (Linux e Windows)
- [x] T014 Validação real: verificação dos quatro agentes aqui e no PC 3060; MCP add/remover com configuração temporária (Codex, Antigravity, OpenCode); modelos do Claude com versões
- [ ] T014b Instalar o adaptador do Codex pela tela (precisa do OK do dono: instala pacote global) e uma sessão com o Codex

## Extras pedidos durante a implementação

- [x] T015 Modelos do Claude com versões: `initialize` no `onStarted` → `modelosClaude` → `dynModels` + cache (FR-013)
- [x] T016 Botão **Entrar** nos MCP que pedem login e `codex mcp add --url` no terminal (o Codex já pede o login no add) (FR-014)

## Dependências

Fase 1 → H1 → H2 → H3 (H2 e H3 só dependem da Fase 1). T002 ∥ T003; T012 ∥ T013.
