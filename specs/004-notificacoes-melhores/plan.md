# Plano: notificações melhores

**Branch**: `004-notificacoes-melhores` | **Spec**: [spec.md](./spec.md) | **Pesquisa**: [research.md](./research.md)

## Resumo
Os adaptadores passam a descrever o evento (tipo + texto) em vez de um título pronto; o App monta o aviso com agente e projeto, aplica as preferências, junta rajadas, toca o som, trata o clique e mantém o número de pendências no ícone e no título.

## Contexto técnico
Tauri 2.13 + React 19 + TS; `tauri-plugin-notification` 2.8.1 (clique no desktop); `zbus` 5 (Linux). Testes: `node --test` (lógica pura), `cargo test`.

## Verificação da constituição
- CLI oficial de cada agente, sem segredos: nada muda.
- Lógica pura testada (`notify-logic.ts`); multiplataforma com degradação onde o sistema não oferece.

## Estrutura
```
src/notify-logic.ts       # puro: preferências, textos, rajadas, pendências, filtro
src/notify.ts             # envia aviso, clique, som, número no ícone
src/engines/base.ts       # Effects.notify vira { kind, text?, tool?, input? }
src/engines/claude.ts     # permissão/pergunta com ferramenta e entrada
src/engines/acp.ts        # permissão com título e tipo
src/App.tsx               # fila, início do turno, conexão caída, pendências
src/components/Settings.tsx  # tipos, som, tempo mínimo, Testar aviso
src/components/Sidebar.tsx   # marca "esperando você"
src-tauri/src/attention.rs   # set_badge, focus_main
tests/notify.test.ts
```
