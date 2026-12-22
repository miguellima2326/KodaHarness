# Especificação: tokens e custo por sessão

**Branch da feature**: `008-custo-por-sessao`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: roteiro 2, item 3 (pesquisa sobre ADEs: Caprock, Orca mostram custo por sessão/projeto). Hoje o Koda mostra o **limite** do plano (spec 005), mas não **quanto cada tarefa gastou**. Quem trabalha com vários agentes quer saber qual sessão/agente está consumindo, se o contexto está enchendo e quanto custou a comparação.

**O que os agentes informam** (verificado):

- **Claude**: a cada turno, custo em dólar (`total_cost_usd`, equivalente ao preço da API mesmo em assinatura) e tokens de entrada, saída, cache lido e cache criado, por modelo.
- **Codex**: no histórico (`~/.codex/sessions`), tokens totais e do último turno (entrada, cache, saída, raciocínio) e o tamanho da janela de contexto do modelo; não informa custo.
- **OpenCode / Antigravity**: o que o protocolo (ACP) trouxer (uso de contexto e custo, quando o agente manda); se não mandar, a sessão mostra "sem dados".

## Cenários de uso e testes *(obrigatório)*

### História 1: Quanto esta sessão gastou (Prioridade: P1)

No cabeçalho da conversa aparece um resumo discreto: **tokens** da sessão (e do último turno) e **custo**, quando o agente informa. Ao passar o mouse/clicar, um detalhe mostra entrada, saída, cache e o modelo. Quando o agente informa a janela, aparece também **quanto do contexto está usado** (ex.: 62%).

**Por que P1**: é a informação que mais falta hoje e serve de base para o resto.

**Teste independente**: conversa de 3 turnos com o Claude: o cabeçalho mostra a soma dos 3 turnos (tokens e US$), batendo com o que o Claude informou em cada turno.

**Cenários de aceitação**:

1. **Dado** um turno terminado do Claude, **então** o custo e os tokens da sessão somam o do turno, e o detalhe separa entrada, saída e cache.
2. **Dado** uma sessão do Codex, **então** aparecem os tokens e o contexto usado, sem custo (com a explicação "o Codex não informa custo").
3. **Dado** uma assinatura (Claude Pro/Max), **então** o custo vem rotulado como "equivalente na API", para não parecer cobrança.
4. **Dado** um agente que não informa nada, **então** o resumo não aparece (nada de zeros falsos).
5. **Dado** o app reaberto, **então** os totais da sessão continuam lá.

---

### História 2: Contexto enchendo (Prioridade: P2)

Quando o contexto da sessão passa de **80%** da janela, o cabeçalho fica em destaque e sugere **compactar** (`/compact` no Claude; equivalente quando o agente tiver) ou começar uma sessão nova com um resumo.

**Teste independente**: sessão do Codex com 210 mil tokens de 258 mil: o indicador fica amarelo com "contexto 81%" e a sugestão.

---

### História 3: Visão geral de uso (Prioridade: P2)

Uma tela **Uso** (pela barra lateral, junto do painel de limites) mostra, para os últimos 7 ou 30 dias: total por **agente**, por **projeto** e por **dia**, e as sessões que mais gastaram (com link para abrir). Na tela de **comparação** (spec 007), cada coluna mostra tokens e custo do participante e o total da comparação.

**Teste independente**: depois de usar Claude e Codex em dois projetos, a tela mostra os totais separados e as 5 sessões mais caras.

**Cenários de aceitação**:

1. **Dado** sessões de vários agentes, **então** custo aparece só onde o agente informa, e tokens para todos que informam.
2. **Dado** uma comparação, **então** cada coluna mostra o gasto do participante e o cabeçalho o total.
3. **Dado** o período trocado de 7 para 30 dias, **então** os totais mudam.

### Casos de borda

- Sessões que rodaram fora do Koda (no terminal) não entram nos totais nesta versão; a tela diz isso.
- Moeda: o custo informado (dólar) é mostrado como veio, sem conversão.
- Sessões remotas: contam igual (os dados vêm pelo mesmo canal do agente).
- Turno interrompido: conta o que o agente informar até ali.

## Requisitos *(obrigatório)*

- **FR-001**: O Koda DEVE somar, por sessão, os tokens (entrada, saída, cache) e o custo informados pelo agente a cada turno, e guardar com a sessão.
- **FR-002**: O cabeçalho da conversa DEVE mostrar tokens e custo da sessão, com detalhe por tipo e modelo; custo de assinatura rotulado como "equivalente na API".
- **FR-003**: Quando o agente informar a janela de contexto, o Koda DEVE mostrar a porcentagem usada e destacar a partir de 80%, com sugestão de compactar.
- **FR-004**: Sem dados do agente, nada aparece (sem zeros falsos), e a ausência de custo é explicada.
- **FR-005**: Uma tela Uso DEVE mostrar totais por agente, projeto e dia (7/30 dias) e as sessões que mais gastaram.
- **FR-006**: A comparação DEVE mostrar o gasto por participante e o total.

### Entidades principais

- **Gasto da sessão**: tokens de entrada, saída, cache lido, cache criado, raciocínio; custo e moeda; contexto usado e janela; por modelo; atualizado em.
- **Registro diário**: dia, agente, projeto, tokens, custo (para a tela Uso).

## Critérios de sucesso *(obrigatório)*

- **SC-001**: O total de uma sessão do Claude bate com a soma dos custos informados pelo Claude em cada turno (diferença zero).
- **SC-002**: A pessoa sabe, sem sair da conversa, quanto a sessão gastou e quanto contexto resta.
- **SC-003**: Em 2 cliques a pessoa vê qual agente/projeto mais gastou na semana.

## Premissas

- O Koda não mantém tabela de preços: custo só aparece quando o agente informa (evita números errados quando os preços mudam).
- Os dados ficam só no computador da pessoa.
