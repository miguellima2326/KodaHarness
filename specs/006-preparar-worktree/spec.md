# Especificação: preparar o worktree

**Branch da feature**: `006-preparar-worktree`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: roteiro 2, item 1, a partir da pesquisa sobre ADEs (Conductor, Vibe Kanban e outros preparam o worktree com scripts). Hoje o Koda cria o worktree com `git worktree add` e para aí: a pasta nova nasce **sem `.env`, sem dependências instaladas e sem jeito de rodar o projeto**, então o agente (e a pessoa) esbarra em erro logo no começo, e dois worktrees rodando o servidor brigam pela mesma porta.

## Cenários de uso e testes *(obrigatório)*

### História 1: O worktree nasce pronto para trabalhar (Prioridade: P1)

Ao criar uma sessão isolada num worktree, o Koda **copia os arquivos locais** que não vão para o git (por padrão os `.env*` da raiz do repositório) e **roda a preparação** do projeto (instalar dependências). A preparação aparece no terminal da sessão; a pessoa vê o progresso e pode cancelar. A primeira mensagem ao agente espera a preparação terminar (ou a pessoa escolhe "começar mesmo assim").

**Por que P1**: sem isso, o worktree é pouco usável em projeto real; é a base do comparador de agentes (007) e do SDD (011).

**Teste independente**: num projeto Node com `.env` e `pnpm-lock.yaml`, criar uma sessão com worktree: a pasta nova tem o `.env`, o `pnpm install` roda no terminal e, ao terminar, o agente consegue rodar os testes sem erro de dependência.

**Cenários de aceitação**:

1. **Dado** um repositório com `.env` e `.env.local` na raiz, **quando** um worktree é criado, **então** esses arquivos são copiados para ele (sem sobrescrever se já existirem).
2. **Dado** um projeto sem configuração, **então** o Koda sugere a preparação pelo arquivo de travamento encontrado (pnpm, npm, yarn, bun, pip/uv, poetry, cargo, go) e mostra o comando antes de rodar pela primeira vez.
3. **Dado** que a preparação falha, **então** a sessão mostra o erro, o worktree continua criado e a pessoa pode tentar de novo ou seguir sem ela.
4. **Dado** a primeira mensagem enviada enquanto a preparação roda, **então** ela fica na fila e sai quando a preparação termina, com um aviso visível e a opção "enviar agora".

---

### História 2: Rodar o projeto do worktree sem conflito de porta (Prioridade: P2)

Cada sessão com worktree ganha um botão **Rodar** que executa o comando de rodar do projeto (ex.: `pnpm dev`) numa aba do terminal da sessão, com uma **porta própria** (variável `PORT` e uma faixa reservada por worktree), e um link para abrir no navegador.

**Por que P2**: com vários agentes em paralelo, a pessoa quer ver cada versão rodando lado a lado.

**Teste independente**: dois worktrees do mesmo projeto web; Rodar nos dois: sobem em portas diferentes e os dois links abrem.

**Cenários de aceitação**:

1. **Dado** um comando de rodar configurado, **quando** a pessoa clica Rodar, **então** ele roda numa aba nova do terminal da sessão, com `PORT` definida, e o botão vira Parar.
2. **Dado** dois worktrees do mesmo projeto, **então** cada um recebe uma porta diferente, e a mesma porta volta para o mesmo worktree nas próximas vezes.
3. **Dado** que a saída do comando mostra um endereço local, **então** a sessão oferece "Abrir no navegador".

---

### História 3: Configurar por projeto e compartilhar com o time (Prioridade: P2)

Uma tela **Preparação do projeto** (no projeto, pela barra lateral ou pela criação da sessão) mostra e permite editar: arquivos a copiar, comando de preparação, comando de rodar e comando de limpeza ao remover o worktree. Por padrão fica guardado no Koda; a pessoa pode **salvar no repositório** (um arquivo `.koda/worktree.json`) para o time usar o mesmo. Se o arquivo existe no repositório, ele vale.

**Teste independente**: configurar num projeto, salvar no repositório; outro clone com o Koda usa a mesma preparação sem configurar.

**Cenários de aceitação**:

1. **Dado** um projeto sem configuração, **então** a tela já vem com as sugestões detectadas.
2. **Dado** "salvar no repositório", **então** o arquivo é criado no repositório principal (não commitado pelo Koda) e passa a valer para todos os worktrees.
3. **Dado** um comando de limpeza, **quando** o worktree é removido pelo Koda, **então** ele roda antes da remoção.

### Casos de borda

- Projeto em máquina remota (spec 002): copiar arquivos, preparar e rodar acontecem lá.
- Arquivo a copiar não existe: é ignorado sem erro.
- Copiar nunca segue caminhos fora do repositório (nada de `../`), e o Koda nunca envia esses arquivos para fora da máquina.
- Monorepo: os caminhos a copiar podem incluir subpastas (`apps/web/.env`).
- A preparação demora muito: continua rodando em segundo plano; a pessoa pode usar o terminal e cancelar.
- Worktree criado por fora do Koda: a sessão oferece "Preparar agora".

## Requisitos *(obrigatório)*

- **FR-001**: Ao criar um worktree, o Koda DEVE copiar os arquivos configurados (padrão `.env*` da raiz) do repositório principal, sem sobrescrever e sem sair do repositório.
- **FR-002**: O Koda DEVE rodar o comando de preparação configurado no terminal da sessão, visível e cancelável.
- **FR-003**: Sem configuração, o Koda DEVE sugerir a preparação pelo arquivo de travamento e mostrar o comando antes da primeira execução naquele projeto.
- **FR-004**: Mensagens enviadas durante a preparação DEVEM esperar o fim dela, com opção de enviar já.
- **FR-005**: Cada sessão com worktree DEVE ter Rodar/Parar para o comando de rodar, numa aba do terminal, com uma porta própria e estável por worktree (`PORT`).
- **FR-006**: Endereços locais na saída do comando de rodar DEVEM virar "Abrir no navegador".
- **FR-007**: A configuração por projeto (arquivos, preparação, rodar, limpeza) DEVE ser editável numa tela e poder ser salva no repositório em `.koda/worktree.json`, que tem prioridade quando existe.
- **FR-008**: O comando de limpeza DEVE rodar antes de o Koda remover o worktree.
- **FR-009**: Tudo DEVE funcionar em máquinas remotas e no Linux, Windows e macOS.

### Entidades principais

- **Preparação do projeto**: repositório, arquivos a copiar, comando de preparação, comando de rodar, comando de limpeza, origem (Koda ou arquivo do repositório).
- **Porta do worktree**: worktree e porta reservada.

## Critérios de sucesso *(obrigatório)*

- **SC-001**: Num projeto Node/Python comum, um worktree criado pelo Koda passa a rodar testes e o servidor sem nenhum passo manual.
- **SC-002**: Três worktrees do mesmo projeto rodam o servidor ao mesmo tempo sem conflito de porta.
- **SC-003**: Configurar a preparação de um projeto novo leva menos de 1 minuto (com as sugestões).

## Premissas

- O comando de preparação e o de rodar são do projeto; o Koda só sugere e executa, sem instalar ferramentas (Node, Python…).
- `PORT` cobre a maioria dos servidores de desenvolvimento; projetos que leem outra variável podem usar `$KODA_PORT` no comando.
- O arquivo `.koda/worktree.json` é criado pelo Koda mas o commit fica com a pessoa.
