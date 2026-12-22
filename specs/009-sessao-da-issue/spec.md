# Especificação: sessão a partir de uma issue do GitHub

**Branch da feature**: `009-sessao-da-issue`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: roteiro 2, item 4 (pesquisa sobre ADEs: Emdash, Orca Bots e Vicoa começam tarefas a partir de issues). O Koda já fala com o GitHub pelo `gh` (spec 001: PR, esteira). Falta o começo do ciclo: **pegar uma issue e transformar em trabalho do agente**, e fechar o ciclo ligando o PR à issue.

## Cenários de uso e testes *(obrigatório)*

### História 1: Escolher uma issue e começar (Prioridade: P1)

Na criação de sessão (e na de comparação, spec 007) há a opção **"A partir de uma issue"**. O Koda lista as issues abertas do repositório da pasta escolhida (busca por texto, filtro "atribuídas a mim" e por rótulo). Ao escolher, a sessão nasce com:

- título = `#123 Título da issue`;
- worktree/branch `koda/123-titulo-curto` (quando o worktree estiver ligado);
- primeira mensagem já preenchida com a issue (título, descrição, rótulos e os comentários mais recentes), que a pessoa pode editar antes de enviar.

**Por que P1**: é o caso principal; o resto depende dele.

**Teste independente**: num repositório com a issue #12 "Validar e-mail no cadastro", escolher a issue: a sessão aparece como "#12 Validar e-mail no cadastro", na branch `koda/12-validar-email-no-cadastro`, com o texto da issue na caixa de mensagem.

**Cenários de aceitação**:

1. **Dado** um repositório no GitHub com o `gh` logado, **então** a lista mostra as issues abertas (número, título, rótulos, responsável, comentários) e a busca filtra.
2. **Dado** sem `gh`, sem login ou pasta fora do GitHub, **então** a opção explica o que falta (mesmas mensagens da spec 001), sem erro técnico.
3. **Dado** uma issue com imagens ou links, **então** o texto vai com os links (o agente decide se abre).
4. **Dado** uma issue muito longa, **então** a mensagem leva o começo e avisa que foi cortada, com o link da issue.

---

### História 2: O PR fecha a issue (Prioridade: P1)

Sessões criadas a partir de issue lembram o número. No **Abrir PR** (spec 001), a descrição já vem com `Closes #123`, e o título sugerido parte do título da issue. Na barra do GitHub da sessão aparece o link para a issue.

**Teste independente**: abrir o PR da sessão da #12: a descrição tem "Closes #12"; ao mergear, a issue fecha sozinha no GitHub.

---

### História 3: Avisar na issue (Prioridade: P2)

Opcionalmente (desligado por padrão), ao começar o Koda **comenta na issue** "Em andamento no Koda (branch `koda/12-…`)" e se **atribui** a ela (como a pessoa, pelo `gh`), para o time saber que alguém pegou.

**Teste independente**: com a opção ligada, escolher a #12: a issue ganha o comentário e o responsável.

### Casos de borda

- Repositório em máquina remota: o `gh` roda lá (como no resto da spec 001).
- Issue já fechada ou PR (não issue): não aparecem na lista.
- Já existe sessão para a mesma issue: o Koda avisa e oferece abrir a existente.
- Branch `koda/123-…` já existe: usa um sufixo, como na criação de worktree.

## Requisitos *(obrigatório)*

- **FR-001**: A criação de sessão e de comparação DEVE permitir escolher uma issue aberta do repositório, com busca, "atribuídas a mim" e rótulo.
- **FR-002**: A sessão DEVE nascer com título `#N título`, branch `koda/N-titulo` (com worktree) e a issue como primeira mensagem editável.
- **FR-003**: A mensagem DEVE incluir título, descrição, rótulos e os comentários mais recentes, cortando issues longas com aviso e link.
- **FR-004**: A sessão DEVE guardar o número da issue; o Abrir PR DEVE sugerir `Closes #N` e título a partir da issue; a barra do GitHub DEVE mostrar o link.
- **FR-005**: Opcionalmente, o Koda DEVE comentar e se atribuir na issue ao começar (desligado por padrão).
- **FR-006**: Sem `gh`/login/GitHub, a opção DEVE explicar o que falta.
- **FR-007**: Funciona em máquina remota.

### Entidades principais

- **Issue vinculada**: repositório, número, título, link (guardada na sessão).

## Critérios de sucesso *(obrigatório)*

- **SC-001**: Da issue escolhida ao agente trabalhando em no máximo 3 cliques.
- **SC-002**: PRs abertos dessas sessões fecham a issue ao mergear, sem a pessoa digitar nada.

## Premissas

- Só GitHub nesta versão (Linear/Jira ficam para depois).
- Comentar/atribuir usa a conta do `gh` da pessoa, como o resto do Koda.
