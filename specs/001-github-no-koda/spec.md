# Especificação: GitHub dentro do Koda

**Branch da feature**: `001-github-no-koda`

**Criada em**: 2026-12-22

**Status**: Rascunho (aguardando aprovação)

**Pedido original**: "Botão 'Abrir PR' no painel de alterações: cria a branch, faz o commit, envia e abre o PR para a branch de integração — o nosso fluxo, com um clique. Mostrar o status da esteira (✅/❌) e os PRs abertos da sessão."

## Cenários de uso e testes *(obrigatório)*

### História 1: Abrir um pull request a partir da sessão (Prioridade: P1)

Depois que o agente termina uma tarefa, a pessoa revisa as alterações no painel e quer mandar tudo para revisão sem sair do Koda. Ela clica em **Abrir PR**, confere (ou ajusta) o título, a descrição e a branch de destino, e confirma. O Koda põe as alterações numa branch própria (criando uma se a sessão estiver numa branch protegida como `main` ou `devel`), registra o commit com a identidade git da pessoa, envia para o GitHub, abre o pull request e mostra o link.

**Por que P1**: é o fluxo que a pessoa repete em toda tarefa ("sempre criar branch e me dar o link do PR"); hoje são 5 a 6 comandos no terminal.

**Teste independente**: numa sessão com arquivos alterados num repositório do GitHub, clicar em Abrir PR e confirmar; o PR aparece no GitHub com as alterações, na branch de destino escolhida, e o link aparece no Koda.

**Cenários de aceitação**:

1. **Dado** uma sessão em `devel` com 3 arquivos alterados, **quando** a pessoa clica em Abrir PR e confirma, **então** o Koda cria uma branch nova a partir de `devel`, faz o commit dos 3 arquivos, envia, abre o PR para `devel` e mostra o link clicável.
2. **Dado** uma sessão que já está numa branch de trabalho (ex.: um worktree `koda/validacao-email`), **quando** a pessoa abre o PR, **então** o Koda usa essa mesma branch, sem criar outra.
3. **Dado** que a branch já tem um PR aberto, **quando** a pessoa clica em Abrir PR, **então** o Koda envia os commits novos para o mesmo PR e mostra o link dele, em vez de tentar criar um segundo.
4. **Dado** o formulário de PR, **quando** ele abre, **então** já vem com título e descrição sugeridos a partir do título da sessão e dos arquivos alterados, e a branch de destino vem com a última usada naquele repositório.
5. **Dado** qualquer commit ou PR criado pelo Koda, **então** ele leva só o nome da pessoa (a identidade git configurada), sem linhas de coautoria ou menção a ferramentas de IA.

---

### História 2: Ver o status do PR e da esteira na sessão (Prioridade: P2)

Depois de abrir o PR, a pessoa quer saber, sem sair do Koda, se ele ainda está aberto, se já foi aceito e se as verificações automáticas (esteira) passaram.

**Por que P2**: fecha o ciclo da História 1; sem isso a pessoa volta ao navegador para acompanhar.

**Teste independente**: numa sessão cuja branch tem um PR, o topo do painel mostra número, situação (aberto, aceito, fechado, rascunho) e o resumo das verificações (passando, falhando, rodando), e isso se atualiza sozinho.

**Cenários de aceitação**:

1. **Dado** uma sessão cuja branch tem o PR #12 aberto com verificações rodando, **quando** a pessoa abre o painel, **então** vê "PR #12 · aberto" e um indicador de "rodando".
2. **Dado** que as verificações terminam, **quando** passa no máximo um minuto (ou a pessoa clica em atualizar), **então** o indicador muda para "passou" (✅) ou "falhou" (❌).
3. **Dado** que o PR foi aceito no GitHub, **então** a sessão mostra "aceito" e oferece remover o worktree (quando a sessão estiver num).
4. **Dado** o indicador, **quando** a pessoa clica nele, **então** a página do PR ou da verificação abre no navegador.

---

### História 3: Mandar uma falha da esteira para o agente corrigir (Prioridade: P3)

Quando uma verificação falha, a pessoa quer que o agente da sessão leia o erro e corrija, sem copiar e colar o log.

**Por que P3**: economiza o vai-e-volta mais chato do ciclo; depende das Histórias 1 e 2.

**Teste independente**: com uma verificação falhando, clicar em "Enviar falha ao agente" manda para a sessão uma mensagem com o nome da verificação e o trecho relevante do log de erro.

**Cenários de aceitação**:

1. **Dado** um PR com a verificação "Instalador Windows" falhando, **quando** a pessoa clica em Enviar falha ao agente, **então** a sessão recebe uma mensagem com o nome da verificação, o passo que falhou e as últimas linhas de erro do log (no máximo ~150 linhas).
2. **Dado** que o agente está ocupado, **então** o botão fica indisponível até ele terminar, como acontece com os comentários do diff.

---

### Casos de borda

- O Koda não encontra a ferramenta de linha de comando do GitHub, ou a pessoa não está logada: o botão continua visível, mas explica o que falta e oferece instalar/entrar, sem quebrar o resto do painel.
- A pasta não é um repositório git, ou o repositório não tem remoto no GitHub (ex.: GitLab): o botão não aparece; o painel continua funcionando como hoje.
- Não há alterações nem commits novos em relação à branch de destino: o botão fica desabilitado com a explicação "nada para enviar".
- O envio falha (sem internet, sem permissão no repositório, branch protegida no servidor): a mensagem de erro do GitHub aparece de forma legível e nada é perdido localmente (o commit continua na branch).
- O nome sugerido para a branch nova já existe: o Koda escolhe outro nome automaticamente (sufixo numérico).
- A sessão está rodando (agente escrevendo arquivos): o botão fica indisponível até o agente terminar, para não enviar trabalho pela metade.
- Repositório privado: tudo funciona igual, usando o login da pessoa.

## Requisitos *(obrigatório)*

### Requisitos funcionais

- **FR-001**: O painel de alterações DEVE ter uma ação "Abrir PR" quando a pasta da sessão é um repositório com remoto no GitHub.
- **FR-002**: Antes de criar o PR, o Koda DEVE mostrar um formulário com título, descrição e branch de destino, já preenchidos com sugestões, que a pessoa pode editar.
- **FR-003**: Se a sessão estiver numa branch de destino comum (a branch padrão do repositório, `main`, `master` ou `devel`), o Koda DEVE criar uma branch nova a partir dela antes do commit; caso contrário, DEVE usar a branch atual.
- **FR-004**: O Koda DEVE registrar o commit e o PR com a identidade git configurada pela pessoa, sem acrescentar coautoria ou atribuição a ferramentas de IA.
- **FR-005**: O Koda DEVE lembrar, por repositório, a última branch de destino usada e usá-la como sugestão na próxima vez; sem histórico, DEVE sugerir `devel` se existir, senão a branch padrão do repositório.
- **FR-006**: Se a branch já tiver um PR aberto, o Koda DEVE atualizar esse PR com os commits novos em vez de criar outro.
- **FR-007**: Ao final, o Koda DEVE mostrar o link do PR, clicável, que abre no navegador.
- **FR-008**: O Koda NUNCA DEVE aceitar (fazer merge de) um PR; essa decisão é sempre da pessoa, no GitHub.
- **FR-009**: Para a branch da sessão, o Koda DEVE mostrar número e situação do PR (rascunho, aberto, aceito, fechado) e o resumo das verificações (passando, falhando, rodando, sem verificações).
- **FR-010**: O status DEVE se atualizar sozinho enquanto o painel estiver aberto, em intervalo de no máximo um minuto, e também sob demanda.
- **FR-011**: Para uma verificação falhando, o Koda DEVE oferecer enviar ao agente da sessão uma mensagem com o nome da verificação, o passo que falhou e as últimas linhas de erro do log.
- **FR-012**: Quando faltar a ferramenta do GitHub ou o login, o Koda DEVE explicar o que falta e como resolver, sem impedir o uso do resto do painel.
- **FR-013**: Erros do envio ou da criação do PR DEVEM aparecer em português claro, preservando o commit local.
- **FR-014**: As ações de PR DEVEM ficar indisponíveis enquanto o agente da sessão estiver trabalhando.
- **FR-015**: Tudo DEVE funcionar igual no Windows, Linux e macOS.

### Entidades principais

- **Pull request da sessão**: o PR ligado à branch da sessão; tem número, título, link, branch de origem e de destino, situação (rascunho, aberto, aceito, fechado).
- **Verificação (check)**: cada item da esteira ligado ao PR; tem nome, situação (rodando, passou, falhou, ignorada), link e, quando falha, o passo e o trecho de log do erro.
- **Preferência de destino**: por repositório, a última branch de destino escolhida.

## Critérios de sucesso *(obrigatório)*

### Resultados mensuráveis

- **SC-001**: Do clique em "Abrir PR" até ter o link do PR na tela, a pessoa gasta menos de 30 segundos e no máximo 3 interações (abrir, revisar, confirmar), contra 5 a 6 comandos no terminal hoje.
- **SC-002**: 100% dos commits e PRs criados pelo Koda têm somente a identidade da pessoa (nenhuma linha de coautoria ou atribuição a IA).
- **SC-003**: A situação do PR e das verificações mostrada no Koda bate com a do GitHub em até 1 minuto depois de qualquer mudança.
- **SC-004**: Ao enviar uma falha da esteira, a pessoa não precisa abrir o navegador nem copiar nenhum log para o agente receber o erro.
- **SC-005**: Em nenhum cenário de erro (sem internet, sem login, sem permissão) a pessoa perde alterações locais.

## Premissas

- A pessoa já usa git e tem acesso de escrita ao repositório no GitHub.
- A integração com o GitHub usa a ferramenta oficial de linha de comando já logada na máquina (mesma lógica do resto do Koda: aproveitar o que a pessoa já tem, sem guardar senhas ou tokens no app).
- O commit do "Abrir PR" inclui todas as alterações do painel, como o botão "Commit de tudo" atual; escolher arquivos individuais fica para depois.
- Repositórios fora do GitHub (GitLab, Bitbucket) estão fora do escopo desta versão.
- O nome da branch nova segue o padrão já usado pelos worktrees: `koda/<nome-curto-da-sessão>`.
- Listar PRs de outras pessoas, revisar PRs alheios e fazer merge estão fora do escopo.
