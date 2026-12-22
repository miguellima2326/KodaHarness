# Especificação: barra lateral sem poluição

**Branch da feature**: `005-barra-lateral-limpa`

**Criada em**: 2026-12-22

**Status**: Aprovada (o dono escolheu as opções 1, 2 e 4 da conversa: "faz a sua sugestão")

**Pedido original**: "Abrir o Koda e vir várias sessões de outro projeto já abertas… fica uma poluição danada."

**Como é hoje**: a barra lateral mostra todo o histórico do Claude (`~/.claude/projects`), inclusive conversas feitas no terminal, de qualquer data; cada projeto vem aberto com até 30 sessões.

## Cenários de uso e testes *(obrigatório)*

### História 1: Projetos fechados por padrão (Prioridade: P1)

Cada projeto aparece numa linha (nome, máquina, branch e quantidade). Abrir ou fechar um projeto é lembrado entre aberturas do Koda. O projeto da sessão selecionada abre sozinho.

**Teste independente**: abrir o Koda pela primeira vez: todos os projetos fechados; abrir um, fechar o Koda e abrir de novo: continua aberto.

### História 2: Só o que é recente (Prioridade: P1)

A lista mostra só sessões dos últimos 7 dias (período escolhido nas Configurações: 3, 7, 30 dias ou tudo). No fim, **Ver mais antigas (N)** mostra o resto. A busca sempre procura em tudo.

**Teste independente**: com sessões de 2 meses atrás, elas não aparecem; "Ver mais antigas" mostra; buscar pelo título acha mesmo sem clicar.

### História 3: Fixar e esconder projetos (Prioridade: P2)

No cabeçalho de cada projeto: **fixar** (fica sempre no topo, mesmo antigo) e **esconder** (some da lista). Projetos escondidos voltam pelas Configurações ("Projetos escondidos") e aparecem na busca. Criar uma sessão num projeto escondido faz ele voltar.

**Teste independente**: esconder o projeto `~`: some; aparece em Configurações → Projetos escondidos; "Mostrar" traz de volta.

### História 4: Limites do agente em uso (Prioridade: P2) *(pedido durante a implementação)*

"Limite 5h · Claude —" não diz nada. O painel do rodapé passa a seguir o agente da sessão aberta (ou o padrão) e mostra o que ele informa: cada janela de uso (5 horas, semana, 30 dias…) com a porcentagem e **quando renova**, os **créditos extras** (tem, não tem, usando agora) e o plano, com "há quanto tempo" foi lido. Os últimos valores ficam guardados, então aparecem já ao abrir o Koda.

- Claude: evento `rate_limit_event` (5 horas, semana, créditos extras).
- Codex: última linha `token_count` com `rate_limits` nos logs do próprio Codex (`~/.codex/sessions`): janelas, créditos e plano.
- OpenCode (modelos grátis) e Antigravity não informam limite: o painel diz isso.

### Casos de borda

- Sessões ativas (rodando, esperando ou abertas) aparecem sempre em "Ativas", mesmo de projeto escondido ou antigo.
- Projeto fixado sem nenhuma sessão recente: aparece mesmo assim, com as sessões dele.
- Nada recente e nada fixado: a lista mostra "Nada nos últimos 7 dias" e o botão Ver mais antigas.

## Requisitos *(obrigatório)*

- **FR-001**: Projetos DEVEM vir fechados por padrão; o estado aberto/fechado DEVE ser lembrado.
- **FR-002**: O projeto da sessão selecionada DEVE abrir sozinho.
- **FR-003**: A lista DEVE mostrar só sessões dentro do período escolhido (padrão 7 dias), com "Ver mais antigas (N)".
- **FR-004**: A busca DEVE procurar em todas as sessões, inclusive antigas e de projetos escondidos.
- **FR-005**: DEVE ser possível fixar um projeto (topo, ignora o período) e esconder um projeto.
- **FR-006**: As Configurações DEVEM listar os projetos escondidos com "Mostrar" e ter a escolha do período.
- **FR-007**: Sessões ativas DEVEM aparecer sempre.
- **FR-008**: Nenhuma sessão é apagada: tudo é só o que aparece.
- **FR-009**: O painel de uso DEVE seguir o agente da sessão aberta e mostrar as janelas que ele informa, com porcentagem e quando renovam, os créditos extras e o plano; janela que já renovou aparece como "renovou".
- **FR-010**: Os últimos limites lidos DEVEM ser guardados e mostrados ao abrir o Koda, com "há quanto tempo"; o Koda não lê credenciais para isso.

## Critérios de sucesso

- **SC-001**: Ao abrir o Koda, a barra lateral mostra no máximo uma linha por projeto recente, sem sessões abertas.
- **SC-002**: Qualquer sessão antiga é encontrada pela busca em um passo.
