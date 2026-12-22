---
description: "Lista de tarefas: todos os agentes no mesmo nível"
---

# Tarefas: todos os agentes no mesmo nível

**Entrada**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/comandos.md](./contracts/comandos.md)

## Fase 1: Base

- [ ] T001 `src/agents-logic.ts`: `RECEITAS` (data-model Receita.instalar/entrar/entrarOpcional/precisa/docs, por sistema) e `situacao(engine, sondagem)` (SituacaoAgente.estado/detalhe, research §1)
- [ ] T002 [P] Em `src/agents-logic.ts`: parsers de MCP `mcpClaude`, `mcpCodex`, `mcpOpencode`, `mcpAgy` (ServidorMcp.nome/tipo/destino/estado/tom) e `argsAdd(engine, NovoServidorMcp)` (research §3)
- [ ] T003 [P] Em `src/agents-logic.ts`: `lerSkill(texto)` (frontmatter `name`/`description`) e `chavesOpencode(nome)` (os dois formatos)
- [ ] T004 `tests/agents.test.ts` cobrindo T001–T003 com as saídas reais vistas no levantamento
- [ ] T005 `src-tauri/src/files.rs`: `json_remove_keys(path, keys, remote)` com teste (remove; recusa comentários; arquivo ausente); registrar em `lib.rs`
- [ ] T006 `src/agents.ts`: `verificarAgentes(onde)` (local via which_program/run_capture; remoto via máquina da spec 002), `listarMcp/adicionarMcp/removerMcp(engine, onde)`, `skillsAgy(pasta)`

## Fase 2: História 1, agentes prontos (P1) 🎯

- [ ] T007 [H1] `src/components/Terminal.tsx`: `runInTerminal(id, cwd, comando)` abre o terminal (local/remoto) e escreve o comando
- [ ] T008 [H1] `src/components/AgentsSetup.tsx`: seletor de máquina, cartões dos quatro agentes com SituacaoAgente, botões Instalar/Entrar/Verificar de novo, aviso de npm ausente, terminal embutido, nova verificação a cada 4 s com o terminal aberto e ativação do agente quando ficar pronto (FR-001..007)
- [ ] T009 [H1] `src/App.tsx`: vista "setup"; abre sozinha na primeira vez sem agente pronto (`koda.setupVisto`); atalhos em `Sidebar.tsx` e `Settings.tsx`; `installHint` dos adaptadores apontando para a tela

## Fase 3: História 2, MCP de todos (P2)

- [ ] T010 [H2] `src/components/Extensions.tsx`: aba MCP com seletor de agente; lista via `listarMcp`; formulário (nome, tipo comando/web, comando, variáveis); remover com confirmação; ações ausentes ocultas com explicação (FR-008..010)

## Fase 4: História 3, comandos "/" do Antigravity (P3)

- [ ] T011 [H3] `src/engines/agy.ts`: `onStarted` carrega `skillsAgy(pasta)` → `cacheCommands("agy")` e `ctx.patch` com `commands`

## Fase 5: Acabamento

- [ ] T012 [P] README (seção de primeiros passos e MCP) e mapa do `CLAUDE.md`
- [ ] T013 `pnpm test`, `tsc`, `cargo test`, `cargo check` (Linux e Windows)
- [ ] T014 Validação real: verificação dos quatro agentes aqui e no PC 3060; MCP add/remover com configuração temporária; instalar o adaptador do Codex (com o OK do dono) e uma sessão com o Codex

## Dependências

Fase 1 → H1 → H2 → H3 (H2 e H3 só dependem da Fase 1). T002 ∥ T003; T012 ∥ T013.
