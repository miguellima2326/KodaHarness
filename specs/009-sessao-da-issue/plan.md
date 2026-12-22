# Plano: sessão a partir de uma issue

- Regras puras em `src/issue-logic.ts` (lista, issue, nome da branch, mensagem para o agente com corte, `Closes #N`, filtro), testadas com dados reais do `gh` (`cli/cli`).
- `gh issue list --state open --json number,title,url,labels,assignees,comments,updatedAt` (+ `--assignee @me`, `--label`) e `gh issue view N --json number,title,url,body,labels,author,comments`; rodam na máquina da pasta (local ou ssh), como o resto da spec 001.
- A sessão guarda `issue` e `rascunho` (a caixa de mensagem começa com a issue; some no primeiro envio). Sessões do Claude voltam do histórico, então a issue fica também em `koda.issues` pelo id do agente.
- Abrir PR recebe a issue (sessão ou comparação): título dela e `Closes #N` sem repetir.
- Avisar na issue: `gh issue comment` + `gh issue edit --add-assignee @me`, desligado por padrão.
