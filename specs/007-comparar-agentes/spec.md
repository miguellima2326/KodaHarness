# Especificação: comparar agentes

**Branch da feature**: `007-comparar-agentes`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: roteiro 2, item 2 (pesquisa sobre ADEs: Caprock Compare, Orca). Mandar **a mesma tarefa para 2 a 4 agentes** ao mesmo tempo, cada um no seu worktree (preparado pela spec 006), **comparar os resultados lado a lado** e **ficar com o melhor**. Serve para escolher o melhor resultado e para gastar menos o limite do Claude: dá para mandar primeiro para os agentes grátis (Codex, OpenCode) e só usar o Claude se precisar.

## Cenários de uso e testes *(obrigatório)*

### História 1: Uma tarefa, vários agentes (Prioridade: P1)

Em **Nova comparação** (botão ao lado de Nova sessão), a pessoa escreve a tarefa, escolhe a pasta do repositório e marca de 2 a 4 participantes (agente + modelo; o mesmo agente pode entrar duas vezes com modelos diferentes). O Koda cria um worktree por participante (branch `koda/cmp-<nome>-<agente>`), prepara cada um (spec 006) e manda a mesma tarefa para todos.

**Por que P1**: sem isso não há o que comparar.

**Teste independente**: tarefa "adicione validação de e-mail no cadastro" para Claude, Codex e OpenCode: três sessões aparecem, cada uma no seu worktree, trabalhando em paralelo.

**Cenários de aceitação**:

1. **Dado** 3 participantes marcados, **quando** a pessoa clica Comparar, **então** surgem 3 sessões agrupadas como uma comparação, cada uma num worktree e branch próprios, todas recebendo a mesma tarefa.
2. **Dado** um agente não instalado ou sem login, **então** ele aparece desabilitado na escolha, com o motivo.
3. **Dado** que a preparação de um worktree falha, **então** só aquele participante para; os outros seguem.

---

### História 2: Ver lado a lado (Prioridade: P1)

A comparação tem uma **tela própria** com uma coluna por participante: estado (trabalhando, esperando você, terminou, erro), tempo, arquivos alterados com `+/-`, resumo da última resposta e, quando o agente informar, tokens/custo. Permissões pedidas por qualquer participante aparecem ali para aprovar. Dá para abrir o **diff de cada um** e um **diff entre dois participantes**.

**Teste independente**: com os 3 terminados, a tela mostra arquivos e linhas de cada um; abrir o diff de Codex contra Claude mostra só as diferenças entre eles.

**Cenários de aceitação**:

1. **Dado** participantes trabalhando, **então** cada coluna atualiza o estado sozinha, e um aviso só chega quando **todos** terminarem (ou um precisar de você).
2. **Dado** um participante terminado, **quando** a pessoa clica em Diff, **então** vê as alterações dele em relação ao ponto de partida comum.
3. **Dado** dois participantes, **quando** a pessoa escolhe "comparar A com B", **então** vê a diferença entre as duas branches.
4. **Dado** que a pessoa quer rodar testes, **então** cada coluna tem Rodar (spec 006, porta própria) e um botão "rodar testes" que usa o comando que ela informar uma vez por projeto.

---

### História 3: Ficar com o melhor (Prioridade: P1)

A pessoa escolhe o **vencedor**. O Koda oferece: **trazer as alterações para a branch de origem** (merge/squash, com revisão do diff antes), **abrir PR** a partir da branch do vencedor (fluxo de PR já existente) ou **continuar conversando** com ele. Os outros worktrees podem ser **descartados** de uma vez (com confirmação; branches sem merge são mantidas, como hoje).

**Teste independente**: escolher Codex como vencedor, "trazer para main": o diff dele aparece no repositório principal como alterações não commitadas (squash) e os outros dois worktrees são removidos.

**Cenários de aceitação**:

1. **Dado** um vencedor, **quando** a pessoa escolhe "trazer as alterações", **então** o Koda mostra o diff final e, ao confirmar, aplica na branch de origem sem commitar (a pessoa revisa e commita).
2. **Dado** conflito ao trazer, **então** nada é aplicado e o Koda explica e oferece abrir PR em vez disso.
3. **Dado** "descartar os outros", **então** os worktrees perdedores são removidos (com limpeza da spec 006) e as sessões deles saem da comparação.
4. **Dado** "mandar o ponto bom de um para outro", **então** a pessoa pode enviar a qualquer participante uma mensagem com o diff de outro ("olhe como o Claude fez X").

---

### História 4: Economizar o limite (Prioridade: P2)

Opção **"em etapas"**: manda primeiro só para os participantes marcados como grátis; o Claude (ou outro pago) só entra se a pessoa clicar "chamar mais um" depois de ver os resultados.

**Teste independente**: comparação em etapas com Codex + OpenCode, Claude em espera; ao clicar "chamar o Claude", ele recebe a mesma tarefa num worktree novo.

### Casos de borda

- Repositório com alterações não commitadas: avisa que os worktrees partem do último commit (e oferece commitar ou continuar).
- Máquina remota: os worktrees ficam todos na mesma máquina do repositório.
- Fechar o app no meio: a comparação continua listada; as sessões voltam como sessões normais agrupadas.
- Um participante só termina com perguntas: a coluna mostra "esperando você".
- Limite máximo de 4 participantes, para não estourar máquina e limites.

## Requisitos *(obrigatório)*

- **FR-001**: O Koda DEVE criar uma comparação com 2 a 4 participantes (agente + modelo), um worktree preparado por participante, todos com a mesma tarefa.
- **FR-002**: Agentes não prontos DEVEM aparecer desabilitados com o motivo.
- **FR-003**: A tela da comparação DEVE mostrar por participante: estado, tempo, arquivos e linhas alteradas, resumo da última resposta e permissões pendentes.
- **FR-004**: DEVE ser possível ver o diff de cada participante e entre dois participantes.
- **FR-005**: O aviso da comparação DEVE chegar quando todos terminarem ou quando um precisar da pessoa (agrupado, spec 004).
- **FR-006**: DEVE ser possível escolher o vencedor e: trazer as alterações (squash, sem commit, com revisão e sem aplicar nada em conflito), abrir PR ou continuar a conversa.
- **FR-007**: DEVE ser possível descartar os perdedores de uma vez, com confirmação e limpeza.
- **FR-008**: DEVE ser possível enviar a um participante o diff de outro como referência.
- **FR-009**: Modo "em etapas": participantes em espera só começam quando a pessoa chama.
- **FR-010**: Funciona em máquina remota e nos três sistemas.

### Entidades principais

- **Comparação**: tarefa, repositório, commit de partida, participantes, vencedor, criada em.
- **Participante**: agente, modelo, sessão, worktree/branch, estado, em espera ou não.

## Critérios de sucesso *(obrigatório)*

- **SC-001**: Da tarefa escrita às sessões trabalhando em menos de 30 segundos (sem contar a instalação de dependências).
- **SC-002**: Escolher o vencedor e trazer as alterações leva no máximo 3 cliques depois de ver o diff.
- **SC-003**: Nenhuma alteração é aplicada na branch de origem sem a pessoa ver o diff e confirmar.

## Premissas

- As comparações reutilizam sessões normais (aparecem também na barra lateral, agrupadas); nada de motor novo.
- "Trazer as alterações" é squash sem commit: o commit fica com a pessoa, como no resto do Koda.
- Custo/tokens por participante aparecem quando a spec 008 existir; até lá, só o que o agente já informa.
