# 014 · Projetos, commit por arquivo e ajustes achados na rodada de testes

Pedido do dono depois da rodada de testes de 2026-12: poder criar um projeto ("estudo api") e ter
vários agentes trabalhando dentro dele, sem cada worktree virar um projeto separado.

## Histórias

1. **Projeto junta seus worktrees.** Na barra lateral, sessões de `<repo>.worktrees/<nome>` ficam no
   grupo `<repo>`, marcadas com o ícone de branch.
2. **Novo projeto.** "+ Novo" em "Projetos" (ou em Nova sessão): nome e local; cria a pasta com
   `git init` e um commit vazio, e já abre Nova sessão nela. O projeto aparece mesmo sem sessão.
3. **Novo agente no projeto.** "+" no cabeçalho do projeto abre Nova sessão com a pasta escolhida.
4. **Pasta sem depender do seletor.** Em Nova sessão o caminho pode ser digitado, e há até cinco recentes.
5. **Commit por arquivo.** Todos marcados por padrão; desmarcar deixa o arquivo fora do commit.
6. **Comparação** parte do projeto principal, não do worktree aberto.
7. **Antigravity em Gastos**: tokens somados pela diferença, porque o `agy` informa o acumulado.

## Limites

- Só worktrees no padrão do Koda (`<repo>.worktrees/`) são agrupados.
- "Novo projeto" cria só neste computador; em máquina remota, a pasta precisa existir.
- Tirar um projeto vazio da lista não apaga nada do disco.
