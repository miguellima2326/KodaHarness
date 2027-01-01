# 028 · Fila como no Claude Code

Pedido do dono: a fila do Koda esperava o agente terminar tudo. No Claude Code a mensagem entra no meio do trabalho, e Ctrl+Enter envia na hora.

## Histórias

1. **Entrar no meio.** Com o Claude trabalhando, Enter entrega a mensagem a ele, que a lê na próxima pausa (entre uma ferramenta e outra). Ela aparece como "entra na próxima pausa" e vai para a conversa quando ele a lê.
2. **Enviar agora.** Ctrl+Enter, ou o raio ao lado da mensagem, interrompe o que o agente está fazendo e ele segue com a mensagem. Com a caixa vazia, Ctrl+Enter vale para a primeira da fila.
3. **Mudar de ideia.** O X tira da fila enquanto o agente não leu. ↑ com a caixa vazia traz a última de volta, para editar.

## Requisitos

- Comando "/" espera o fim do turno, e as mensagens depois dele também, para manter a ordem.
- Se o agente ainda tem mensagem para ler, o fim do turno não avisa "terminou" nem libera a sessão.
- Interromper mostra "Interrompido." no lugar de um erro e encerra os pedidos de permissão abertos.
- Se o processo cair, o que não foi lido volta a esperar no Koda.
- Ao reabrir a conversa, as mensagens que entraram no meio continuam lá.

## Limites

- Entrar no meio é só do Claude: os outros agentes não têm como receber mensagem durante o trabalho. Neles a fila espera o fim, e "Enviar agora" funciona interrompendo.
- Um `claude` antigo, que não avisa quando leu a mensagem, também espera o fim.
- ↑ só traz de volta texto digitado; com anexo ou texto colado, não.
