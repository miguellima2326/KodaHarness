# Contrato: comandos externos usados pela feature

O Koda não expõe API; o contrato aqui é com as ferramentas externas (`gh` e `git`), que mudam de versão independentemente. Toda chamada roda pelo `run_capture` com a pasta da sessão como diretório e com `GH_PROMPT_DISABLED=1 NO_COLOR=1 GH_NO_UPDATE_NOTIFIER=1`.

| Uso | Comando | Sucesso esperado | Falhas tratadas |
|---|---|---|---|
| Login | `gh auth status` | texto "Logged in to github.com" | "not logged into any GitHub hosts" → `sem-login` |
| Repositório | `gh repo view --json nameWithOwner,defaultBranchRef` | JSON com os dois campos | erro → `sem-github` |
| Branches remotas | `git for-each-ref --format=%(refname:lstrip=3) refs/remotes/origin` | uma por linha (ignorar `HEAD`) | vazio → só a branch padrão |
| PR da branch | `gh pr view <branch> --json number,url,state,isDraft,baseRefName,headRefName,title` | JSON | "no pull requests found" → sem PR |
| Verificações | `gh pr checks <n> --json name,state,bucket,link,workflow` | lista JSON | "no checks reported" → lista vazia |
| Log da falha | `gh run view --job <job> --log-failed` | linhas `job\tpasso\tdata texto` | vazio → mensagem "log indisponível" |
| Branch nova | `git switch -c <branch>` | código 0 | nome existente → tenta próximo sufixo |
| Commit | `git add -A` e `git commit -m <título>` | código 0 | "nothing to commit" → segue (pode haver commits já feitos) |
| Envio | `git push -u origin <branch>` | código 0 | erro → mostra stderr, mantém commit local |
| Criar PR | `gh pr create --base <d> --head <b> --title <t> --body <c>` | última linha = URL do PR | "already exists" → busca o PR aberto e usa o link |

**Proibido nesta feature**: `gh pr merge`, `git push --force`, `git branch -D`, `--no-verify`, e qualquer trailer `Co-Authored-By` na mensagem.
