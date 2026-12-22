# Especificação: perguntas com opções

**Branch da feature**: `012-perguntas-com-opcoes`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: "uma coisa legal que tem no Claude Code (e no Claude Desktop): quando a gente usa o SDD, na parte da entrevista, aquelas opções de responder". O agente usa a ferramenta `AskUserQuestion` para perguntar com opções (o `/speckit-clarify` faz isso). Hoje o Koda mostra esse pedido como uma permissão comum, com o JSON cru e "Permitir / Negar": não dá para escolher a resposta.

## Cenários de uso e testes *(obrigatório)*

### História 1: Responder clicando (Prioridade: P1)

Quando o agente pergunta, a conversa mostra um cartão com cada pergunta (o título curto, a pergunta e as opções com a descrição de cada uma). Opção única = escolher uma; múltipla escolha = marcar várias. Sempre há **Outra resposta** para escrever livremente. **Responder** envia todas as respostas de uma vez; com uma pergunta só de opção única, clicar na opção já responde.

**Por que P1**: é o pedido; sem isso a entrevista do SDD não funciona no Koda.

**Teste independente**: o agente pergunta "Qual cor?" (Azul, Verde) e "Quais frutas?" (múltipla: Maçã, Uva, Pera); escolher Verde, marcar Maçã e Pera e responder: o agente continua dizendo "Verde" e "Maçã, Pera".

**Cenários de aceitação**:

1. **Dado** uma pergunta com opções, **então** o cartão mostra as opções clicáveis com a descrição, nada de JSON.
2. **Dado** perguntas ainda sem resposta, **então** Responder fica desligado e diz quantas faltam.
3. **Dado** que a pessoa respondeu, **então** o cartão fica resumido ("Qual cor? → Verde") e a conversa segue.
4. **Dado** que a pessoa não quer responder, **então** **Pular** devolve ao agente que ela preferiu não responder.
5. **Dado** o teclado, **então** os números 1 a 9 escolhem as opções da pergunta em foco e Enter responde.

---

### História 2: Avisos e fila (Prioridade: P2)

O aviso do sistema já diz "tem uma pergunta" (spec 004) e traz a pergunta; clicar abre a sessão no cartão. Perguntas não entram na fila de pedidos de permissão (spec 010) e não têm botões no aviso: precisam da escolha.

### Casos de borda

- Pergunta respondida em outro lugar ou cancelada pelo agente: o cartão fica como respondido/fechado, sem enviar de novo.
- Opções com textos longos: quebram linha, sem cortar.
- Sessão que volta do histórico: o cartão mostra a resposta dada.

## Requisitos *(obrigatório)*

- **FR-001**: Pedidos `AskUserQuestion` DEVEM aparecer como cartão de pergunta com opções clicáveis (única ou múltipla) e "Outra resposta".
- **FR-002**: A resposta DEVE ir ao agente como permissão concedida com as respostas (`answers`: pergunta → opção; várias separadas por vírgula), formato verificado com o Claude.
- **FR-003**: Responder DEVE exigir todas as perguntas respondidas; uma pergunta única de opção única responde no clique.
- **FR-004**: Pular DEVE negar com a mensagem de que a pessoa preferiu não responder.
- **FR-005**: Depois de respondido, o cartão DEVE mostrar o resumo das respostas.
- **FR-006**: Teclado: 1–9 escolhem, Enter responde.

## Critérios de sucesso *(obrigatório)*

- **SC-001**: A entrevista do `/speckit-clarify` pode ser feita só clicando.
- **SC-002**: Nenhum JSON aparece para a pessoa numa pergunta.

## Premissas

- Só o Claude usa `AskUserQuestion` hoje; os outros agentes perguntam em texto.
