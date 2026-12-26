# 023 · Temas e cores

**Branch**: `023-temas` · **Status**: aprovada pelo dono em 2026-12-25 · **Versão**: a definir no lançamento

Pedido do dono: tema claro e escuro, cor de destaque que mude o app inteiro e mais liberdade para cada
pessoa escolher as cores.

## Como é hoje (0.3.1011, conferido no código em 2026-12-25)

Em Configurações → Aparência há só a cor de destaque, com quatro opções: Limão, Menta, Âmbar e Lilás.

| Onde | O que acontece ao trocar a cor |
|---|---|
| Botões principais e parte dos indicadores | mudam |
| Bordas, seleções e fundos suaves | parte continua verde: o verde está escrito direto em 50 pontos do estilo |
| Rosto do Koda | sempre verde |
| Terminal | o cursor só muda em terminal novo; seleção e verde-claro são fixos |
| Painel e bolha flutuantes | só mudam quando são abertos de novo |
| Página do celular | sempre verde |

Não existe tema claro. Além das cores principais, há muitos tons escuros fixos (menus, código, avisos e
cores do realce de código) que ficariam ilegíveis num fundo claro.

## Histórias e cenários

### 1. A cor escolhida vale no app inteiro (P1)
1. Ao trocar a cor, tudo que hoje é verde da marca muda na hora: botões, bordas, seleção, foco,
   indicadores, rosto do Koda, terminais abertos, painel e bolha.
2. Cores com significado não mudam: âmbar de permissão, vermelho de erro e de **Sem travas**, verde e
   vermelho das alterações, cor de cada agente e cor dada a cada sessão.
3. O rosto do Koda com erro continua vermelho.

Teste: escolher Lilás com um terminal e o painel abertos e não achar verde da marca em nenhuma tela.

### 2. Escolher qualquer cor (P1)
1. A pessoa escolhe entre cores prontas ou cria a sua, num seletor do próprio Koda ou digitando o código
   (`#7fe0b8`).
2. A mudança aparece enquanto ela escolhe. Cancelar volta para a cor anterior.
3. O texto sobre a cor fica escuro ou claro sozinho, o que der para ler melhor.
4. Se a cor quase sumir no fundo, o Koda usa um tom ajustado em textos e bordas e avisa. A cor escolhida
   continua guardada.
5. Um código inválido não é aplicado e mostra o motivo.

Teste: escolher amarelo-claro, azul-escuro, preto e branco; os botões continuam legíveis em todos.

### 3. Tema claro, escuro ou do sistema (P1)
1. Em Aparência há três opções: **Escuro**, **Claro** e **Igual ao sistema**.
2. A troca é na hora, sem reiniciar e sem perder conversa, rascunho nem o que está no terminal.
3. Em **Igual ao sistema**, o Koda acompanha quando o sistema muda.
4. O tema vale em todas as telas, no código, nas alterações, no terminal, no painel e na bolha.
5. Ao abrir no tema claro, a janela não pisca escura.

Teste: percorrer todas as telas no claro, com um pedido de permissão, um erro e um arquivo alterado.

### 4. Escolher o tom do fundo (P2)
1. Cada tema tem três tons prontos. Escuro: **Grafite** (o atual), **Preto** e **Azulado**. Claro:
   **Branco**, **Cinza** e **Creme**.
2. O Koda lembra o tom do claro e o do escuro separadamente.
3. **Voltar ao padrão** traz de volta escuro, Grafite e Limão.

Teste: escolher Preto e Creme, alternar entre escuro e claro e ver cada um voltar com o seu tom.

### 5. Celular com a mesma aparência (P2)
A página do celular usa a cor e o tema escolhidos no computador. Em **Igual ao sistema**, segue o tema do
próprio celular.

Teste: trocar a cor no computador, recarregar a página no celular e ver a cor nova.

### Casos de borda
- Quem já usa Menta, Âmbar ou Lilás continua com a sua cor depois de atualizar.
- Destaque vermelho ou âmbar: erro, permissão e **Sem travas** ainda se distinguem por ícone e texto.
- Configuração guardada estragada ou de outra versão: o Koda abre no padrão, sem travar.
- Sistema que não informa se está claro ou escuro: em **Igual ao sistema** vale o claro, porque o GNOME não
  anuncia nada quando está no claro. O padrão continua sendo **Escuro**.
- Programas do terminal que usam cores próprias: o Koda não mexe nelas.

## Requisitos

- **FR-001**: A cor de destaque DEVE valer em toda a interface, sem verde da marca fixo fora do padrão e
  do logo.
- **FR-002**: A troca de cor, tema ou tom DEVE valer na hora em todas as janelas e terminais abertos.
- **FR-003**: Cores com significado NÃO DEVEM seguir o destaque, e DEVEM ter versão legível no tema claro.
- **FR-004**: A pessoa DEVE poder usar qualquer cor, por seletor próprio do Koda ou por código.
- **FR-005**: Texto DEVE ter contraste de pelo menos 4,5:1; ícones e marcas de foco e seleção, 3:1. Vale
  para todos os temas, tons e cores de destaque. Exceção: no Grafite, os textos de apoio e os comentários
  de código ficam como hoje (cerca de 3:1), por causa do FR-008.
- **FR-006**: O Koda DEVE oferecer escuro, claro e igual ao sistema.
- **FR-007**: As escolhas DEVEM ficar guardadas no computador e sobreviver a atualizações.
- **FR-008**: Sem mexer em nada, a pessoa DEVE ver o Koda igual ao de hoje.
- **FR-009**: DEVE haver um botão para voltar ao padrão.
- **FR-010**: O seletor DEVE funcionar pelo teclado e caber numa janela de 480 px.
- **FR-011**: Nenhuma dependência nova.

## Mudança na constituição

O princípio IV fixa grafite com verde-limão e proíbe laranja e o que lembre o Claude. Com cor livre e tema
claro, ele passa a valer para o **padrão** e para o que o Koda oferece pronto: a pessoa pode escolher
outra cor, até laranja, mas o Koda não a sugere. Continuam proibidos neon, degradês, brilhos, ícones
coloridos e listas nativas. Como o princípio muda de sentido, a constituição vai para a **2.0.0**, no
PR 1. Aprovar esta spec aprova essa mudança.

## Como saber que deu certo

- **SC-001**: Com outra cor escolhida, capturas de todas as telas não mostram verde da marca, fora o logo.
- **SC-002**: Um teste automático confere o contraste do FR-005 nos seis tons com as cores prontas e com
  cores extremas.
- **SC-003**: Capturas no padrão, antes e depois, são iguais, fora a tela de Aparência.
- **SC-004**: Trocar a aparência leva menos de 10 segundos a partir das Configurações abertas.

## Entrega

1. **PR 1**: cor em tudo, cor livre e constituição (histórias 1 e 2).
2. **PR 2**: claro, escuro e igual ao sistema (história 3).
3. **PR 3**: tons de fundo e celular (histórias 4 e 5).

## Fora desta versão

- Mudar cada cor da interface uma a uma, importar ou compartilhar temas.
- Trocar fonte ou tamanho do texto.
- Tema diferente por projeto ou por sessão.
- Ícone do app no sistema: continua verde, porque é fixado na instalação.

## Confirmado pelo dono

Sugestões aceitas com o merge da spec, em 2026-12-25.

1. **Rosto do Koda**: muda com a cor escolhida; o logo e o ícone do app continuam verdes.
2. **Liberdade**: qualquer cor de destaque, mas fundo só entre tons prontos, para nada ficar ilegível.
3. **Tema inicial**: escuro para todo mundo, em vez de igual ao sistema.
