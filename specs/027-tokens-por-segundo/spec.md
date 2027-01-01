# 027 · Tokens por segundo

Pedido do dono: no resumo do cabeçalho (tokens, custo, contexto), mostrar também quantos tokens por segundo.

## Histórias

1. **Ver a velocidade agora.** Com o agente escrevendo, o resumo mostra uma estimativa (`~31 t/s`).
2. **Ver a velocidade do turno.** Quando ele termina, fica o valor medido com os tokens que o agente informou (`29 t/s`), também no detalhe ao clicar.

## Requisitos

- Conta só o tempo em que o modelo está escrevendo: ferramenta rodando, pedido de permissão e espera pelo primeiro pedaço ficam de fora.
- Turno curto demais (menos de 10 tokens ou meio segundo) não dá medida: fica a anterior.
- Histórico reenviado ao retomar uma sessão não conta.

## Limites

- O valor ao vivo é estimado pelo tamanho do texto (4 letras por token); por isso o "~".
- No Antigravity o raciocínio não chega em pedaços e fica de fora.
- Agente ACP que não informa os tokens da resposta mostra só a estimativa ao vivo. Não deu para conferir o Codex: ele não está instalado na máquina do teste.
