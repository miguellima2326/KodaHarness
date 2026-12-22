---
description: "Lista de tarefas: agentes em outra máquina (SSH)"
---

# Tarefas: agentes em outra máquina (SSH)

**Entrada**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/comandos.md](./contracts/comandos.md)
**Testes**: lógica pura (`pnpm test`) e montagem do comando (`cargo test`); ponta a ponta pelo [quickstart.md](./quickstart.md) no PC da 3060.

Formato: `- [ ] T### [P?] [História?] descrição com caminho`.

## Fase 1: Base no Rust (bloqueia tudo)

- [x] T001 Criar `src-tauri/src/remote.rs`: `RemoteOpts { target, path }`, `sh_quote`, `remote_script(cwd, program, args, env, path, anunciar_pid)` (research §3), `ssh_command(target, extra, script)` com as opções fixas e multiplexação fora do Windows (research §1, §5); recusar `target` começando com `-`
- [x] T002 [P] Testes em `remote.rs`: aspas com `'`, espaços e `$`; script com e sem PID; recusa de target inválido
- [x] T003 Em `remote.rs`: comandos `remote_probe` (contrato: linhas KODA_*), `remote_host_keys` (`ssh -G` + `ssh-keyscan`, impressões via `ssh-keygen -lf -`), `trust_host_keys` (valida linhas; acrescenta ao known_hosts) e `kill_remote_group(target, pid, esperar)` (research §4)
- [x] T004 `src-tauri/src/engine.rs`: `StartOpts.remote`; `start_process` usa `ssh_command` quando remoto; leitor de stderr captura `KODA_PID` (Maquina/Live.remote) sem repassar; `stop_process` e `kill_all` encerram o grupo remoto; `run_capture` aceita `remote`
- [x] T005 `src-tauri/src/pty.rs`: `pty_open` aceita `remote` e roda `ssh -tt … exec "$SHELL" -l` na pasta (research §8); registrar comandos novos em `lib.rs`

## Fase 2: Base na interface

- [x] T006 [P] `src/remote-logic.ts`: `separar`, `juntar`, `rebasear` (data-model PastaDaSessao), `lerTeste` (contrato: saída do probe → ResultadoDoTeste.os/path/home/bins), `tipoDoErro` (contrato: mensagens do ssh → ResultadoDoTeste.tipo/mensagem), `validarAlvo`
- [x] T007 [P] `tests/remote.test.ts` cobrindo T006 (incl. caminhos com espaço, `ssh://id` sem caminho, saída do probe com lixo do shell interativo, cada mensagem de erro)
- [x] T008 `src/settings.ts` (`machines: Maquina[]`) e `src/remote.ts`: `maquinas()`, `maquina(id)`, `remoteDe(pasta)` → `{ target, path }`, `testarMaquina`, `chavesDoHost`, `confiarChaves`, `rotuloDaPasta`
- [x] T009 `src/git.ts`: `git()` resolve a máquina pela pasta, tira a marcação da pasta e dos argumentos; `repoState.root`, `worktreeInfo.path/mainRoot` e `createWorktree.path` voltam marcados (research §7)

## Fase 3: História 1, cadastrar máquina (P1)

- [x] T010 [H1] `src/components/Machines.tsx`: lista de máquinas com estado do último teste e agentes encontrados; adicionar/editar/remover; botão Testar com os resultados de ResultadoDoTeste.tipo (mensagens em pt-BR, comando `ssh-copy-id` para sem-chave)
- [x] T011 [H1] Confirmação de identidade: ao receber `chave-desconhecida`, mostrar as impressões digitais e só chamar `confiarChaves` se a pessoa confirmar; `chave-mudou` só explica
- [x] T012 [H1] Encaixar a seção Máquinas em `src/components/Settings.tsx`

## Fase 4: História 2, sessão remota (P1)

- [x] T013 [H2] `src/components/RemoteFolderPicker.tsx`: navegar pastas remotas (subir, entrar, caminho digitado), começando em Maquina.lastDir ou Maquina.home
- [x] T014 [H2] `src/components/NewSession.tsx`: seletor "Onde" (este computador + máquinas); com máquina remota, usa o RemoteFolderPicker, verifica agentes por Maquina.bins e checa repositório pelo git remoto; grava Maquina.lastDir
- [x] T015 [H2] `src/App.tsx`: `start_process` com `remote` (pasta sem marcação); aviso "conexão perdida com <máquina>" quando o ssh sai com 255; `src/engines/acp.ts` manda o caminho sem marcação no `session/new`/`session/load`
- [x] T016 [P] [H2] `src/components/Sidebar.tsx` e cabeçalho da conversa: etiqueta da máquina (FR-008); nome do projeto ignora o prefixo

## Fase 5: História 3, terminal e alterações remotos (P2)

- [x] T017 [H3] `src/components/Terminal.tsx`: `pty_open` com `remote`
- [x] T018 [H3] `src/github.ts`: `gh` na máquina remota (existência por Maquina.bins.gh); painel de alterações já funciona pelo T009

## Fase 6: Acabamento

- [x] T019 [P] README (seção "Agentes em outra máquina") e mapa do `CLAUDE.md`
- [x] T020 `pnpm test`, `tsc`, `cargo test`, `cargo check` (Linux e alvo Windows)
- [ ] T021 Quickstart no PC da 3060: cenários 1, 3, 4, 5, 6 (e 2 se houver máquina nova)

> **Nota da implementação**: T021 foi feito em parte, contra o PC da 3060, sem a interface: as camadas `remote.ts`/`git.ts`/`github.ts` rodaram sobre os comandos Rust reais (17 checagens: teste da máquina, repositório com espaço no caminho, diff, worktree, commit, pastas, impressões digitais, erros, limpeza), o Claude de verdade respondeu de lá, e o teste `maquina_real` confirmou que parar não deixa processo na máquina remota. Falta o dono passar pelos cenários na interface.

## Dependências

Fase 1 → Fase 2 → H1 → H2 → H3. T002 ∥ T003; T006 ∥ T007; T016 ∥ T015.

## Estratégia

MVP = Fases 1–4 (cadastrar + sessão remota). H3 entra no mesmo PR se os testes no PC passarem.
