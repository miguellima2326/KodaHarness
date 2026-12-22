# Especificação: todos os agentes no mesmo nível, com primeiros passos guiados

**Branch da feature**: `003-agentes-por-igual`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: "Outros agentes no nível do Claude: MCP e comandos para OpenCode/agy, instalar e testar o Codex, e uma tela de onboarding para instalar os CLIs e fazer login." Combinado antes: o Koda continua usando o CLI oficial de cada agente, mas **instala e faz o login por você**, dentro do próprio app.

## Cenários de uso e testes *(obrigatório)*

### História 1: Deixar um agente pronto para uso sem sair do Koda (Prioridade: P1)

Uma tela **Agentes prontos?** mostra os quatro agentes (Claude, Codex, OpenCode, Antigravity) e a situação de cada um: *não instalado*, *instalado, falta entrar* ou *pronto*. Para cada pendência há um botão: **Instalar** roda o instalador oficial e **Entrar** roda o login oficial, os dois num terminal dentro do Koda, onde a pessoa acompanha e responde ao que o instalador ou o login pedir (abrir o navegador, escolher a conta, colar um código). Ao terminar, a situação se atualiza sozinha.

**Por que P1**: hoje, quem instala o Koda e não tem os CLIs vê "não instalado" e precisa descobrir sozinho no terminal o que fazer. É a maior barreira para alguém novo.

**Teste independente**: numa máquina sem o Codex, abrir a tela, clicar em Instalar e depois em Entrar; no fim, o Codex aparece como *pronto* e uma sessão com ele funciona.

**Cenários de aceitação**:

1. **Dado** que o Koda é aberto pela primeira vez e nenhum agente está pronto, **então** a tela Agentes prontos? abre sozinha; nas vezes seguintes, fica acessível pela barra lateral e pelas Configurações.
2. **Dado** um agente não instalado, **quando** a pessoa clica em Instalar, **então** um terminal embutido mostra o instalador oficial rodando, com o comando visível antes de começar, e a pessoa pode cancelar.
3. **Dado** um agente instalado mas sem login, **quando** a pessoa clica em Entrar, **então** o login oficial roda no terminal embutido; o Koda não vê nem guarda a senha ou a chave.
4. **Dado** o OpenCode, **então** o Entrar deixa a pessoa escolher o provedor dentro do próprio login do OpenCode (inclusive informar uma chave de API ou usar os modelos grátis); o Koda só abre o fluxo.
5. **Dado** que a instalação termina, **então** a situação do agente é verificada de novo e o agente é ativado nas Configurações se ainda não estiver.
6. **Dado** uma máquina remota cadastrada (spec 002), **quando** a pessoa escolhe essa máquina na tela, **então** Instalar e Entrar rodam lá (no terminal remoto), com a situação lida da máquina remota.

---

### História 2: Gerenciar servidores MCP de qualquer agente (Prioridade: P2)

Na tela de Extensões, a aba **MCP** passa a ter um seletor de agente. Para Claude, Codex, OpenCode e Antigravity a pessoa vê os servidores configurados (nome, destino e, quando o agente informa, se está conectado), adiciona um servidor novo (comando local ou endereço web) e remove um existente.

**Por que P2**: MCP é o que deixa um agente útil no dia a dia (banco de dados, navegador, Figma…). Hoje só o Claude tem isso no Koda.

**Teste independente**: na aba MCP, escolher OpenCode, adicionar um servidor de teste, ver na lista, removê-lo; repetir no Codex.

**Cenários de aceitação**:

1. **Dado** a aba MCP com o agente OpenCode escolhido, **então** aparecem os servidores que o próprio OpenCode lista no terminal.
2. **Dado** o formulário de novo servidor, **quando** a pessoa preenche nome e comando (ou endereço web) e confirma, **então** o servidor é gravado na configuração do próprio agente, pelo CLI dele, e aparece na lista.
3. **Dado** um servidor na lista, **quando** a pessoa remove e confirma, **então** ele some da configuração do agente.
4. **Dado** um agente que não oferece alguma dessas ações, **então** o botão correspondente não aparece, com uma explicação curta.
5. **Dado** que os plugins são um recurso só do Claude (e do Antigravity), **então** as abas de plugins continuam mostrando só os agentes que têm plugins.

---

### História 3: Comandos "/" em todos os agentes (Prioridade: P3)

No campo de mensagem, digitar "/" lista os comandos do agente da sessão (os embutidos e os criados pela pessoa) também para o Antigravity, como já acontece com Claude, Codex e OpenCode.

**Por que P3**: completa a paridade; o efeito é menor que o das outras duas histórias.

**Teste independente**: numa sessão do Antigravity, digitar "/" e ver a lista de comandos dele; escolher um e enviar.

**Cenários de aceitação**:

1. **Dado** uma sessão do Antigravity iniciada, **quando** a pessoa digita "/", **então** vê os comandos que o agente informou, com descrição quando houver.
2. **Dado** uma sessão nova, ainda não iniciada, **então** a lista usa os comandos lembrados da última sessão daquele agente.

---

### Casos de borda

- Sem internet durante a instalação: o terminal mostra o erro do instalador; a situação continua *não instalado*, e Instalar pode ser tentado de novo.
- O instalador oficial pede permissão de administrador: o Koda não pede senha; o terminal mostra o pedido e a pessoa decide ali (ou o Koda sugere o modo sem administrador quando o agente oferece um).
- O instalador depende de outra ferramenta ausente (ex.: Node.js para os agentes instalados pelo npm): a tela avisa antes, com o link oficial dessa ferramenta.
- A pessoa fecha o terminal no meio do login: a situação continua *falta entrar*; nada é gravado pela metade pelo Koda.
- O agente foi instalado por fora (terminal) com o Koda aberto: o botão "verificar de novo" atualiza a situação.
- Um servidor MCP com o mesmo nome já existe: o agente decide (substitui ou recusa); o Koda mostra a resposta dele.
- O login expira depois: a situação volta para *falta entrar* na próxima verificação.

## Requisitos *(obrigatório)*

### Requisitos funcionais

- **FR-001**: O Koda DEVE mostrar, para cada um dos quatro agentes, a situação *não instalado*, *falta entrar* ou *pronto*, verificada pelo próprio CLI do agente.
- **FR-002**: A tela Agentes prontos? DEVE abrir sozinha na primeira vez em que o Koda é aberto sem nenhum agente pronto, e ficar acessível pela barra lateral e pelas Configurações depois.
- **FR-003**: Instalar DEVE rodar o instalador oficial do agente (o mesmo indicado na documentação oficial, adequado ao sistema) num terminal embutido, mostrando o comando antes de rodar.
- **FR-004**: Entrar DEVE rodar o login oficial do agente no terminal embutido; o Koda NUNCA DEVE ler, guardar ou transmitir senhas, chaves de API ou tokens digitados ali.
- **FR-005**: Para o Codex, Instalar DEVE deixar pronto também o adaptador que o Koda usa para conversar com ele, num único passo para a pessoa.
- **FR-006**: Depois de Instalar ou Entrar, a situação DEVE ser verificada de novo automaticamente, e o agente ativado nas Configurações quando ficar pronto.
- **FR-007**: A tela DEVE permitir escolher a máquina (este computador ou uma máquina remota cadastrada) e operar nela.
- **FR-008**: A aba MCP das Extensões DEVE permitir escolher o agente e, para cada um, listar, adicionar e remover servidores MCP usando o CLI do próprio agente.
- **FR-009**: Adicionar servidor DEVE aceitar os dois tipos: comando local (com argumentos e variáveis de ambiente) e endereço web.
- **FR-010**: Ações que um agente não oferece DEVEM ficar ocultas, com uma explicação curta.
- **FR-011**: O campo de mensagem DEVE listar os comandos "/" do Antigravity como já faz para os outros agentes.
- **FR-012**: Tudo DEVE funcionar no Linux, Windows e macOS, com o instalador oficial de cada sistema.
- **FR-013** *(pedido durante a implementação)*: O seletor de modelo do Claude DEVE mostrar as versões que o CLI oferece (lista do `initialize`), não só os apelidos.
- **FR-014** *(pedido durante a implementação)*: Servidores MCP que pedem login DEVEM ter um botão **Entrar** que abre o login oficial do agente no terminal embutido (`codex mcp login`, `opencode mcp auth`, `/mcp` no Claude).

### Entidades principais

- **Situação do agente**: agente, máquina, estado (*não instalado*, *falta entrar*, *pronto*), versão encontrada e quando foi verificada.
- **Receita de instalação/login**: por agente e por sistema, o comando oficial de instalação, o comando de login e o comando que verifica o login; dependências (ex.: Node.js).
- **Servidor MCP**: agente, nome, tipo (comando local ou endereço web), comando/argumentos/variáveis ou endereço, e estado quando o agente informa.

## Critérios de sucesso *(obrigatório)*

### Resultados mensuráveis

- **SC-001**: Uma pessoa sem nenhum CLI instalado deixa pelo menos um agente pronto e manda a primeira mensagem em menos de 5 minutos, sem abrir outro programa além do navegador do login.
- **SC-002**: Os quatro agentes oferecem as mesmas três coisas no Koda: situação clara, MCP gerenciável e comandos "/".
- **SC-003**: Nenhuma senha, chave ou token passa a ser guardado pelo Koda em nenhum fluxo.
- **SC-004**: O Codex vai de "não instalado" a uma sessão funcionando sem nenhum comando digitado pela pessoa.

## Premissas

- Os instaladores e logins oficiais continuam sendo os de linha de comando de cada fornecedor; se um deles mudar, só a receita muda.
- Agentes distribuídos pelo npm precisam do Node.js; o Koda não instala o Node.js, só avisa e mostra o link oficial.
- Instalar em pastas do usuário (sem administrador) é o padrão quando o fornecedor oferece essa opção.
- Plugins continuam só para quem tem sistema de plugins (Claude e Antigravity); levar plugins a outros agentes fica fora.
- Verificar a situação de um agente na máquina remota usa a conexão da spec 002.
