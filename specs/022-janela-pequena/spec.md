# 022 · Koda em janela pequena

**Branch**: `022-janela-pequena` · **Status**: rascunho, aguardando o dono · **Versão**: 0.4.0

Pedido do dono: o Koda nem sempre é usado em tela cheia; arrumar o comportamento em janela menor.

## Como é hoje (0.3.1007, medido em 2026-12-25)

A barra lateral ocupa sempre 290 px e o painel de alterações pede no mínimo 360 px. Quem encolhe é a conversa.

| Janela | O que acontece |
|---|---|
| 1080 px (monitor em pé do dono), alterações abertas | textos dos botões de modelo e modo cortados |
| 960 px (meia tela), alterações abertas | botões da caixa de mensagem por cima uns dos outros |
| 860 px (mínimo atual), alterações abertas | cerca de 200 px de conversa; o enviar cobre outros botões |
| 640 px (forçado), alterações abertas | a conversa some |
| 520 px de altura, terminal aberto | uma linha de conversa visível |
| 860 px, Configurações | textos com uma ou duas palavras por linha |
| Qualquer uma, branch de nome longo | nome do projeto cortado ("loja…") para mostrar a branch |

## Histórias e cenários

### 1. Conversar em janela estreita (P1)
1. Um botão e **Ctrl+B** (**Cmd+B** no macOS) recolhem ou mostram a barra lateral, em qualquer largura.
2. Em janela larga, a barra fica ao lado da conversa e o Koda lembra se ela estava aberta ou recolhida.
3. Em janela estreita, a barra começa recolhida e abre como gaveta, por cima da conversa. Escolher uma
   sessão, clicar fora ou apertar Esc fecha a gaveta.
4. Com a barra recolhida, o botão mostra quantas sessões esperam a pessoa e se há atualização do Koda.

Teste: com 480 px de largura, trocar de sessão, ler a resposta e mandar uma mensagem.

### 2. Usar a caixa de mensagem em qualquer largura (P1)
1. Com pouco espaço, os botões de agente, modelo e modo viram ícones; o nome aparece ao passar o mouse.
2. O modo **Sem travas** continua reconhecível pela cor, mesmo só com o ícone.
3. Enviar e parar ficam sempre visíveis e clicáveis.

Teste: em 480 px, nenhum botão da caixa fica cortado nem por cima de outro.

### 3. Rever as alterações sem perder a conversa (P1)
1. Se couberem os dois, o painel de alterações fica ao lado da conversa, como hoje.
2. Se não couberem, ele abre por cima e ocupa toda a área da conversa. O botão de fechar ou Esc volta para ela.
3. Aumentar a janela devolve o painel para o lado, com o mesmo arquivo aberto e o comentário que estava
   sendo escrito.

Teste: abrir as alterações em 860 px, comentar uma linha, aumentar a janela e conferir que nada se perdeu.

### 4. Terminal em janela baixa (P1)
1. O terminal ocupa no máximo metade da altura da área da conversa.
2. A altura escolhida pela pessoa fica guardada e volta quando a janela cresce.

Teste: em 520 px de altura, com o terminal aberto, ainda dá para ler a última mensagem e escrever.

### 5. As outras telas (P2)
1. **Configurações e Extensões**: o menu lateral vira uma fileira no topo e cada opção fica com o texto
   acima do controle.
2. **Specs**: a lista e o documento aparecem um de cada vez, com um botão para voltar.
3. **Comparar**: um agente por vez, com abas para trocar.
4. **Uso, Agentes e janelas de diálogo**: cabem na largura, com rolagem só para baixo.

Teste: abrir cada tela em 480 px sem texto cortado nem rolagem para os lados.

### 6. Janela menor (P2)
O tamanho mínimo passa de 860 × 520 para **480 × 480**.

### Casos de borda
- Monitor em pé, com 1080 px: com a barra e as alterações abertas, não pode espremer a caixa de mensagem.
- Mudar o tamanho no meio de uma resposta: não perde texto, rolagem, rascunho nem foco da caixa.
- Pedido de permissão com a gaveta ou as alterações por cima: a pessoa vê que há um pedido.
- Esc fecha só o que está por cima; não interrompe o agente junto.
- Ctrl+B com o foco no terminal vai para o programa do terminal (é o atalho do tmux).
- Tabela ou código largo numa mensagem: a rolagem fica dentro do bloco, não na janela.
- Zoom ou fonte maior do sistema: vale o espaço que sobra, não a largura em pixels do monitor.

## Requisitos

- **FR-001** O layout responde ao espaço disponível para cada área, na hora, sem reabrir o Koda.
- **FR-002** A conversa tem prioridade: nenhuma área ao lado a deixa com menos de 420 px. Sem esse espaço, a
  barra lateral vira gaveta e as alterações abrem por cima.
- **FR-003** A preferência de barra recolhida vale só para janela larga; abrir a gaveta não a muda.
- **FR-004** Toda ação disponível em tela cheia continua alcançável em 480 px, mesmo que em outro lugar. No
  cabeçalho da conversa, o que não couber vai para um menu "⋯".
- **FR-005** Botão que vira ícone mantém o nome para o mouse e para leitores de tela.
- **FR-006** Mudar de tamanho não reinicia agente, terminal nem conversa, e não fecha o que estava aberto.
- **FR-007** Na lista de projetos, o nome do projeto tem prioridade e a branch é cortada primeiro.
- **FR-008** Nada de rolagem horizontal da janela em nenhuma tela, a partir de 480 px.
- **FR-009** Visual da constituição: sem cores novas; animação curta, desligada para quem pede menos movimento.
- **FR-010** Sem dependência nova.

## Como saber que deu certo
- Em 480, 640, 860, 960, 1080 e 1280 px, com e sem alterações e terminal, nenhuma captura mostra botão
  cortado, sobreposto ou texto espremido com menos de três palavras por linha.
- Em 860 px, com as alterações pedidas, a pessoa lê o diff em pelo menos 420 px.
- Em 480 × 480, dá para trocar de sessão, aprovar um pedido e responder só com o que está na tela.
- Em 1280 px ou mais, as únicas diferenças são o botão de recolher e o nome completo do projeto.

## Entrega em dois PRs
1. Histórias 1 a 4 e FR-007: o uso do dia a dia.
2. Histórias 5 e 6. O mínimo da janela só diminui depois que todas as telas couberem.

## Fora desta versão
- Arrastar a borda da barra lateral ou das alterações para mudar a largura.
- Mudanças na página do celular e nas janelas flutuantes.
- Escolher tamanho de letra ou modo compacto.

## A confirmar com o dono
1. **Tamanho mínimo**: 480 × 480 (proposto). Menor que isso exigiria um layout de celular dentro do app.
2. **Alterações em janela estreita**: por cima da conversa inteira (proposto), ou só parte dela, deixando uma
   faixa visível.
3. **Atalho da barra lateral**: Ctrl+B (proposto), o mesmo do VS Code.
