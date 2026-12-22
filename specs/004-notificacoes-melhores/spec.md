# Especificação: notificações melhores

**Branch da feature**: `004-notificacoes-melhores`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: item 5 do roteiro, "notificações melhores". Com várias sessões rodando ao mesmo tempo, o Koda é usado principalmente em segundo plano: a pessoa manda a tarefa, vai fazer outra coisa e precisa saber **quem terminou, quem está esperando por ela e o que cada um quer**, sem ficar olhando a janela.

**Como é hoje**: um único liga/desliga nas Configurações; o aviso diz só "Pronto", "Terminou com erro" ou "Permissão pedida" e o título da sessão; uma pergunta do agente aparece como "Permissão pedida: AskUserQuestion"; clicar no aviso não leva à sessão; não há som nem contador; a queda de conexão com uma máquina remota não avisa.

## Cenários de uso e testes *(obrigatório)*

### História 1: O aviso diz o que aconteceu e leva até a sessão (Prioridade: P1)

Cada aviso mostra **qual agente, em qual projeto e o que ele quer**, em português claro: "Claude · cockpit: quer rodar `pnpm test`", "Codex · api: terminou — *Corrigi o teste e rodei de novo, tudo passando.*", "OpenCode · site: tem uma pergunta — *Qual banco usar?*". **Clicar no aviso** traz o Koda para frente já na sessão certa.

**Por que P1**: é a razão de existir do aviso. Hoje a pessoa recebe "Pronto" e precisa abrir o app e procurar qual das sessões foi.

**Teste independente**: com duas sessões rodando e o Koda minimizado, quando uma termina, o aviso mostra agente, projeto e o começo da resposta; clicar nele abre o Koda nessa sessão.

**Cenários de aceitação**:

1. **Dado** que uma sessão termina com sucesso, **então** o aviso mostra agente, projeto e o começo da última resposta (curto, sem formatação).
2. **Dado** que o agente pede permissão, **então** o aviso diz em linguagem simples o que ele quer fazer (o comando, ou "editar `arquivo`"), não o nome interno da ferramenta.
3. **Dado** que o agente faz uma pergunta para a pessoa, **então** o aviso diz "tem uma pergunta" e mostra a pergunta.
4. **Dado** que a sessão termina com erro, **então** o aviso diz que deu erro e mostra o começo da mensagem de erro.
5. **Dado** que a conexão com a máquina remota cai durante uma sessão, **então** chega um aviso dizendo qual máquina e qual sessão.
6. **Dado** qualquer aviso, **quando** a pessoa clica nele, **então** a janela do Koda aparece em primeiro plano e a sessão do aviso fica selecionada.

---

### História 2: Escolher do que ser avisado (Prioridade: P2)

Nas Configurações, em vez de um único liga/desliga, a pessoa escolhe **quais eventos** avisam (terminou, pediu permissão, fez uma pergunta, deu erro, conexão caiu), se toca **som**, e pode pedir para **não avisar tarefas rápidas** (por exemplo, menos de 30 segundos), que ela provavelmente acompanhou.

**Por que P2**: com muitas sessões, avisar tudo vira barulho e a pessoa acaba desligando de vez. Permissão e pergunta (a sessão parada esperando) importam mais que "terminou".

**Teste independente**: desligar "terminou" e deixar "pediu permissão"; uma sessão que termina não avisa, uma que pede permissão avisa.

**Cenários de aceitação**:

1. **Dado** um tipo de evento desligado, **então** ele não gera aviso nem som (o destaque na barra lateral continua).
2. **Dado** o som ligado, **então** cada aviso toca um som curto; avisos de "esperando você" (permissão, pergunta) usam um som diferente de "terminou".
3. **Dado** "não avisar tarefas rápidas" ligado, **quando** uma tarefa termina antes do tempo escolhido, **então** não há aviso de "terminou" (permissões e perguntas continuam avisando sempre).
4. **Dado** um botão "Testar aviso", **então** a pessoa vê e ouve um exemplo e descobre na hora se o sistema está bloqueando os avisos do Koda.

---

### História 3: Ver de longe quantas sessões esperam por você (Prioridade: P3)

O ícone do Koda na barra de tarefas mostra **um número com quantas sessões estão esperando a pessoa** (permissão ou pergunta pendente, ou resposta nova não lida), e o título da janela também ("(2) Koda"). Na barra lateral, as sessões esperando por uma decisão ficam marcadas de forma diferente das que só têm resposta nova.

**Por que P3**: complementa os avisos, que somem; o número fica até a pessoa resolver.

**Teste independente**: duas sessões pedem permissão com o Koda em segundo plano; o ícone mostra 2; ao responder uma, mostra 1.

**Cenários de aceitação**:

1. **Dado** sessões esperando a pessoa, **então** o número aparece no ícone da barra de tarefas (onde o sistema permite) e no título da janela.
2. **Dado** que a pessoa responde ou abre a sessão, **então** o número diminui na hora; sem nada pendente, o número some.
3. **Dado** a barra lateral, **então** uma sessão esperando decisão (permissão/pergunta) tem uma marca própria, diferente de "resposta nova".

---

### Casos de borda

- Várias sessões terminam quase juntas: os avisos não se atropelam; se vierem muitos em poucos segundos, o Koda junta num só ("3 sessões terminaram") e o clique abre a primeira.
- A pessoa está olhando a própria sessão com o Koda em foco: não há aviso dela (como hoje); avisos de outras sessões continuam.
- O sistema bloqueou as notificações do Koda: o "Testar aviso" diz isso e como liberar; o número no ícone e o destaque na barra lateral continuam funcionando.
- A sessão do aviso foi fechada antes do clique: o clique só traz o Koda para frente.
- O sistema não aceita clique em avisos ou número no ícone: o resto funciona; a falta não gera erro.
- Texto da resposta muito longo ou com código: o aviso mostra só o começo, sem marcação, com no máximo duas linhas.
- O aviso nunca mostra conteúdo de variáveis de ambiente, chaves ou senhas além do que o próprio agente escreveu na resposta.

## Requisitos *(obrigatório)*

### Requisitos funcionais

- **FR-001**: Todo aviso DEVE identificar o agente e o projeto (ou o nome da sessão) e o tipo do evento em português.
- **FR-002**: O aviso de "terminou" DEVE trazer o começo da última resposta, sem formatação, limitado a duas linhas.
- **FR-003**: O aviso de permissão DEVE descrever a ação em linguagem simples (comando, arquivo a editar, endereço a acessar), para todos os agentes.
- **FR-004**: Perguntas do agente para a pessoa DEVEM gerar um aviso próprio ("tem uma pergunta"), com a pergunta, e não um aviso de permissão.
- **FR-005**: A queda de conexão com uma máquina remota durante uma sessão DEVE gerar aviso.
- **FR-006**: Clicar no aviso DEVE trazer o Koda para frente com a sessão do aviso selecionada, no Linux, Windows e macOS onde o sistema permitir.
- **FR-007**: As Configurações DEVEM permitir ligar e desligar cada tipo de evento separadamente, e o som.
- **FR-008**: DEVE existir a opção de não avisar "terminou" para tarefas mais curtas que um tempo escolhido; permissões e perguntas sempre avisam quando ligadas.
- **FR-009**: Avisos em rajada DEVEM ser agrupados num só.
- **FR-010**: DEVE existir um "Testar aviso" que mostra um exemplo e informa se o sistema está bloqueando.
- **FR-011**: O número de sessões esperando a pessoa DEVE aparecer no ícone da barra de tarefas (onde o sistema permitir) e no título da janela, atualizado na hora.
- **FR-012**: A barra lateral DEVE distinguir "esperando decisão" de "resposta nova".
- **FR-013**: As preferências atuais DEVEM ser preservadas: quem desligou as notificações continua sem avisos depois da atualização.

### Entidades principais

- **Evento de aviso**: sessão, agente, projeto, tipo (terminou, permissão, pergunta, erro, conexão caiu), texto curto e quando aconteceu.
- **Preferências de aviso**: tipos ligados, som, tempo mínimo para "terminou".
- **Pendência**: sessão que espera a pessoa (decisão ou resposta não lida); a soma vira o número no ícone.

## Critérios de sucesso *(obrigatório)*

### Resultados mensuráveis

- **SC-001**: Pelo aviso, a pessoa sabe qual sessão é e o que ela quer sem abrir o Koda, em 100% dos tipos de evento e nos quatro agentes.
- **SC-002**: Do clique no aviso até a sessão aberta na tela: menos de 1 segundo.
- **SC-003**: Com 5 sessões terminando no mesmo minuto, chegam no máximo 2 avisos.
- **SC-004**: Nenhuma sessão fica esperando permissão sem que a pessoa tenha sido avisada (quando o tipo está ligado).

## Premissas

- Os avisos usam as notificações do próprio sistema (sem janela própria do Koda).
- O som é curto e embutido no app; não há escolha de arquivo de som nesta versão.
- O clique no aviso e o número no ícone dependem do sistema; onde não houver, o Koda segue sem eles.
- Avisos no celular, e-mail ou outros canais ficam fora desta spec.
