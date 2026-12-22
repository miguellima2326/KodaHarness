# Pesquisa (Fase 0): GitHub dentro do Koda

Todos os comandos abaixo foram testados contra o repositório KodaHarness (privado) com `gh` 2.108.0.

## 1. Como falar com o GitHub

- **Decisão**: usar o `gh` (CLI oficial) já instalado e logado, chamado pelo comando `run_capture` que o Koda já tem.
- **Motivo**: princípio III da constituição (usar o que a pessoa já tem; o Koda não guarda token). O `gh` cuida de login, repositórios privados, renovação do token e Windows/macOS/Linux. Nenhuma mudança no Rust é necessária: `run_capture` já resolve executáveis em `~/.local/bin` e, no Windows, `.exe`.
- **Alternativas rejeitadas**: chamar a API REST direto do app (exigiria guardar token, OAuth próprio, mais código); biblioteca Octokit (dependência grande, mesmo problema de token).
- **Ambiente para as chamadas**: `GH_PROMPT_DISABLED=1` (nunca travar esperando teclado), `NO_COLOR=1`, `GH_NO_UPDATE_NOTIFIER=1`.

## 2. Detectar se dá para usar

| Pergunta | Comando | Resposta observada |
|---|---|---|
| `gh` instalado? | `which_program("gh")` (já existe) | caminho ou `null` |
| Logado? | `gh auth status` | sem login: "You are not logged into any GitHub hosts" |
| Repositório do GitHub? | `gh repo view --json nameWithOwner,defaultBranchRef` na pasta | `{"nameWithOwner":"miguellima2326/KodaHarness","defaultBranchRef":{"name":"main"}}`; falha fora do GitHub |

- **Decisão**: checar nessa ordem e parar no primeiro "não", mostrando a explicação certa (FR-012).
- **Cuidado**: o código de saída de `gh auth status` não é confiável sozinho; olhar também o texto.

## 3. PR da branch atual

- **Comando**: `gh pr view <branch> --json number,url,state,isDraft,baseRefName,headRefName,title`
- **Observado**: devolve o PR mais recente da branch, inclusive aceito (`"state":"MERGED"`). Sem PR: sai com erro "no pull requests found".
- **Decisão**: tratar erro "no pull requests found" como "sem PR" (não é falha).

## 4. Verificações (esteira)

- **Comando**: `gh pr checks <número> --json name,state,bucket,link,workflow`
- **Observado**: `bucket` já resume a situação: `pass`, `fail`, `pending`, `skipping`, `cancel`. `link` aponta para `.../actions/runs/<run>/job/<job>`.
- **Decisão**: resumo do PR = `fail` se algum falhou; senão `pending` se algum está rodando; senão `pass` se algum passou; senão "sem verificações".
- **Atualização**: a cada 30 s enquanto houver verificação rodando; a cada 60 s caso contrário; só com o painel aberto (FR-010, SC-003).

## 5. Log da falha

- **Comando**: `gh run view --job <job> --log-failed` (o `<job>` sai do `link` da verificação).
- **Decisão**: tirar o prefixo de cada linha (`<job>\t<passo>\t<data> `) e códigos de cor, guardar o nome do passo que falhou e mandar as últimas 150 linhas (FR-011).

## 6. Abrir o PR

Sequência (cada passo para no primeiro erro, e nada local é desfeito, FR-013/SC-005):

1. Branch: se a branch atual é a padrão do repositório, `main`, `master` ou `devel` → `git switch -c koda/<nome>` (sufixo `-2`, `-3`… se já existir, local ou remota). Senão, usa a atual.
2. Commit: se houver alterações, `git add -A` + `git commit -m <título>` (identidade git da pessoa, sem trailers: FR-004).
3. Envio: `git push -u origin <branch>`.
4. PR: se `gh pr view <branch>` achar PR **aberto** → usa o link dele (FR-006). Senão `gh pr create --base <destino> --head <branch> --title <t> --body <d>`; a última linha da saída é o link.

- **Por que `git` direto para commit/push e `gh` só para PR**: o commit fica idêntico ao feito no terminal (mesma identidade, hooks do repositório), e o push usa o mesmo transporte já configurado (SSH no caso do dono).
- **Branches possíveis para destino**: `git for-each-ref --format=%(refname:lstrip=3) refs/remotes/origin` (sem `HEAD`).

## 7. Testes

- **Decisão**: separar a lógica pura (nome da branch, escolha do destino, resumo das verificações, limpeza do log, texto sugerido) num módulo sem dependências e testá-la com `node --test` (o Node 22.18+ executa TypeScript direto). Os comandos de verdade são validados pelo guia em `quickstart.md`.
- **Alternativa rejeitada**: adicionar Vitest/Jest (dependência a mais para poucas funções; princípio I).
