---
description: "Lista de tarefas: atualização automática"
---

# Tarefas: atualização automática

**Entrada**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/anuncio.md](./contracts/anuncio.md), [contracts/comandos.md](./contracts/comandos.md)
**Testes**: lógica pura (`pnpm test`) e Rust (`cargo test`); ponta a ponta pelo [quickstart.md](./quickstart.md).

Formato: `- [ ] T### [P?] [História?] descrição com caminho`. **(dono)** marca o que só o dono pode fazer.

## Fase 1: Preparação

- [x] T001 **(dono)** Gerar a chave, guardar o backup e criar o ambiente `publicacao` com os dois segredos, conforme "Preparação do dono" em `specs/021-atualizacao-automatica/quickstart.md`; passar só o conteúdo de `koda.key.pub`
- [x] T002 `src-tauri/tauri.conf.json`: `plugins.updater` com `pubkey` (de T001) e `requireSignedVersion: true`, sem `createUpdaterArtifacts`; conferir que `pnpm tauri build` passa sem a chave privada (research §4)

## Fase 2: História 2, publicar cada mudança da `devel` (P1) · PR 1

**Meta**: todo merge na `devel` vira uma versão assinada e anunciada. **Teste**: seção "Esteira (PR 1)" do quickstart.

- [x] T003 [P] [H2] `tests/publicar.test.ts`: número por canal (research §3), recusa de número que não cresce, novidades com até 10 versões, JSON com plataforma ausente, nenhuma plataforma, limpeza que só pega `devel-v*` e mantém 10
- [x] T004 [H2] `scripts/publicar-logic.mjs`: funções puras que atendem T003; formato em `contracts/anuncio.md`; número conforme Versão em `data-model.md`
- [x] T005 [H2] `scripts/publicar.mjs`: subcomandos `versao`, `anunciar` e `limpar`, usando `git` e `gh`; títulos de commit entram como dado, nunca dentro de um comando de shell
- [x] T006 [H2] `.github/workflows/publicar.yml`, etapas `versao`, `checar` e `montar`: push na `devel` (ignorando `specs/**` e `**.md`) e tags `v*`; uma publicação por vez por canal, sem cancelar a que está rodando; versão aplicada só no build, por `tauri build --config`; histórico completo do git para as novidades
- [x] T007 [H2] `.github/workflows/publicar.yml`, etapa `assinar`: ambiente `publicacao`, dependências com `--ignore-scripts`, segredos só no passo de `tauri signer sign --app-version`, sem `verbose`
- [x] T008 [H2] `.github/workflows/publicar.yml`, etapa `anunciar`: arquivos primeiro e JSON por último; Devel como pré-lançamento mais limpeza; Estável como rascunho com texto de `docs/releases/`; `contents: write` só aqui; anuncia o que passou se uma plataforma falhar (contrato)
- [x] T009 [H2] `.github/workflows/build.yml`: tirar as tags, a criação de release e o comentário "Repositório privado"; manter PR, `main` e execução manual
- [ ] T010 [H2] Com T001 pronta e `PUBLICAR` = `sim`: roteiro "Esteira (PR 1)" do quickstart; anotar o tempo até o anúncio e conferir uma assinatura com a chave pública

## Fase 3: Base do app (bloqueia as histórias seguintes) · PR 2

- [x] T011 `src-tauri/Cargo.toml`: `tauri-plugin-updater` sem `zip` e `open`; recurso de compilação `teste-atualizacao`, que lê o endereço do JSON de `KODA_ATUALIZACAO_JSON` e nunca é usado na esteira; anotar o tamanho do executável antes e depois
- [x] T012 `src-tauri/src/atualizacao.rs`: canal → endereço fixo, tipo conforme Instalação em `data-model.md`, estado da versão encontrada, `atualizacao_info` e `atualizacao_procurar`; mensagens de erro em português; plataforma ausente no JSON vira "sem atualização"; testes da conversão de canal, tipo e erro
- [x] T013 [P] `src/settings.ts`: `atualizacao` com os valores e padrões de Preferências.canal e Preferências.automatica em `data-model.md`
- [x] T014 [P] `tests/atualizacao.test.ts`: transições de Estados em `data-model.md`, regra de ocupado (research §9), hora de procurar, novidades acima da versão instalada
- [x] T015 `src/atualizacao-logic.ts`: funções puras que atendem T014

## Fase 4: História 1, atualizar com um clique (P1) · PR 2

**Meta**: do aviso à versão nova com um clique. **Teste**: cenários 1, 5 e 6 de "App (PR 2)" no quickstart.

- [x] T016 [H1] `src-tauri/src/atualizacao.rs`: `atualizacao_baixar` (grava no cache, evento de progresso, assinatura conferida) e `atualizacao_cancelar`; apagar sobras do cache ao abrir
- [x] T017 [H1] `src-tauri/src/atualizacao.rs` e `src-tauri/src/lib.rs`: `atualizacao_instalar` e reabertura por sistema (research §8), encerrando agentes e terminais antes; recusar tipos que não atualizam no app; registrar os comandos só para a janela principal
- [x] T018 [H1] `src/atualizacao.ts`: estado único, chamadas ao Rust, procurar ao abrir (depois da tela pronta) e a cada 4 h; falha automática fica em silêncio
- [x] T019 [H1] `src/components/Atualizacao.tsx`, `src/components/Sidebar.tsx` e `src/App.css`: aviso com versão, **O que mudou** (markdown sem HTML), **Atualizar**, **Depois**, progresso e erro com nova tentativa; `.msi`, `.deb` e `.rpm` mostram **Abrir página**

## Fase 5: História 3, não perder trabalho (P1) · PR 2

**Meta**: nenhum turno interrompido. **Teste**: cenários 2, 3 e 4 de "App (PR 2)" no quickstart.

- [x] T020 [P] [H3] `src-tauri/src/pty.rs`: `terminais_ocupados` (research §9), com teste usando `sleep`; registrar em `src-tauri/src/lib.rs`
- [x] T021 [H3] `src/atualizacao.ts` e `src/App.tsx`: esperar agentes, permissões, fila e worktree em preparo; conferir de novo logo antes de instalar
- [x] T022 [H3] `src/components/Atualizacao.tsx`: "Atualiza quando os agentes terminarem" com **Cancelar**; confirmação antes de reiniciar, citando os terminais que serão encerrados; aviso do sistema por `src/notify.ts` quando ficar livre

## Fase 6: Histórias 2 e 4, canal e verificação manual · PR 2

**Meta**: escolher o canal e conferir na hora. **Teste**: cenário 7 de "App (PR 2)" no quickstart e **Procurar atualização** com e sem internet.

- [x] T023 [H2] `src/components/Settings.tsx`: canal (com `Select`) e verificação automática; trocar de canal descarta o que foi encontrado ou baixado
- [x] T024 [H4] `src/components/Settings.tsx`: versão, última verificação e **Procurar atualização** com resposta visível; nos tipos `solto` e `dev`, explicar por que não procura; macOS no canal Devel avisa que só há versões estáveis

## Fase 7: Links no AppImage e fechamento do PR 2

- [x] T025 `src-tauri/src/ambiente.rs` e `src-tauri/src/lib.rs`: `abrir_fora` com os limites da research §10 e o clique automático do plugin desligado; testes do que é aceito e recusado
- [x] T026 `src/abrir.ts`, com uso em `src/github.ts`, `src/App.tsx`, `src/components/SpecsView.tsx` e nos links da conversa (`src/main.tsx`)
- [x] T027 `tsc`, `pnpm test`, `cargo test` e `cargo check`; executável até 3 MB maior; captura de tela do aviso e das configurações
- [x] T028 Quickstart "App (PR 2)" no Linux, com duas versões montadas com `teste-atualizacao` e uma chave de teste
- [ ] T029 **(dono)** Quickstart "App (PR 2)" no Windows

## Fase 8: Instalação no Arch · PR 3

- [x] T030 `scripts/instalar-linux.sh`: baixar o AppImage do canal (`--canal estavel|devel`, padrão Estável) para arquivo temporário e trocar só no fim; `--compilar` mantém o jeito atual; `--so-icone` e `--remover` continuam iguais; copiar a pasta de dados antes da primeira troca
- [x] T031 [P] `README.md` (instalação, canais, como cada tipo atualiza) e `CLAUDE.md` (mapa, como lançar versão, `MENOR` sempre sobe)
- [ ] T032 **(dono)** "Troca no PC do dono (PR 3)" do quickstart, com o Koda fechado

## Fase 9: Lançamento

- [ ] T033 `docs/releases/v0.3.0.md` e versão `0.3.0` em `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` e `src-tauri/Cargo.lock`; depois do lançamento, a `devel` precisa ter esse número
- [ ] T034 **(dono)** PR `devel` → `main`, tag `v0.3.0`, conferir o rascunho e publicar
- [ ] T035 **(dono)** Teste em um Mac: atualizar de `0.3.0` para a estável seguinte. Até passar, `src-tauri/src/atualizacao.rs` trata o macOS como "abrir página"

## Anotações do PR 2

- Esteira (T010): `devel-v0.2.1002` publicada em cerca de 11 min; as 5 assinaturas conferem com a chave
  pública. Falta ver um merge só de `.md` não gerar versão, por isso a tarefa segue aberta.
- Executável: 9,15 MB → 11,06 MB (+1,9 MB).
- O plugin de links saiu inteiro, em vez de só desligar o clique: `abrir_fora` cobre todos os usos.
- Além de `tauri-plugin-updater` e `open`, entraram como dependência direta `tokio` e `libc`, que já
  vinham com o Tauri. `libc` fecha arquivos herdados: sem isso o AppImage antigo ficava montado
  depois de atualizar.
- T028 foi feito num monitor virtual com X11, com chave de teste e um agente falso. O teste no Wayland do
  dia a dia vem com T032.

## Dependências

```text
T001 → T002 → Fase 2 (PR 1) → T010
Fase 3 → H1 → H3 → Fase 6 → Fase 7 (PR 2) → Fase 8 (PR 3) → Fase 9
```

- T004 e T005 podem começar sem a chave; T007 só roda de verdade depois de T001.
- O PR 2 pode ser escrito antes de o PR 1 entrar, porque T028 usa chave e JSON de teste.
- Em paralelo: T003 com T002; T013 com T014; T020 com T018; T031 com T030.

## Estratégia

- **Mínimo útil**: Fases 1 a 7. O dono instala à mão uma última vez e passa a receber a `devel` pelo app.
- H1 e H3 saem no mesmo PR: atualizar com um clique sem esperar os agentes poderia interromper um turno.
- Cada PR sai da `devel` em branch própria e recebe merge do dono.
