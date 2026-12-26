# Constituição do Koda (KodaHarness)

## Princípios

### I. Leve antes de tudo
O Koda existe porque o app desktop do Claude é pesado. Toda funcionalidade precisa justificar o custo em memória, CPU e tamanho do instalador. Trabalho pesado (processos, arquivos, git, PTY) fica no Rust; a interface React só desenha. Nada de dependências grandes quando uma solução simples resolve.

### II. Vários agentes, nenhum favorito
Claude Code, Codex, Antigravity (agy) e OpenCode são cidadãos de primeira classe. Cada um conversa pelo seu protocolo nativo (stream-json, ACP, etc.) atrás da interface `Adapter`. Uma função nova deve funcionar para todos os agentes ou declarar explicitamente por que é exclusiva de um deles. Comandos `/`, MCP e plugins de cada agente são respeitados, não reinventados.

### III. Usa o que o usuário já tem
O Koda não guarda chaves de API nem cobra por nada: usa os CLIs já instalados e logados (assinatura Claude Pro, camadas gratuitas do Codex/OpenCode). Histórico do Claude é lido de `~/.claude/projects` sem ser alterado. Dados próprios do Koda ficam na pasta de dados do app.

### IV. Identidade visual própria
O padrão do Koda é grafite neutro (#17181C) com o verde-limão da marca (#B6F23C) só nos destaques. A pessoa pode trocar a cor de destaque, o tema e o tom do fundo; o texto continua legível em qualquer escolha, e avisos de permissão, erros e "Sem travas" mantêm cores próprias. O que o Koda oferece pronto nunca é laranja nem lembra o Claude; quem quiser essa cor escolhe por conta própria. Proibido: neon, degradês (exceto a trilha do seletor de cor, que mostra a própria escala), brilhos, ícones coloridos, dropdowns nativos do sistema. Ícones monocromáticos. O rosto do Koda (`KodaFace`) mostra o estado da sessão e segue a cor de destaque; o logo e o ícone do app continuam verde-limão.

### V. Seguro por padrão
Permissões dos agentes são pedidas na conversa e nunca aprovadas sozinhas, a não ser no modo escolhido pelo usuário. Ações destrutivas (apagar, descartar alterações, `git` que reescreve histórico) pedem confirmação. Variáveis `CLAUDECODE`/`CLAUDE_CODE_*` herdadas são removidas ao iniciar processos.

### VI. Multiplataforma
Linux é a plataforma principal, mas o código não pode quebrar macOS e Windows: caminhos com `std::path`, executáveis `.exe/.cmd` no Windows, sem depender de shell específico na interface.

## Padrões técnicos

- Stack: Tauri 2 (Rust) + React 19 + TypeScript + Vite, gerenciado com pnpm.
- Interface toda em português do Brasil.
- `pnpm exec tsc --noEmit` e `cargo check` precisam passar antes de abrir PR; lógica nova não trivial (parsers, protocolos) ganha teste.
- Mudanças visuais são conferidas com captura de tela antes do PR.

## Fluxo de trabalho

- Desenvolvimento guiado por especificação (Spec Kit): `/speckit-specify` → `/speckit-clarify` (se houver dúvidas) → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`. Correções pequenas e óbvias podem pular direto para a implementação, mas ainda em branch própria.
- Branches: `main` (estável) e `devel` (integração). Todo trabalho sai de `devel` numa branch própria (`feat/…`, `fix/…`, `chore/…` ou a branch numerada da spec) e volta para `devel` por pull request. `devel` vai para `main` por PR quando estiver estável.
- Ninguém faz merge sozinho: o dono do projeto abre, revisa, aprova e faz o merge de cada PR.
- Commits e PRs usam somente a identidade git do dono do projeto, sem `Co-Authored-By` ou qualquer atribuição a ferramentas de IA.

## Governança

Esta constituição vale acima de qualquer outra prática do repositório. Mudanças nela são feitas por PR, com o motivo descrito, e sobem a versão: MAJOR quando um princípio muda de sentido, MINOR quando um princípio é adicionado, PATCH para ajustes de texto.

**Versão**: 2.0.0 | **Ratificada**: 2026-12-21 | **Última alteração**: 2026-12-25 (princípio IV: a pessoa escolhe as cores; specs/023)
