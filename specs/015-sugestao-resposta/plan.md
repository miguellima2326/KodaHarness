# Plano

`claude` recebe `--prompt-suggestions true` e, depois do `result`, manda
`{"type":"prompt_suggestion","suggestion":"…"}` (verificado no 2.1.357).
O adaptador guarda em `Session.sugestao`; o `Composer` mostra como texto de fundo.
A regra de quando mostrar fica em `src/sugestao-logic.ts` (puro, testado).
