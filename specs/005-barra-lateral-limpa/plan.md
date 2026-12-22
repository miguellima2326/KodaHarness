# Plano: barra lateral sem poluição

**Spec**: [spec.md](./spec.md)

- `src/sidebar-logic.ts` (puro, testado em `tests/sidebar.test.ts`): `organizar(sessoes, opções)` → ativas, grupos (fixados primeiro), quantas antigas, projeto da selecionada.
- `src/settings.ts`: `sidebar: { dias, fixados[], escondidos[] }`; abertos/fechados em `localStorage` (`koda.grupos.abertos`), não nas configurações.
- `src/components/Sidebar.tsx`: usa `organizar`; botões de fixar/esconder no cabeçalho (aparecem ao passar o mouse); "Ver mais antigas".
- `src/components/Settings.tsx`: período e projetos escondidos.
- `src/App.tsx`: criar sessão num projeto escondido tira ele da lista de escondidos.
