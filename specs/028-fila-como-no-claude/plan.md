# Plano

Verificado no `claude` 2.1.358, em `-p` com `stream-json`:

- Mensagem escrita durante o turno entra depois do resultado da ferramenta; durante um texto, abre um turno logo em seguida.
- Com `uuid` na mensagem, o CLI informa `command_lifecycle` (`queued`, `started`, `completed`, `cancelled`).
- `cancel_async_message` retira o que ainda não foi lido.
- `interrupt` mantém o que está na fila e começa o turno seguinte sozinho. `priority: "now"` não serve: espera a ferramenta acabar.
- No histórico a mensagem do meio é um `attachment` `queued_command`, não um `user`.

Regras em `src/fila-logic.ts` (puro, testado). `NaFila.entregue` separa o que já está com o agente do que espera no Koda.
ACP: `session/cancel`, com resposta `cancelled` às permissões abertas. Antigravity: encerra o processo e retoma com a mensagem.
