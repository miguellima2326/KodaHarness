# Plano de implementação: agentes em outra máquina (SSH)

**Branch**: `002-agentes-remotos-ssh` | **Data**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

## Resumo

Cadastrar máquinas (Configurações → Máquinas) e rodar sessões nelas: o agente, o terminal e o git rodam na máquina remota pelo `ssh` do sistema, com o protocolo dos agentes passando sem mudança por stdin/stdout. A pasta de uma sessão remota é `ssh://<id>/<caminho>`; um módulo traduz isso para `{ target, path }` antes de chamar o Rust. Detalhes e testes de campo em [research.md](./research.md).

## Contexto técnico

**Linguagem/versão**: Rust (Tauri 2) e TypeScript 5 / React 19

**Dependências principais**: nenhuma nova. Ferramentas externas: `ssh` e `ssh-keyscan` (OpenSSH) no computador local; na máquina remota, `sh`, `find`, `kill` (Linux) e os agentes

**Armazenamento**: cadastro de máquinas nas configurações (`localStorage`, junto das outras); `~/.ssh/known_hosts` só com confirmação

**Testes**: `pnpm test` (lógica pura), `cargo test` (montagem do script), quickstart contra o PC da 3060

**Plataforma alvo**: Koda em Linux/Windows/macOS; máquina remota Linux

**Tipo de projeto**: app desktop (Tauri)

**Metas de desempenho**: teste de conexão < 10 s (FR-002); primeira resposta remota ≤ +2 s que a local (SC-002); painel de alterações sem novo handshake a cada chamada (multiplexação, research §5)

**Restrições**: nunca pedir/guardar senha (BatchMode); nunca aceitar chave de máquina sem confirmação; não deixar processo remoto vivo (SC-003)

**Escala/escopo**: algumas máquinas; várias sessões simultâneas por máquina

## Verificação da constituição

| Princípio | Situação |
|---|---|
| I. Leve | ✅ Sem dependência nova; usa o `ssh` do sistema. |
| II. Vários agentes | ✅ Vale para os quatro agentes: o transporte é o mesmo stdin/stdout. |
| III. Usa o que o usuário já tem | ✅ Chaves, `~/.ssh/config`, apelidos e VPN da pessoa; agentes já instalados na máquina remota. |
| IV. Identidade visual | ✅ Reusa Configurações, `Select` e modal; a máquina aparece como etiqueta discreta. |
| V. Seguro por padrão | ✅ Sem senha; confirmação de impressão digital; aspas em todos os valores do comando remoto; encerramento do grupo de processos. |
| VI. Multiplataforma | ✅ `ssh.exe` no Windows (sem multiplexação, documentado). Remoto só Linux nesta versão, como diz a spec. |

Reavaliado depois do desenho: sem violações.

## Estrutura do projeto

```text
src-tauri/src/
├── remote.rs        # NOVO: montar comando ssh, aspas, sondar máquina, chaves do host, matar grupo remoto
├── engine.rs        # start_process/run_capture/stop/kill_all aceitam `remote`
├── pty.rs           # pty_open aceita `remote`
└── lib.rs           # registra os comandos novos

src/
├── remote-logic.ts  # NOVO: puro (ssh://, leitura do teste, mensagens de erro)
├── remote.ts        # NOVO: máquinas nas configurações, resolver pasta → { target, path }, sondar/confiar
├── settings.ts      # `machines` nas configurações
├── git.ts           # chama o git na máquina certa; devolve caminhos marcados
├── github.ts        # gh na máquina certa
├── engines/acp.ts   # manda ao agente o caminho sem a marcação
├── App.tsx          # start_process com `remote`; aviso de conexão perdida
└── components/
    ├── Machines.tsx         # NOVO: seção Máquinas nas Configurações
    ├── RemoteFolderPicker.tsx # NOVO: navegar pastas remotas
    ├── NewSession.tsx       # escolher onde rodar
    ├── Sidebar.tsx          # etiqueta da máquina
    ├── Terminal.tsx         # pty com `remote`
    └── Settings.tsx         # encaixa Máquinas

tests/remote.test.ts # NOVO
```

**Decisão de estrutura**: mantém a separação já usada no GitHub (lógica pura testável + módulo que chama processos + componentes).
