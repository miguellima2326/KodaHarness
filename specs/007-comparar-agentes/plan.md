# Plano: comparar agentes

## Decisões

- **Sem motor novo**: cada participante é uma sessão normal num worktree (spec 006 prepara). A comparação (`koda.comparacoes` no localStorage) guarda tarefa, repositório, branch/commit de partida e participantes; a sessão de cada um é achada pela pasta (sobrevive a reabrir o app, inclusive sessões do Claude, que voltam pelo histórico).
- **Envio**: a tarefa é enviada logo após criar a sessão; se a preparação estiver rodando, a fila da 006 segura a mensagem.
- **"Foto" do worktree**: `read-tree HEAD` + `add -A` + `write-tree` num índice próprio (`--git-path koda-cmp-index`, um por worktree). Inclui arquivos novos e não mexe no índice do agente. Diffs: base→foto (participante) e foto→foto (entre dois), possíveis porque os worktrees compartilham os objetos do repositório.
- **Trazer o vencedor**: exige o repositório de origem limpo; cria um commit solto (base + foto, autor "Koda", não fica em branch nenhuma), `cherry-pick --no-commit` e `reset` (alterações ficam para a pessoa revisar e commitar). Em conflito, `reset --merge` volta tudo (`cherry-pick --abort` não existe com `--no-commit`: verificado).
- **Abrir PR**: reaproveita o diálogo existente (commita no worktree com a identidade da pessoa).
- **Aviso**: "terminou" de participantes só vira aviso quando todos pararam (um aviso só); permissões/perguntas avisam na hora.
- **Barra lateral**: seção Comparações; sessões dos participantes saem da lista de projetos (ficam na comparação; "← Comparação" na conversa).

## Limites conhecidos

- Custo/tokens por participante: spec 008.
- Rodar o servidor de cada um: pela conversa do participante (botão Rodar da 006).
