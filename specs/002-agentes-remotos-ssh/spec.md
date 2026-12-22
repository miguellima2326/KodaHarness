# Especificação: agentes em outra máquina (SSH)

**Branch da feature**: `002-agentes-remotos-ssh`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: "Rodar agentes no PC da RTX 3060 via SSH": usar o Koda no notebook, mas com o agente trabalhando (e o código morando) em outra máquina da rede.

## Cenários de uso e testes *(obrigatório)*

### História 1: Cadastrar uma máquina remota (Prioridade: P1)

A pessoa cadastra uma máquina uma única vez: um nome amigável ("PC 3060") e o endereço de acesso que ela já usa no terminal (ex.: `miguel-devel@192.168.1.7`, ou um apelido já configurado no SSH dela). O Koda testa a conexão e mostra quais agentes estão instalados lá.

**Por que P1**: sem isso nada mais funciona; é também onde a pessoa descobre o que falta instalar na outra máquina.

**Teste independente**: cadastrar a máquina e clicar em "Testar": o Koda diz "conectado" e lista os agentes encontrados (ex.: Claude ✓, OpenCode ✗).

**Cenários de aceitação**:

1. **Dado** que a pessoa já acessa a máquina por SSH sem digitar senha (chave), **quando** cadastra o endereço e testa, **então** o Koda mostra "conectado", o sistema da máquina e os agentes instalados.
2. **Dado** um endereço errado ou a máquina desligada, **quando** testa, **então** o Koda explica em português o que aconteceu ("máquina não respondeu", "chave recusada", "nome não encontrado") em até 10 segundos.
3. **Dado** que a máquina pede senha (sem chave configurada), **então** o Koda avisa que precisa de acesso por chave e mostra o comando para configurar, sem pedir nem guardar a senha.

---

### História 2: Abrir uma sessão de agente na máquina remota (Prioridade: P1)

Na tela de Nova sessão, a pessoa escolhe **onde** rodar ("Este computador" ou uma máquina cadastrada), escolhe a pasta **na máquina remota** e o agente. A conversa funciona igual a uma sessão local: mensagens, respostas em tempo real, ferramentas, pedidos de permissão, parar.

**Por que P1**: é o objetivo da feature: usar a máquina mais forte (ou onde o código está) sem sair do Koda.

**Teste independente**: criar uma sessão com o Claude na máquina remota, pedir "liste os arquivos desta pasta"; a resposta lista os arquivos da pasta remota.

**Cenários de aceitação**:

1. **Dado** uma máquina cadastrada e conectável, **quando** a pessoa cria uma sessão nela, **então** a sessão aparece na barra lateral com a indicação da máquina (ex.: "PC 3060") e conversa normalmente.
2. **Dado** a escolha da pasta, **quando** a pessoa navega, **então** vê as pastas da máquina remota (não as locais), começando pela pasta pessoal dela lá, e o Koda lembra a última pasta usada em cada máquina.
3. **Dado** que o agente escolhido não está instalado na máquina remota, **então** a opção aparece indisponível com a explicação, como já acontece com agentes locais.
4. **Dado** uma sessão remota, **quando** a pessoa clica em parar ou fecha o Koda, **então** o processo do agente na máquina remota também termina (nada fica rodando esquecido lá).
5. **Dado** uma sessão remota encerrada, **quando** a pessoa a reabre, **então** o histórico aparece e ela pode continuar a conversa, como numa sessão local.

---

### História 3: Terminal e alterações da sessão remota (Prioridade: P2)

Numa sessão remota, o terminal embutido abre **na máquina remota**, na pasta da sessão, e o painel de alterações mostra o diff, os comentários, o commit e o "Abrir PR" dos arquivos de lá.

**Por que P2**: sem isso, a sessão remota fica "pela metade": a pessoa teria que abrir outro terminal para rodar comandos ou revisar o que o agente fez.

**Teste independente**: numa sessão remota, abrir o terminal e rodar `hostname` (mostra o nome da máquina remota); pedir ao agente para alterar um arquivo e ver o diff no painel.

**Cenários de aceitação**:

1. **Dado** uma sessão remota, **quando** a pessoa abre o terminal, **então** ele roda na máquina remota, na pasta da sessão.
2. **Dado** que o agente alterou arquivos lá, **quando** a pessoa abre o painel de alterações, **então** vê os arquivos e diffs da máquina remota e pode comentar linhas, fazer commit e abrir PR (usando o git e o login do GitHub **da máquina remota**).
3. **Dado** que a pasta remota é um repositório, **então** a opção "Isolar num worktree" funciona do mesmo jeito, criando o worktree na máquina remota.

---

### Casos de borda

- A conexão cai no meio de uma resposta (Wi-Fi, notebook suspenso): a sessão mostra "conexão perdida com PC 3060" e oferece **reconectar**, que retoma a conversa do ponto salvo pelo agente; nenhuma mensagem já recebida some da tela.
- A máquina está desligada ao abrir uma sessão antiga dela: a sessão abre só para leitura do histórico salvo no Koda, com aviso de que a máquina não responde.
- A máquina cadastrada é removida: as sessões antigas dela continuam visíveis como histórico, mas não podem mais ser retomadas.
- A pessoa tem várias máquinas: cada uma aparece com o próprio nome; sessões de máquinas diferentes rodam ao mesmo tempo sem interferir.
- O primeiro acesso a uma máquina nova pede para confirmar a identidade dela (impressão digital): o Koda mostra a impressão digital e só segue se a pessoa confirmar.
- O agente remoto pede permissão para uma ferramenta: o pedido aparece igual ao local.
- A máquina remota é Windows ou macOS: fora do escopo desta versão (ver Premissas); o teste de conexão avisa se o sistema não for suportado.

## Requisitos *(obrigatório)*

### Requisitos funcionais

- **FR-001**: As Configurações DEVEM ter uma seção **Máquinas** para cadastrar, editar, testar e remover máquinas remotas (nome amigável + endereço de acesso).
- **FR-002**: O teste de conexão DEVE informar, em até 10 segundos, se conectou, o sistema da máquina e quais agentes suportados estão instalados nela.
- **FR-003**: O Koda DEVE usar o acesso por chave que a pessoa já tem configurado (incluindo apelidos e opções do arquivo de configuração do SSH dela); NUNCA DEVE pedir, guardar ou transmitir senhas.
- **FR-004**: Na primeira conexão a uma máquina com identidade desconhecida, o Koda DEVE mostrar a impressão digital e pedir confirmação; se a identidade mudar depois, DEVE recusar a conexão e avisar.
- **FR-005**: A tela de Nova sessão DEVE permitir escolher onde rodar (este computador ou uma máquina cadastrada); a escolha padrão é a última usada.
- **FR-006**: Ao escolher uma máquina remota, o seletor de pasta DEVE navegar nas pastas dela, e o Koda DEVE lembrar a última pasta usada por máquina.
- **FR-007**: Uma sessão remota DEVE oferecer as mesmas funções de conversa de uma sessão local: envio de mensagens, respostas em tempo real, ferramentas, pedidos de permissão, troca de modelo/modo, parar e retomar.
- **FR-008**: Sessões remotas DEVEM indicar a máquina na barra lateral e no cabeçalho da conversa.
- **FR-009**: Parar a sessão ou fechar o Koda DEVE encerrar o processo do agente na máquina remota.
- **FR-010**: Se a conexão cair, a sessão DEVE avisar e oferecer reconectar, retomando a conversa a partir do último ponto salvo pelo agente.
- **FR-011**: O terminal embutido de uma sessão remota DEVE rodar na máquina remota, na pasta da sessão.
- **FR-012**: O painel de alterações (diff, comentários, commit, worktree, Abrir PR) DEVE operar sobre os arquivos e o git da máquina remota.
- **FR-013**: Quando um agente não estiver instalado na máquina remota, o Koda DEVE mostrar isso na escolha do agente e dizer como instalar lá.
- **FR-014**: O Koda NÃO DEVE copiar o código da máquina remota para o computador local nem o contrário; tudo é lido e alterado lá.
- **FR-015**: O cadastro de máquinas e as sessões remotas DEVEM funcionar com o Koda rodando em Linux, Windows e macOS.

### Entidades principais

- **Máquina**: nome amigável, endereço de acesso (usuário@host ou apelido do SSH), sistema detectado, agentes encontrados e quando foi testada por último.
- **Sessão remota**: uma sessão comum que, além do agente e da pasta, guarda a máquina onde roda; a pasta é um caminho da máquina remota.
- **Última pasta por máquina**: preferência usada pelo seletor de pasta.

## Critérios de sucesso *(obrigatório)*

### Resultados mensuráveis

- **SC-001**: Partindo de uma máquina já acessível por chave, a pessoa cadastra a máquina e abre a primeira sessão remota em menos de 2 minutos, sem abrir outro terminal.
- **SC-002**: Numa rede local, a primeira resposta do agente remoto começa a aparecer em no máximo 2 segundos a mais do que a mesma sessão rodando localmente.
- **SC-003**: Em 100% das paradas (botão parar ou fechar o Koda), não sobra processo do agente rodando na máquina remota.
- **SC-004**: Depois de uma queda de conexão, a pessoa retoma a conversa com um clique e sem perder nenhuma mensagem já exibida.
- **SC-005**: Nenhuma senha é pedida, guardada ou enviada pelo Koda em nenhum fluxo.

## Premissas

- A máquina remota roda **Linux** (caso do PC da 3060, com Arch). macOS e Windows como máquina remota ficam para depois; o computador onde o Koda roda pode ser qualquer um dos três.
- A pessoa já consegue entrar na máquina por SSH com chave (sem senha), e os agentes que vai usar já estão instalados e logados **na máquina remota** (instalar e logar remotamente fica para o item 4, a tela de onboarding).
- Se a conexão cair, o agente remoto é encerrado e a retomada usa o histórico que o próprio agente guarda (como o "continuar conversa" que já existe). Manter o agente rodando sozinho na máquina remota com o notebook desligado fica fora desta versão.
- Para o painel de alterações e o "Abrir PR", valem o git e o login do GitHub configurados **na máquina remota**.
- Acesso fora da rede local (ex.: pela VPN da pessoa) funciona desde que o endereço cadastrado seja alcançável; o Koda não configura VPN.
