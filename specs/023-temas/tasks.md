---
description: "Lista de tarefas: Temas e cores"
---

# Tarefas: Temas e cores

**Entrada**: [plan.md](./plan.md), [spec.md](./spec.md)
**Testes**: regras em `pnpm test`; celular em `cargo test`; telas por captura do app real.

Formato: `- [ ] T### [P?] [História?] descrição com caminho`. **(dono)** marca o que só o dono pode fazer.

## Fase 1: Base · PR 1

- [x] T001 Capturas das telas no padrão atual, para comparar depois: conversa, permissão, erro, alterações, terminal, Configurações, Extensões, Specs, Comparar, Uso, painel e bolha
- [x] T002 [P] `tests/tema.test.ts`: código válido e inválido; contraste; texto sobre a cor em toda a faixa (≥ 4,5:1); destaque legível com preto, branco, amarelo e azul-escuro; padrão igual aos valores de hoje; migração de `accent` e configuração estragada
- [x] T003 `src/tema-logic.ts`: funções puras que atendem T002, com as oito cores prontas
- [x] T004 `src/tema.ts` e `src/settings.ts`: guardar `aparencia`, aplicar as variáveis e avisar as outras janelas; sai `applyAccent`
- [x] T005 [P] `.specify/memory/constitution.md`: princípio IV conforme a spec, com a exceção do seletor; versão 2.0.0. Acertar o trecho equivalente em `CLAUDE.md`, se houver

## Fase 2: História 1, a cor vale no app inteiro (P1) · PR 1

**Meta**: com Lilás, nenhum verde da marca fora do logo.

- [x] T006 [H1] `src/App.css`: trocar os verdes fixos por variáveis, separando destaque cheio de destaque legível; `tests/tema.test.ts` falha se sobrar verde da marca fora do bloco de variáveis
- [x] T007 [P] [H1] `src/components/KodaFace.tsx`: rosto pela variável, com traço legível; "erro" vermelho; "dormindo" com traço no destaque
- [x] T008 [P] [H1] `src/components/Terminal.tsx`: cursor e seleção pelo destaque, também nos terminais abertos. O verde-claro não segue: com destaque vermelho, um "ok" de programa sairia vermelho
- [x] T009 [H1] `src/components/Painel.tsx` e `src/components/Bolha.tsx`: mudar na hora com a janela aberta

## Fase 3: História 2, qualquer cor (P1) · PR 1

**Meta**: escolher uma cor própria e continuar lendo tudo.

- [x] T010 [H2] `src/components/SeletorCor.tsx`: matiz, saturação, brilho e código; teclado; 480 px; erro de código inválido; aviso quando o tom for ajustado
- [x] T011 [H2] `src/components/Aparencia.tsx` e `src/components/Settings.tsx`: cores prontas, "Outra cor", prévia, **Usar esta cor**, **Cancelar** e **Voltar ao padrão**

## Fase 4: Conferência do PR 1

- [x] T012 Comparar o padrão com T001; capturar tudo com Lilás, preto, branco, azul-escuro e amarelo-claro; atualizar partindo de uma configuração com Menta
- [x] T013 `pnpm exec tsc --noEmit`, `pnpm test`, `cargo check`; PR 1 para a `devel`
- [ ] T014 **(dono)** Usar uma cor própria no canal Devel e dizer o que ainda ficou verde ou ruim de ler

## Fase 5: História 3, claro, escuro ou do sistema (P1) · PR 2

**Meta**: usar o Koda um dia inteiro no claro.

- [ ] T015 [H3] Conferir no app real se o WebKitGTK informa e acompanha o tema do sistema; se não, ler pelo portal em `src-tauri/src/` com `zbus`
- [ ] T016 [H3] `src/tema-logic.ts` e `tests/tema.test.ts`: cores do claro (Branco), inclusive as de significado, realce de código e terminal, com contraste conferido
- [ ] T017 [H3] `src/App.css`: trocar todas as cores fixas restantes por variáveis com o valor atual no escuro; o teste passa a valer para qualquer cor escrita fora do bloco
- [ ] T018 [H3] `src/components/EngineBadge.tsx`, `src/components/Sidebar.tsx` e `src/App.tsx`: cor de agente e de sessão legível no claro
- [ ] T019 [H3] `src/tema.ts`, `src/components/Terminal.tsx` e `src-tauri/capabilities/`: escuro, claro e igual ao sistema, com terminal e barra de título
- [ ] T020 [H3] `index.html`: aplicar `koda.cores` antes do primeiro desenho; conferir por gravação que não pisca
- [ ] T021 [H3] `src/components/Aparencia.tsx`: escolha do tema

## Fase 6: Conferência do PR 2

- [ ] T022 Todas as telas no claro e no escuro, em 480 e 1280 px, com permissão, erro, alterações, código e terminal; trocar no meio de uma resposta, com rascunho e programa aberto no terminal; padrão igual a T001
- [ ] T023 `pnpm exec tsc --noEmit`, `pnpm test`, `cargo check`; PR 2 para a `devel`
- [ ] T024 **(dono)** Usar o tema claro no canal Devel, também no Windows quando fizer o teste de atualização

## Fase 7: Histórias 4 e 5, tons e celular (P2) · PR 3

**Meta**: escolher o tom de cada tema e ver a mesma aparência no celular.

- [ ] T025 [H4] `src/tema-logic.ts` e `tests/tema.test.ts`: Preto, Azulado, Cinza e Creme; contraste dos seis tons com cores prontas e extremas
- [ ] T026 [H4] `src/components/Aparencia.tsx`: tons do tema em uso, um guardado para cada; **Voltar ao padrão** inclui tema e tom
- [ ] T027 [H5] `src-tauri/src/celular/mod.rs` e `servidor.rs`: receber as cores, validar e servir `/tema.css`; `cargo test` com nome desconhecido e valor malicioso
- [ ] T028 [H5] `src-tauri/src/celular/pagina.css`, `pagina.html`, `pagina.js` e `src/celular.ts`: usar as variáveis, enviar ao ligar e ao mudar, cor da barra do navegador

## Fase 8: Conferência do PR 3

- [ ] T029 Capturas dos seis tons e da página do celular em claro, escuro e igual ao sistema
- [ ] T030 `README.md`: uma linha sobre temas
- [ ] T031 `pnpm exec tsc --noEmit`, `pnpm test`, `cargo check` e `cargo test`; PR 3 para a `devel`
- [ ] T032 **(dono)** Abrir a página no celular depois de trocar a cor

## Dependências

- T001 vem antes de qualquer mudança visual. T003 depende de T002; T004, de T003; T006 a T011, de T004.
- O PR 2 depende do PR 1; o PR 3, do PR 2.
- T015 vem antes de T019; T016, antes de T017.
