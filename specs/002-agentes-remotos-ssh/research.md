# Pesquisa (Fase 0): agentes em outra máquina (SSH)

Testado contra o PC da 3060 (Arch, zsh, OpenSSH 10.6 no cliente) em 2026-12-22.

## 1. Transporte

- **Decisão**: usar o cliente `ssh` do sistema (OpenSSH: Linux/macOS nativo, Windows 10+ já traz `ssh.exe`). Os protocolos dos agentes (stream-json do Claude/agy, ACP do OpenCode/Codex) são linhas em stdin/stdout, e passam por `ssh -T` sem mudança.
- **Motivo**: princípio III (usar o que a pessoa já tem): herda `~/.ssh/config`, apelidos, chaves, agente SSH, ProxyJump e VPN. O Koda não guarda senha nem chave (FR-003).
- **Alternativas rejeitadas**: biblioteca SSH embutida no Rust (`russh`/`ssh2`): reimplementar config, agente e known_hosts, mais peso; servidor próprio do Koda na máquina remota: instalar algo lá, contra o princípio I.
- **Opções sempre usadas**: `-T -o BatchMode=yes -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=3`. `BatchMode` garante que o ssh nunca pede senha nem confirmação no meio (falha com mensagem que o Koda traduz).

## 2. PATH da máquina remota

- **Observado**: no PC, `claude` fica em `~/.local/bin`, que só entra no PATH pelo `~/.zshrc` (shell interativo). Um `ssh host comando` não lê o `.zshrc` e diria "não instalado".
- **Decisão**: no teste da máquina, capturar uma vez o PATH do shell interativo de login (`$SHELL -lic 'printf "KODA_PATH=%s\n" "$PATH"'`, lendo só a linha marcada, porque o shell interativo pode imprimir outras coisas) e guardá-lo no cadastro. Todo comando remoto exporta esse PATH antes de rodar.
- **Alternativa rejeitada**: rodar todo comando dentro de `zsh -lic`: o shell interativo pode escrever na saída (temas, avisos) e corromper o protocolo JSON; e é mais lento.

## 3. Formato do comando remoto

O ssh entrega o comando ao shell da pessoa (zsh). Para ter sempre sintaxe POSIX: `exec /bin/sh -c '<script>'`, com cada valor entre aspas simples (escapadas). Script:

```sh
printf 'KODA_PID %s\n' $$ >&2      # só nas sessões de agente
cd -- '<pasta>' || { echo "pasta não encontrada" >&2; exit 97; }
export PATH='<PATH capturado>' CHAVE='valor' ...
exec '<programa>' '<arg>' ...
```

## 4. Encerrar o agente remoto

- **Observado**: o comando recebido pelo sshd é líder de sessão e de grupo (`pid = pgid = sid`), e **processos continuam vivos na máquina remota depois que a conexão SSH fecha** (teste com `sleep` em segundo plano).
- **Decisão**: o script anuncia `KODA_PID <n>` na saída de erro; o Rust guarda esse número (sem repassar a linha para a interface). Ao parar, ou ao fechar o Koda, roda `ssh host kill -TERM -- -<n>` e, 2 s depois, `kill -KILL -- -<n>`, e só então encerra o ssh local (SC-003). Ao fechar o Koda, espera no máximo 3 s por máquina.
- **Reforço**: fechar o ssh também fecha o stdin do agente, que encerra sozinho na maioria dos casos.

## 5. Várias chamadas rápidas (painel de alterações)

- **Problema**: o painel roda 4–5 comandos git a cada 8 s; cada `ssh` novo custa um handshake.
- **Decisão**: em Linux/macOS, multiplexar: `-o ControlMaster=auto -o ControlPath=<pasta privada>/koda-%C -o ControlPersist=60`, com a pasta em `$XDG_RUNTIME_DIR` (só do usuário) ou na pasta temporária. No Windows (o `ssh.exe` não tem ControlMaster), cada chamada abre a sua conexão.

## 6. Identidade da máquina (known_hosts)

- **Decisão**: com `BatchMode`, uma máquina desconhecida falha com "Host key verification failed". O teste então busca as chaves (`ssh-keyscan` no host/porta resolvidos por `ssh -G`), mostra a impressão digital e, só com a confirmação da pessoa, acrescenta **exatamente essas linhas** ao `~/.ssh/known_hosts`. Não usar `StrictHostKeyChecking=accept-new`, que aceitaria uma chave diferente da mostrada.
- Chave mudada ("REMOTE HOST IDENTIFICATION HAS CHANGED"): recusar e explicar (FR-004).

## 7. Onde a pasta remota vive no Koda

- **Decisão**: a pasta de uma sessão remota é guardada como `ssh://<id-da-máquina>/<caminho absoluto>`. Assim, sessões salvas, terminal, git e painel carregam a máquina junto, sem mudar o formato salvo; o id (e não o endereço) aparece na pasta porque o endereço pode mudar (o IP do PC mudou de .7 para .3 via DHCP).
- A tradução acontece num ponto só: `src/remote.ts` resolve o id para `{ target, path }` e as chamadas ao Rust (`start_process`, `run_capture`, `pty_open`) recebem `remote` à parte.
- `src/git.ts`: tira a marcação da pasta e dos argumentos ao chamar o git e devolve caminhos (raiz, worktree) já marcados.

## 8. Terminal remoto

- **Decisão**: o PTY local roda `ssh -tt <alvo> "cd '<pasta>' && exec \"$SHELL\" -l"`. Interativo, então pode usar o shell da pessoa com o `.zshrc` normal.

## 9. Escolher pasta remota

- **Decisão**: listar subpastas com `find <pasta> -mindepth 1 -maxdepth 1 -type d -printf '%f\n'` (GNU, ok para remoto Linux), num navegador simples dentro do Koda. Começa na pasta pessoal remota (capturada no teste).

## 10. Testes

- Lógica pura (`src/remote-logic.ts`: montar/ler `ssh://`, aspas do shell, leitura da saída do teste, tradução das mensagens de erro do ssh) com `node --test`.
- Rust: teste de unidade do montador de script e das aspas.
- Ponta a ponta contra o PC da 3060 pelo `quickstart.md`.
