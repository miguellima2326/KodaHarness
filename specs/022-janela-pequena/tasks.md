---
description: "Lista de tarefas: Koda em janela pequena"
---

# Tarefas: Koda em janela pequena

**Entrada**: [plan.md](./plan.md), [spec.md](./spec.md)
**Testes**: regras em `pnpm test`; telas por captura do app real.

Formato: `- [ ] T### [P?] [História?] descrição com caminho`. **(dono)** marca o que só o dono pode fazer.

## Fase 1: Base · PR 1

- [x] T001 [P] `tests/layout.test.ts`: tabela de larguras do plano, limites exatos (709/710 e 779/780), barra recolhida, gaveta que não muda a preferência, ordem do Esc e Ctrl+B no terminal
- [x] T002 `src/layout-logic.ts`: funções puras que atendem T001
- [x] T003 `src/layout.ts`: medir a janela com um `ResizeObserver`, avisar só quando o arranjo muda e guardar `koda.barra`

## Fase 2: História 1, conversar em janela estreita (P1) · PR 1

**Meta**: trocar de sessão, ler e responder em 480 px.

- [x] T004 [H1] `src/App.tsx`, `src/components/Sidebar.tsx` e `src/App.css`: barra ao lado, recolhida ou gaveta, sem desmontar; fundo escurecido; fecha ao escolher sessão ou tela, clicar fora ou Esc
- [x] T005 [H1] `src/components/BotaoBarra.tsx`: botão em todas as telas com a barra fora da vista, com sessões esperando e aviso de atualização
- [x] T006 [H1] `src/App.tsx`: Ctrl+B e Cmd+B conforme "Decisões" do plano
- [x] T007 [H1] `src/foco.ts` e `src/atalho.ts`: área coberta fica `inert` e não recebe tecla nem atalho; foco entra na gaveta e volta para a caixa
- [x] T008 [H1] `src/components/MenuMais.tsx` e cabeçalho em `src/App.tsx`: menu "⋯" em área estreita; Alterações e Parar continuam no cabeçalho
- [x] T009 [P] [H1] `src/App.css`: nome do projeto inteiro primeiro, branch cortada (FR-007); tabela e código largos rolam dentro do bloco

## Fase 3: História 2, caixa de mensagem (P1) · PR 1

**Meta**: nenhum botão cortado nem coberto em 480 px.

- [x] T010 [H2] `src/components/Composer.tsx`, `src/components/Select.tsx` e `src/App.css`: ícones em pouco espaço, com `title` e `aria-label` completos; todo modelo e modo com ícone; "Sem travas" com a cor; enviar e parar nunca encolhem

## Fase 4: História 3, alterações (P1) · PR 1

**Meta**: ler o diff em 860 px sem perder nada ao aumentar a janela.

- [x] T011 [H3] `src/App.tsx` e `src/App.css`: painel ao lado ou por cima, no mesmo componente; largura limitada pela conversa; botão de fechar e Esc
- [x] T012 [H3] `src/components/Changes.tsx`: faixa "O agente está esperando você · **Ver**" quando estiver por cima; **Ver** fecha o painel e mostra o pedido

## Fase 5: História 4, terminal (P1) · PR 1

**Meta**: ler a última mensagem e escrever em 520 px de altura com o terminal aberto.

- [x] T013 [H4] `src/App.tsx` e `src/App.css`: no máximo metade da área da conversa, também ao arrastar; a altura guardada só muda quando a pessoa arrasta. O terminal só recebe o teclado quando a pessoa o abre ou clica nele: ao trocar de sessão, digitar vai para a mensagem

## Fase 6: Conferência do PR 1

- [x] T014 Capturas em 480, 640, 860, 960, 1080 e 1280 px, com e sem alterações e terminal (abaixo de 860, com o mínimo reduzido só no build de teste); comparar 1280 com a versão atual
- [x] T015 Roteiro com agente trabalhando: redimensionar no meio da resposta (texto, rolagem, rascunho e foco), pedido de permissão com gaveta e alterações por cima, Esc em cada camada, comentário em escrita, tmux no terminal
- [x] T016 `pnpm exec tsc --noEmit`, `pnpm test`, `cargo check`; PR 1 para a `devel`
- [ ] T017 **(dono)** Usar a versão do canal Devel em meia tela e no monitor em pé, e dizer o que incomodou

## Fase 7: História 5, as outras telas (P2) · PR 2

**Meta**: cada tela em 480 px sem texto cortado nem rolagem para os lados.

- [ ] T018 [H5] `src/components/Settings.tsx`, `src/components/Extensions.tsx` e `src/App.css`: menu em fileira no topo; texto acima do controle
- [ ] T019 [P] [H5] `src/components/SpecsView.tsx`: lista ou documento, com **Voltar**; manter a posição da lista
- [ ] T020 [P] [H5] `src/components/CompareView.tsx`: abas com o estado de cada agente em área estreita, colunas montadas
- [ ] T021 [H5] `src/App.css`: Uso, Agentes e todas as janelas de diálogo cabem em 480 × 480, com os botões finais alcançáveis

## Fase 8: História 6, janela menor (P2) · PR 2

- [ ] T022 [H6] `src-tauri/tauri.conf.json`: mínimo de 480 × 480, só depois de T018 a T021
- [ ] T023 Capturas de todas as telas em 480 × 480, 640 e 1280 px; conferir FR-004 e FR-008 em cada uma
- [ ] T024 `README.md` (Ctrl+B) e status da spec; `pnpm exec tsc --noEmit`, `pnpm test`, `cargo check`; PR 2 para a `devel`
- [ ] T025 **(dono)** Conferir no Windows, junto com o teste do atualizador

## Dependências

- T001 → T002 → T003 → todas as outras.
- T004 antes de T005 a T008; T007 antes de T011.
- T009, T010 e T013 dependem só da base.
- PR 2 começa depois do merge do PR 1; T022 é a última mudança no app.

## Estratégia

O PR 1 já resolve o uso diário em meia tela e no monitor em pé. O retorno de T017 entra no PR 2.
