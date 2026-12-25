# 015 · Sugestão de resposta

Pedido do dono: como no Claude, aparecer uma previsão da próxima mensagem e aceitar com Tab.

## Histórias

1. **Ver a sugestão.** Quando o agente termina, a caixa de mensagem vazia mostra a sugestão.
2. **Preencher com Tab.** Tab põe a sugestão na caixa, com o cursor no fim, sem enviar. A pessoa ajusta se quiser e envia com Enter. Digitar qualquer coisa ignora a sugestão. (Antes Tab enviava direto; mudado a pedido do dono em 2026-12-25.)

## Requisitos

- Some ao enviar qualquer mensagem e no `/clear`.
- Não aparece com o agente ocupado, com texto ou com anexos na caixa.

## Limites

- Só Claude: é o único agente em que o Koda conhece um aviso de sugestão (`--prompt-suggestions`).
- Só sessões locais: um `claude` antigo na máquina remota não aceitaria a opção e a sessão não abriria.
- O `claude` decide quando sugerir; nas primeiras respostas costuma não vir nada.
