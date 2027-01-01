# Plano

Verificado no `claude` 2.1.358, em `-p` com `stream-json`:

- `/recap` enviado como mensagem responde com um `assistant` de modelo `<synthetic>` e um `result` com `num_turns: 0` e o texto em `result`.
- No histórico ele fica como comando local, que o Koda já não mostra.
- O CLI não manda o resumo sozinho nesse modo, e não há `control_request` para pedi-lo.
- `result.usage.cache_creation` diz se o cache dura 5 min ou 1 h.

Regras em `src/retorno-logic.ts` (puro, testado). `Adapter.pedirRecap` no Claude; o `App` confere a cada 15 s
quais conversas pedir. `Session.recapPedido` separa a resposta do resumo da resposta a uma mensagem.
A tela fica em `components/AvisoRetorno.tsx`, acima do `Composer`.
