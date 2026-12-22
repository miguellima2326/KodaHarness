# Especificação: SDD dentro do Koda

**Branch da feature**: `011-sdd-no-koda`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: roteiro 2, item 6. O próprio Koda é feito com o método SDD (Spec Kit): especificar → esclarecer → planejar → tarefas → implementar. Hoje isso acontece digitando comandos (`/speckit-specify …`) numa sessão do Claude, sem ver em que etapa cada feature está, e só o Claude enxerga as skills do Spec Kit. O Koda pode tornar o método visível e usável com qualquer agente.

## Cenários de uso e testes *(obrigatório)*

### História 1: Ver as features do projeto e em que etapa estão (Prioridade: P1)

Num projeto com Spec Kit (pasta `.specify/`), a tela **Specs** do projeto lista as features de `specs/` (ex.: `011-sdd-no-koda`) com a etapa de cada uma: **Spec**, **Plano**, **Tarefas** (com progresso, ex.: 7 de 9) ou **Pronta**. Clicar abre o documento (spec, plano, tarefas) formatado, com link para abrir no editor.

**Por que P1**: é a base; mostra o estado do método sem abrir arquivos um a um.

**Teste independente**: no repositório do Koda, a tela lista as specs 001 a 011 e mostra a 008 com "Tarefas 8 de 9".

**Cenários de aceitação**:

1. **Dado** um projeto com `.specify/`, **então** a lista mostra cada feature, a etapa e o progresso das tarefas (caixas marcadas em `tasks.md`).
2. **Dado** que um agente atualiza `tasks.md` durante a sessão, **então** o progresso muda sem recarregar o Koda.
3. **Dado** um projeto sem `.specify/`, **então** a tela explica o que é o Spec Kit e oferece instalá-lo (História 4).

---

### História 2: Começar uma feature nova pelo método, com qualquer agente (Prioridade: P1)

Botão **Nova feature**: a pessoa descreve o que quer e escolhe o agente. O Koda cria a sessão e envia o passo **especificar** com a descrição. Para o Claude, usa o comando do Spec Kit (`/speckit-specify`); para Codex, Antigravity e OpenCode, envia as instruções da mesma skill (o texto de `.claude/skills/speckit-specify/SKILL.md`, com a descrição no lugar dos argumentos), para todos seguirem o mesmo método.

**Teste independente**: "Nova feature" com o Codex e a descrição "exportar pedidos em CSV": aparece `specs/012-exportar-pedidos-csv/spec.md` e a feature surge na lista na etapa Spec.

---

### História 3: Avançar etapa por etapa (Prioridade: P1)

Cada feature mostra o próximo passo como botão: **Esclarecer**, **Planejar**, **Gerar tarefas**, **Implementar** (e **Analisar** opcional). O botão envia o passo para a sessão da feature (ou cria uma, se não houver), com o mesmo esquema da História 2. Entre especificar e planejar há o momento de **aprovar a spec**: o Koda mostra a spec e o botão "Aprovar e planejar"; nada avança sozinho.

Na lista de tarefas, cada tarefa não feita tem **Implementar só esta**, que manda o passo implementar restrito àquela tarefa.

**Teste independente**: numa feature na etapa Spec, clicar "Aprovar e planejar": a sessão recebe o passo planejar; quando `plan.md` aparece, o botão vira "Gerar tarefas".

---

### História 4: Instalar o Spec Kit num projeto (Prioridade: P3)

Num projeto sem `.specify/`, o botão **Usar SDD neste projeto** roda a instalação oficial do Spec Kit (`specify init --here`) no terminal da sessão, para a pessoa ver o que acontece; precisa do `uv`. Sem `uv`, o Koda diz como instalar.

### Casos de borda

- Projeto em máquina remota: os arquivos e comandos rodam lá, como no resto do Koda.
- Features feitas fora do Koda: aparecem normalmente (a lista lê os arquivos).
- Várias sessões numa feature: o passo vai para a mais recente aberta; dá para escolher outra.
- Skill do Spec Kit ausente (instalação de outro agente): o Koda usa o que houver (ex.: `.codex/prompts`) ou avisa.
- Pasta `specs/` sem Spec Kit: lista assim mesmo, sem os botões de passos.

## Requisitos *(obrigatório)*

- **FR-001**: O Koda DEVE listar as features de `specs/` com etapa (spec, plano, tarefas, pronta) e progresso de tarefas.
- **FR-002**: O Koda DEVE mostrar spec, plano e tarefas formatados, atualizando quando o arquivo muda.
- **FR-003**: "Nova feature" DEVE criar a sessão e enviar o passo especificar, com qualquer agente.
- **FR-004**: Para agentes sem as skills do Spec Kit, o Koda DEVE enviar as instruções da skill correspondente com os argumentos.
- **FR-005**: Cada feature DEVE oferecer o próximo passo como botão, com aprovação explícita da spec antes de planejar.
- **FR-006**: Cada tarefa pendente DEVE poder ser enviada sozinha para implementar.
- **FR-007**: Num projeto sem Spec Kit, o Koda DEVE oferecer a instalação oficial, vista no terminal.
- **FR-008**: Funciona em máquina remota.

### Entidades principais

- **Feature**: pasta em `specs/`, número, nome, arquivos presentes, progresso das tarefas, sessão ligada.
- **Passo**: especificar, esclarecer, planejar, tarefas, analisar, implementar (uma skill do Spec Kit cada).

## Critérios de sucesso *(obrigatório)*

- **SC-001**: Ver em que etapa está cada feature do projeto em 1 clique, sem abrir arquivos.
- **SC-002**: Ir da ideia ao plano aprovado sem digitar nenhum comando do Spec Kit.
- **SC-003**: Os quatro agentes conseguem seguir os mesmos passos.

## Premissas

- O Spec Kit é o padrão do método (já usado no Koda); outros formatos de spec ficam para depois.
- O Koda não reescreve as instruções do Spec Kit: usa as do próprio projeto.
