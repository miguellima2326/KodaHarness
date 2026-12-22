# Plano de implementação: GitHub dentro do Koda

**Branch**: `001-github-no-koda` | **Data**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

## Resumo

Adicionar ao painel de alterações: (1) **Abrir PR** com um formulário (título, descrição, destino) que cria a branch quando preciso, faz o commit com a identidade da pessoa, envia e abre/reaproveita o PR; (2) uma **faixa de status** do PR da branch com o resumo da esteira, atualizada sozinha; (3) **Enviar falha ao agente** com o trecho do log. Tudo via `gh` + `git` chamados pelo `run_capture` existente, sem mudanças no Rust (ver [research.md](./research.md)).

## Contexto técnico

**Linguagem/versão**: TypeScript 5 (React 19) na interface; Rust só reaproveitado (sem mudanças)

**Dependências principais**: nenhuma nova. Ferramentas externas: `git` e `gh` (CLI do GitHub) instalados na máquina

**Armazenamento**: `localStorage` para a preferência de destino por repositório (`koda.prBase.<dono/repo>`)

**Testes**: `node --test` sobre o módulo de lógica pura (`tests/github.test.ts`); `pnpm build`; validação ponta a ponta pelo [quickstart.md](./quickstart.md)

**Plataforma alvo**: app desktop Tauri 2 em Linux, Windows e macOS

**Tipo de projeto**: app desktop (Tauri: interface React + núcleo Rust)

**Metas de desempenho**: link do PR em < 30 s (SC-001, dominado pela rede); status atualizado em ≤ 60 s (SC-003); nenhuma chamada ao GitHub com o painel fechado

**Restrições**: nunca fazer merge (FR-008); nenhuma atribuição a IA (FR-004); nunca perder alteração local (SC-005); não travar esperando entrada do `gh` (`GH_PROMPT_DISABLED=1`)

**Escala/escopo**: um repositório por sessão; dezenas de verificações por PR

## Verificação da constituição

| Princípio | Situação |
|---|---|
| I. Leve | ✅ Sem dependência nova; chamadas só com o painel aberto. |
| II. Vários agentes | ✅ Funciona igual para qualquer agente: depende só da pasta da sessão. "Enviar falha ao agente" usa o envio de mensagem comum a todos. |
| III. Usa o que o usuário já tem | ✅ Usa o `gh` logado; o Koda não guarda token nem senha. |
| IV. Identidade visual | ✅ Reusa painel, botões e `Select` existentes; status com ícones monocromáticos e cor só no ✅/❌. |
| V. Seguro por padrão | ✅ Nunca faz merge; PR só depois de confirmação no formulário; nada destrutivo (não usa `--force`, não apaga branch). |
| VI. Multiplataforma | ✅ `gh`/`git` resolvidos pelo `run_capture` (`.exe` no Windows); sem shell no meio. |
| Fluxo (commits só do dono) | ✅ Commit com `git commit` simples, sem trailers. |

Reavaliado depois do desenho (Fase 1): sem violações. A tabela de complexidade não se aplica.

## Estrutura do projeto

### Documentação (desta feature)

```text
specs/001-github-no-koda/
├── spec.md
├── plan.md              # este arquivo
├── research.md          # Fase 0
├── data-model.md        # Fase 1
├── quickstart.md        # Fase 1
├── contracts/
│   └── comandos-gh.md   # Fase 1: comandos externos e o que se espera deles
├── checklists/requirements.md
└── tasks.md             # Fase 2 (/speckit-tasks)
```

### Código-fonte

```text
src/
├── github-logic.ts        # NOVO: lógica pura (nome de branch, destino, resumo de checks, limpeza de log, textos)
├── github.ts              # NOVO: chamadas a gh/git via run_capture (status, PR, checks, abrir PR, log da falha)
├── git.ts                 # existente: reaproveita git()/repoState()
└── components/
    ├── Changes.tsx        # existente: faixa de PR + botão Abrir PR + Enviar falha ao agente
    └── OpenPrDialog.tsx   # NOVO: formulário de título/descrição/destino

tests/
└── github.test.ts         # NOVO: testes da lógica pura (node --test)

package.json               # script "test"
.github/workflows/build.yml # roda `pnpm test` no job de checagem
```

**Decisão de estrutura**: o projeto continua com uma única interface em `src/`. A lógica pura fica separada de quem chama processos, para ser testável sem Tauri.
