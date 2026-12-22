# Plano: preparar o worktree

## Decisões

- **Configuração** (`Preparacao`: copiar, preparar, rodar, limpar). Prioridade: `.koda/worktree.json` do repositório, depois a guardada no Koda (`settings.preparacoes[raiz]`), depois a sugerida pelos arquivos da raiz (`sugerir`). Na primeira vez, a sugerida aparece na criação da sessão e vira a do projeto ao confirmar (FR-003).
- **Copiar** (`copy_matching` no Rust): padrões relativos validados (sem `..`, sem caminho absoluto, só `*`/`?`), não sobrescreve, local em Rust e remoto por um `sh` curto via ssh.
- **Preparar e Rodar no terminal da sessão**: `rodarNoTerminal` abre o PTY sem precisar estar na tela e digita o comando; o fim é detectado por uma linha `[koda:<id>] terminou com código N` lida da saída (`observar`). O eco do comando tem `$?`, não número, então não conta.
- **Fila**: mensagens enviadas durante a preparação aparecem na conversa e são entregues juntas quando ela termina ("Enviar agora" solta antes).
- **Porta**: estável por caminho do worktree (`koda.portas`, a partir de 4100, de 10 em 10). Vai como `export PORT KODA_PORT` (sh) ou `$env:` (PowerShell). Vite/Astro ignoram `PORT`: a sugestão já põe `--port $KODA_PORT`.
- **Endereço**: lido da saída do Rodar (`urlsLocais`); na máquina remota, `localhost` vira o host dela.
- **Limpar**: `run_capture` no worktree antes de `git worktree remove`; erro aparece no aviso, sem impedir a remoção.

## Limites conhecidos

- Na máquina remota, servidores que só escutam `localhost` não abrem pelo link: o comando precisa de `--host`.
