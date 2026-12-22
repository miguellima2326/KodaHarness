---
description: "Lista de tarefas: GitHub dentro do Koda"
---

# Tarefas: GitHub dentro do Koda

**Entrada**: documentos em `specs/001-github-no-koda/`
**Pré-requisitos**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/comandos-gh.md](./contracts/comandos-gh.md)
**Testes**: só da lógica pura (decisão do plano, research §7); os comandos reais são validados pelo [quickstart.md](./quickstart.md).

Formato: `- [ ] T### [P?] [História?] descrição com caminho`. `[P]` = pode rodar em paralelo (arquivos diferentes, sem dependência).

## Fase 1: Preparação

- [x] T001 Adicionar o script `"test": "node --test tests/"` em `package.json`
- [x] T002 [P] Rodar `pnpm test` no job "Tipos e Rust" em `.github/workflows/build.yml`

## Fase 2: Base (bloqueia todas as histórias)

- [x] T003 Criar `src/github-logic.ts` com os tipos de [data-model.md](./data-model.md) (`GhEstado`, `PrDaSessao`, `Verificacao`, `FalhaDaEsteira`, `PedidoDePr`) e as funções puras: `situacaoDoPr` (PrDaSessao.situacao a partir de `state`/`isDraft`), `situacaoDaVerificacao` (Verificacao.situacao a partir de `bucket`), `jobDoLink` (Verificacao.job), `resumoDasVerificacoes` (regra do Resumo do PR)
- [x] T004 [P] Criar `tests/github.test.ts` cobrindo as funções do T003 (estados OPEN/MERGED/CLOSED/rascunho, todos os `bucket`, link sem job, prioridade falhou > rodando > passou > sem verificações)
- [x] T005 Criar `src/github.ts` com `gh(cwd, args)` usando `run_capture` e o ambiente `GH_PROMPT_DISABLED=1 NO_COLOR=1 GH_NO_UPDATE_NOTIFIER=1` (research §1), e `ghEstado(cwd)` seguindo a ordem sem-gh → sem-login → sem-github → ok (GhEstado.tipo, GhEstado.repo; contrato: linhas Login e Repositório)
- [x] T006 Em `src/github.ts`, `prDaBranch(cwd, branch)` (PrDaSessao; "no pull requests found" → `null`) e `verificacoes(cwd, numero)` (Verificacao[]; "no checks reported" → `[]`)

**Ponto de controle**: `pnpm test` passa; base pronta para as três histórias.

## Fase 3: História 1, abrir PR a partir da sessão (P1) 🎯 MVP

**Objetivo**: um clique leva das alterações ao link do PR.
**Teste independente**: cenários 1 e 2 do [quickstart.md](./quickstart.md).

- [x] T007 [P] [H1] Em `src/github-logic.ts`: `precisaBranchNova(atual, padrao)` (protegidas: padrão, main, master, devel), `nomeDeBranch(titulo, existentes)` (PedidoDePr.branchNova: `koda/<nome>` + sufixo `-2`, `-3`…), `destinoSugerido(pref, remotas, padrao)` (PedidoDePr.destino: preferência → devel → padrão), `textoSugerido(tituloSessao, arquivos)` (PedidoDePr.titulo e PedidoDePr.descricao), `linkDaSaida(stdout)` (última linha com URL)
- [x] T008 [P] [H1] Testes do T007 em `tests/github.test.ts` (inclui acentos/espaços no nome, colisão de nomes, preferência inválida, saída do `gh pr create` com avisos antes do link)
- [x] T009 [H1] Em `src/github.ts`, `branchesRemotas(cwd)` e `abrirPr(cwd, pedido)` seguindo a sequência da research §6: branch nova se preciso → `git add -A` + `git commit -m` (sem trailers; FR-004) → `git push -u origin` → reaproveitar PR aberto (FR-006) ou `gh pr create`; para no primeiro erro sem desfazer nada local (FR-013); grava `koda.prBase.<dono/repo>` (FR-005)
- [x] T010 [H1] Criar `src/components/OpenPrDialog.tsx`: formulário com título, descrição e destino (`Select` existente), aviso da branch nova quando houver, botão "Abrir PR", estado "enviando…", erro legível e, no fim, link clicável que abre no navegador (FR-002, FR-007)
- [x] T011 [H1] Em `src/components/Changes.tsx`: botão **Abrir PR** ao lado do commit, visível só com GhEstado `ok`; desabilitado com o agente trabalhando (FR-014) ou sem nada para enviar; explicação para `sem-gh`/`sem-login` com o comando de instalação/login (FR-012); estilos em `src/App.css`

**Ponto de controle**: História 1 funciona sozinha (MVP).

## Fase 4: História 2, status do PR e da esteira (P2)

**Objetivo**: ver situação do PR e da esteira sem sair do Koda.
**Teste independente**: cenário 3 do [quickstart.md](./quickstart.md).

- [x] T012 [H2] Em `src/components/Changes.tsx`: faixa "PR #N · situação" + indicador do resumo (✅ passou, ❌ falhou, ● rodando) com contagem; clique abre o PR/verificação no navegador (FR-009)
- [x] T013 [H2] Atualização automática só com o painel aberto: 30 s com verificação rodando, 60 s nos outros casos, e ao terminar um turno do agente (FR-010, SC-003)
- [x] T014 [H2] PR aceito: mostrar "aceito" e, se a sessão estiver num worktree, destacar o botão Remover já existente (História 2, cenário 3)

## Fase 5: História 3, enviar falha ao agente (P3)

**Objetivo**: o agente recebe o erro da esteira sem copiar e colar.
**Teste independente**: cenário 4 do [quickstart.md](./quickstart.md).

- [x] T015 [P] [H3] Em `src/github-logic.ts`: `limparLog(texto)` (FalhaDaEsteira.passo e FalhaDaEsteira.linhas: tira prefixo `job\tpasso\tdata`, códigos de cor, mantém as últimas 150 linhas) e `mensagemDeFalha(falha)`; testes em `tests/github.test.ts`
- [x] T016 [H3] Em `src/github.ts`, `logDaFalha(cwd, verificacao)` com `gh run view --job <job> --log-failed` (contrato: linha Log da falha)
- [x] T017 [H3] Em `src/components/Changes.tsx`: lista das verificações que falharam com **Enviar falha ao agente**, desabilitado com o agente trabalhando; usa o mesmo envio dos comentários do diff

## Fase 6: Acabamento

- [x] T018 [P] Conferir que nenhum caminho usa `gh pr merge`, `--force`, `branch -D`, `--no-verify` ou `Co-Authored-By` (contrato, seção Proibido)
- [x] T019 [P] Atualizar `README.md` (seção do painel de alterações) e `CLAUDE.md` (mapa: `src/github.ts`)
- [x] T020 `pnpm test`, `pnpm build`, `cargo check` e capturas de tela do formulário e da faixa de status
- [ ] T021 Validar no repositório real os cenários 1, 2, 3 e 5 do [quickstart.md](./quickstart.md)

> **Nota da implementação**: a interface de T011–T017 ficou em `src/components/GithubBar.tsx` (faixa dentro do painel de alterações) para não inchar `Changes.tsx`; o `Changes.tsx` só a encaixa. T021 (cenários no repositório real) fica para a sua validação: o fluxo de abrir PR foi testado com `git` real num remoto local e as consultas com `gh` real no KodaHarness (só leitura).

## Dependências

- Fase 1 → Fase 2 → Histórias.
- H1 (Fase 3) depende só da Fase 2. H2 depende da Fase 2 (usa `prDaBranch`/`verificacoes`) e fica melhor depois de H1. H3 depende de H2 (lista de verificações).
- Dentro de cada fase: lógica pura e testes [P] antes das chamadas reais, e estas antes da interface.

## Paralelismo

- T002 ∥ T003; T004 ∥ T005.
- H1: T007 ∥ T008 (mesmo assunto, arquivos diferentes), depois T009 → T010 → T011.
- Acabamento: T018 ∥ T019.

## Estratégia

1. MVP = Fases 1–3: já entrega o "Abrir PR" com um clique.
2. Depois H2 (status), depois H3 (falha para o agente), cada uma testável sozinha.
3. Um único PR para `devel` no fim, com as três histórias e as capturas.
