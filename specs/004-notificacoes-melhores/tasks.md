# Tarefas: notificações melhores

- [x] T001 `src/notify-logic.ts`: preferências com migração, `descreverPermissao`, `resumo`, `montarAviso`, `agrupar`, `deveAvisar`, `pendencias` + `tests/notify.test.ts`
- [x] T002 `src-tauri/src/attention.rs`: `set_badge` (Linux D-Bus, macOS, Windows ponto) e `focus_main`; registrar
- [x] T003 Adaptadores: `fx.notify` com tipo e dados (base/claude/acp)
- [x] T004 `src/notify.ts`: fila de 1,5 s, envio com `extra.localId`, `onAction` → foco + seleção, sons Web Audio, número
- [x] T005 [H1] App: início do turno, aviso de conexão caída, ligar tudo
- [x] T006 [H2] Configurações: tipos, som, tempo mínimo, Testar aviso
- [x] T007 [H3] Pendências no ícone e no título; marca "esperando você" na barra lateral
- [x] T008 README/CLAUDE.md; `pnpm test`, `tsc`, `cargo test`, `cargo check` (Linux e Windows)
- [ ] T009 Validação real no KDE: aviso, clique, som, número no ícone (sinal D-Bus verificado com `dbus-monitor`; clique e som: o dono testa no app)
