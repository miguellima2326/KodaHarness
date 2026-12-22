# Plano de implementação: todos os agentes no mesmo nível

**Branch**: `003-agentes-por-igual` | **Data**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

## Resumo

Uma tela **Agentes prontos?** com a situação de cada agente e botões Instalar/Entrar que rodam as receitas oficiais no terminal embutido (local ou remoto); a aba **MCP** das Extensões com seletor de agente (listar/adicionar/remover pelo CLI de cada um; OpenCode remove editando o arquivo); e comandos "/" do Antigravity a partir dos `SKILL.md`. Detalhes em [research.md](./research.md).

## Contexto técnico

**Linguagem/versão**: TypeScript 5 / React 19; Rust (Tauri 2) só para editar JSON local/remoto

**Dependências principais**: nenhuma nova

**Armazenamento**: flag "primeiros passos já vistos" e situação verificada (cache) no `localStorage`; MCP sempre na configuração de cada agente

**Testes**: `pnpm test`, `cargo test`, CLIs reais com configuração temporária

**Plataforma alvo**: Linux, Windows, macOS (receitas por sistema); máquinas remotas Linux (spec 002)

**Tipo de projeto**: app desktop (Tauri)

**Metas de desempenho**: verificação dos quatro agentes em paralelo < 5 s; nada roda em segundo plano com a tela fechada

**Restrições**: nunca ler/guardar segredo (login sempre no CLI oficial, dentro do PTY); comando visível antes de rodar

**Escala/escopo**: 4 agentes × N máquinas

## Verificação da constituição

| Princípio | Situação |
|---|---|
| I. Leve | ✅ Sem dependência nova; verificação só com a tela aberta. |
| II. Vários agentes | ✅ É o objetivo: os quatro ganham situação, MCP e comandos "/". |
| III. Usa o que o usuário já tem | ✅ Instaladores e logins oficiais; MCP gravado pelo CLI de cada agente. |
| IV. Identidade visual | ✅ Cartões no estilo das Configurações; face do Koda na tela de boas-vindas. |
| V. Seguro por padrão | ✅ Segredos só dentro do CLI oficial; comandos visíveis; remoção de MCP com confirmação; edição de JSON recusa arquivo com comentários. |
| VI. Multiplataforma | ✅ Receitas por sistema (PowerShell no Windows). |

Reavaliado depois do desenho: sem violações.

## Estrutura

```text
src/
├── agents-logic.ts        # NOVO (puro): receitas, situação, parsers de MCP, args de add, frontmatter de skills
├── agents.ts              # NOVO: verificar situação (local/remoto), MCP por agente, skills do agy
├── engines/agy.ts         # onStarted: carrega comandos "/" das skills
├── components/
│   ├── AgentsSetup.tsx    # NOVO: tela Agentes prontos? (cartões + terminal)
│   ├── Terminal.tsx       # abrir terminal já com um comando
│   ├── Extensions.tsx     # aba MCP com seletor de agente
│   ├── Sidebar.tsx        # atalho para a tela
│   └── Settings.tsx       # atalho para a tela
└── App.tsx                # abre a tela na primeira vez sem agente pronto

src-tauri/src/files.rs     # NOVO: remover chaves de um JSON local ou remoto (OpenCode)
tests/agents.test.ts       # NOVO
```
