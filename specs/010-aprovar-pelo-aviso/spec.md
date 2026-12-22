# Especificação: aprovar ou negar pelo aviso

**Branch da feature**: `010-aprovar-pelo-aviso`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: roteiro 2, item 5. Hoje, quando um agente pede permissão ("posso rodar `pnpm test`?"), o Koda avisa (spec 004), mas para responder é preciso abrir o Koda, achar a sessão e clicar. Com várias sessões rodando, quem está em outra janela perde tempo, e o agente fica parado esperando.

## Cenários de uso e testes *(obrigatório)*

### História 1: Botões no aviso (Prioridade: P1)

O aviso de permissão mostra o que o agente quer fazer (comando, arquivo ou ferramenta, como já descreve a spec 004) e os botões **Permitir** e **Negar**. Clicar responde direto, sem abrir o Koda; o agente continua. Clicar no corpo do aviso abre a sessão, como hoje.

**Por que P1**: é o pedido; corta a ida e volta até o app.

**Teste independente**: com o Koda minimizado, uma sessão pede para rodar `pnpm test`; no aviso, clicar **Permitir**: o comando roda e a conversa mostra "permitido pelo aviso".

**Cenários de aceitação**:

1. **Dado** um pedido de permissão com o Koda fora de foco, **então** o aviso traz o pedido (sessão, agente, comando) e os botões.
2. **Dado** que a pessoa clica **Negar**, **então** o agente recebe a negativa e a conversa registra "negado pelo aviso".
3. **Dado** que o pedido já foi respondido no app (ou expirou), **então** clicar no botão não faz nada além de abrir a sessão, sem responder em dobro.
4. **Dado** várias sessões pedindo ao mesmo tempo, **então** cada pedido tem seu aviso com seus botões (o agrupamento da spec 004 não junta pedidos de permissão diferentes).
5. **Dado** um sistema sem suporte a botões no aviso, **então** o aviso funciona como hoje (abre a sessão) e nada quebra.

---

### História 2: Pedidos arriscados não saem pelo aviso (Prioridade: P1)

Alguns pedidos merecem olhar com calma: apagar arquivos (`rm -rf`), forçar push, `git reset --hard`, mexer fora da pasta do projeto, comandos com `sudo`. Para esses o aviso **não traz o botão Permitir**: só **Negar** e o clique para abrir a sessão, com o texto "Pedido arriscado: abra para decidir".

**Teste independente**: o agente pede `rm -rf build && git push --force`: o aviso aparece sem "Permitir".

---

### História 3: Fila de pedidos dentro do Koda (Prioridade: P2)

Quando há pedidos esperando em várias sessões, um indicador no topo da barra lateral mostra "3 pedidos esperando"; ao clicar, abre uma lista com cada pedido (sessão, comando) e os botões Permitir / Sempre / Negar, sem precisar entrar em cada conversa. Atalho de teclado para responder o primeiro da fila.

**Teste independente**: três sessões pedindo; abrir a lista, permitir dois e negar um sem sair da conversa atual.

### Casos de borda

- O pedido chega com o Koda em foco na mesma sessão: não há aviso (como hoje); com o Koda em foco em outra sessão, o indicador da fila basta.
- O botão "Sempre" (permitir para o resto da sessão) fica só dentro do Koda, nunca no aviso: é uma decisão maior.
- Sessão em máquina remota: a resposta vai pelo mesmo caminho do clique no app.
- O aviso some sozinho (tempo do sistema): o pedido continua na fila do Koda.

## Requisitos *(obrigatório)*

- **FR-001**: O aviso de pedido de permissão DEVE ter os botões Permitir e Negar quando o sistema suportar botões (Linux e Windows), respondendo sem abrir o Koda.
- **FR-002**: A conversa DEVE registrar quando a resposta veio do aviso.
- **FR-003**: Um botão de um pedido já respondido ou expirado NÃO DEVE responder de novo.
- **FR-004**: Pedidos arriscados (lista fixa e testada: apagar recursivo, push forçado, reset/clean destrutivos, `sudo`, escrita fora do projeto) NÃO DEVEM ter Permitir no aviso.
- **FR-005**: Pedidos de permissão NÃO DEVEM ser agrupados entre si nos avisos.
- **FR-006**: Sem suporte a botões, o aviso DEVE funcionar como hoje.
- **FR-007**: O Koda DEVE mostrar quantos pedidos esperam e permitir responder cada um numa lista, sem entrar na sessão.

### Entidades principais

- **Pedido pendente**: sessão, id do pedido, descrição, se é arriscado, quando chegou.

## Critérios de sucesso *(obrigatório)*

- **SC-001**: Responder um pedido com o Koda em segundo plano leva 1 clique.
- **SC-002**: Nenhum pedido arriscado da lista pode ser permitido sem abrir o Koda.

## Premissas

- No macOS os botões ficam para depois (o Koda é testado em Linux e Windows).
- Os botões usam o sistema de avisos de cada sistema (no Linux, o mesmo canal que o Koda já usa para o número no ícone).
