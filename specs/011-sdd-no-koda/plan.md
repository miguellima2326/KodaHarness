# Plano: SDD dentro do Koda

- Regras puras em `src/sdd-logic.ts`: features a partir de `git ls-files` (versionados e novos) de `specs/`, tarefas pelas caixas de `tasks.md`, etapa e próximo passo, status da spec (aprovar), mensagem de cada passo.
- Agentes por igual: o Claude recebe `/speckit-<passo>` (verificado: as skills do projeto aparecem como comandos no modo stream-json). Codex, Antigravity e OpenCode recebem o texto da skill do projeto (`.claude/skills/speckit-*/SKILL.md` e outros lugares onde o Spec Kit instala), sem o cabeçalho e com `$ARGUMENTS` trocado. Na conversa a mensagem aparece resumida ("Planejar (Spec Kit)") com as instruções num detalhe.
- Os scripts do Spec Kit acham a feature atual pelo `.specify/feature.json`: o Koda grava a feature escolhida ali antes de cada passo. Se o checkout está em outra branch, a tela avisa.
- "Aprovar e planejar" troca a linha **Status** da spec por "Aprovada em <data>" e manda o plano.
- Lê só a pasta do checkout (`--show-toplevel`), para ver os arquivos da branch da feature; atualiza a cada 4 s (15 s em máquina remota) enquanto a tela está aberta.
- Instalar: o comando oficial do README do Spec Kit, digitado no terminal de uma sessão do projeto (a pessoa vê e responde o que ele perguntar). Não foi rodado nos testes.
- Abrir o arquivo no editor: permissão do opener limitada a `$HOME/**/*.md`.
