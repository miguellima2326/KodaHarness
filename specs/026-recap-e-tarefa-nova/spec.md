# 026 · Resumo ao voltar e aviso de tarefa nova

Pedido do dono: ter no Koda os dois avisos do Claude Code, o "recap" e o "new task? /clear to save X tokens".

## Histórias

1. **Ver onde parou.** Quem volta a uma conversa depois de um tempo longe vê, acima da caixa, um resumo curto do que foi feito e do próximo passo.
2. **Recomeçar barato.** Numa conversa grande, um aviso diz quantos tokens recomeçar economiza, com um botão.
3. **Desligar.** Cada aviso fecha no X e tem uma chave em Configurações.

## Requisitos

- O resumo é pedido enquanto a pessoa está longe (outra conversa, outra tela ou outra janela) há 3 min e o agente está parado há 4 min, para já estar pronto na volta.
- No máximo um resumo por resposta do agente, e só com o cache dele ainda quente: depois, o pedido releria a conversa inteira a preço cheio.
- Não pede com fila, com menos de duas mensagens da pessoa, nem com o uso do plano em 90% ou mais.
- O resumo não vira mensagem nem turno, não gera aviso do sistema e não marca a conversa como não lida. O custo dele entra no gasto.
- O resumo some ao enviar qualquer mensagem e no `/clear`. Falha ao resumir não aparece.
- O aviso de tarefa nova aparece a partir de 100 mil tokens de contexto, junto do resumo ou depois que o cache vence (1 h quando o agente não informa).
- No Claude o botão manda `/clear`. Nos outros, abre uma sessão nova na mesma pasta, com o mesmo agente, modelo e modo.

## Limites

- O resumo é só do Claude: é o único agente com um comando (`/recap`) que resume sem entrar na conversa. Vale também por SSH, se o `claude` de lá tiver o comando.
- Só em conversa com o agente ligado. O Koda não liga um agente só para resumir, e o resumo não sobrevive a fechar o app.
- O aviso de tarefa nova depende de o agente informar o contexto; o Antigravity não informa.
- Não aparecem na página do celular.
