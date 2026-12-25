# Plano de implementação: Koda em janela pequena

**Branch**: `022-janela-pequena` | **Data**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Resumo

Uma função pura recebe a largura da janela e o que está aberto, e responde onde ficam a barra lateral e as
alterações. O React só aplica classes: barra, alterações, terminal e conversa continuam montados, então nada
reinicia nem se perde. Dentro de cada área, o CSS se ajusta ao espaço dela com *container queries*.

## Contexto técnico

**Linguagem/versão**: TypeScript (React 19) e CSS; no Rust, só `tauri.conf.json`

**Dependências novas**: nenhuma

**Armazenamento**: `localStorage`, chave `koda.barra` (`aberta` ou `recolhida`), usada só em janela larga

**Testes**: `node --test` para `layout-logic.ts`; capturas do app real em 480, 640, 860, 960, 1080 e 1280 px

**Restrições**: conversa com pelo menos 420 px quando há algo ao lado; em 1280 px o visual atual não muda

## Verificação da constituição

| Princípio | Situação |
|---|---|
| I. Leve | ✅ Sem dependência. Um `ResizeObserver`; a tela só redesenha quando o arranjo muda, não a cada pixel. |
| II. Vários agentes | ✅ Nada depende do agente. |
| III. Usa o que já tem | ✅ Não se aplica: não há serviço nem conta. |
| IV. Identidade visual | ✅ Grafite e limão atuais; animação de até 150 ms, desligada com `prefers-reduced-motion`. |
| V. Seguro | ✅ "Sem travas" mantém a cor; pedido de permissão aparece mesmo com algo por cima. |
| VI. Multiplataforma | ⚠️ *Container queries* pedem Safari 16 no macOS; sem elas, o app funciona com o layout de hoje. |
| Fluxo | ✅ Dois PRs para a `devel`, com capturas. |

## Regras do arranjo

Medidas: barra 290, conversa no mínimo 420, alterações no mínimo 360.

| Área | Regra |
|---|---|
| Barra lateral | janela com 710 px ou mais (290 + 420): ao lado, ou recolhida se a pessoa preferiu. Menor: gaveta, que começa fechada |
| Alterações | ao lado se a área principal tiver 780 px ou mais (420 + 360). Menor: por cima da conversa |
| Largura das alterações ao lado | `min(46%, 620px, área − 420px)`, sem descer de 360 |
| Terminal | `min(altura escolhida, 50% da área da conversa)`; a altura escolhida não muda |

O que isso dá, com a barra e as alterações abertas:

| Janela | Área principal | Alterações |
|---|---|---|
| 1280 | 990 | ao lado |
| 1080 | 790 | ao lado, com 363 px; a conversa fica com 427 |
| 960 | 670 | por cima; com a barra recolhida, ao lado |
| 860 | 570 | por cima |
| 640 e 480 | a janela toda | por cima |

A barra não se recolhe sozinha para dar lugar às alterações: em 960 px, quem decide é a pessoa, com Ctrl+B.

## Partes

| Parte | Onde | Papel |
|---|---|---|
| Regras | `src/layout-logic.ts` (novo, testado) | `arranjo()`: largura e estado → barra e alterações; o que Esc fecha; quando Ctrl+B vale |
| Medida | `src/layout.ts` (novo) | mede a janela e calcula a área principal (janela menos a barra ao lado); guarda a preferência |
| Barra lateral | `App.tsx`, `Sidebar.tsx` | botão de recolher, gaveta com fundo escurecido, fechar ao escolher sessão |
| Botão da barra | `src/components/BotaoBarra.tsx` (novo) | aparece com a barra fora da tela, em todas as telas; conta sessões esperando e avisa de atualização |
| Cabeçalho | `App.tsx`, `src/components/MenuMais.tsx` (novo) | em área estreita, Rodar, Preparação, Terminal e Encerrar vão para "⋯"; Alterações e Parar ficam |
| Caixa de mensagem | `Composer.tsx`, `Select.tsx`, `App.css` | ícones no lugar dos textos; `aria-label` e `title` com o nome escolhido |
| Alterações | `src/components/Changes.tsx`, `App.css` | por cima, com fechar e a faixa "O agente está esperando você · **Ver**" |
| Rolagem | `src/rolagem.ts` (novo) | ao mudar a largura, mantém o fim da conversa ou o trecho que estava sendo lido |
| Teclado | `src/foco.ts`, `src/atalho.ts` | o que está coberto fica `inert` e não recebe tecla nem atalho |
| Projetos | `App.css` | a branch encolhe antes do nome |
| Outras telas | `Settings.tsx`, `Extensions.tsx`, `SpecsView.tsx`, `CompareView.tsx`, `App.css` | história 5 |
| Tamanho mínimo | `src-tauri/tauri.conf.json` | 480 × 480, na última tarefa |

## Decisões

- **Esc**: fecha uma camada por vez, da mais alta para a mais baixa: lista ou janela de diálogo, gaveta,
  alterações. Só sem nenhuma delas o Esc chega à caixa de mensagem, onde interrompe o agente. No terminal, vai
  para o programa. Num comentário em escrita, tira o foco do campo sem fechar nem apagar.
- **Ctrl+B**: com o foco no terminal, vai para o terminal. No macOS, Cmd+B vale também ali, porque o terminal
  não o usa.
- **Foco**: ao abrir a gaveta, vai para ela; ao fechar, volta para a caixa de mensagem.
- **Fechar as alterações por cima**: só esconde. Os comentários ainda não enviados continuam lá, e a preferência de
  janela larga não muda. Ao entrar numa sessão em janela estreita, aparece a conversa.
- **Pedido de permissão**: não fecha nada sozinho. Aparece a contagem no botão da barra e a faixa nas
  alterações.
- **Comparar**: em área estreita, abas com o estado de cada agente; as colunas escondidas continuam montadas.
- **Configurações, Extensões e Agentes**: Esc também fecha uma camada por vez; num campo, só sai dele. Em Configurações
  o Esc passa a funcionar (o botão já prometia).
- **Specs**: a lista e o documento ficam montados; a tela mostra um deles, com **Voltar**.

## Ordem de entrega

1. **PR 1**: regras, barra, caixa, cabeçalho, alterações, terminal e nome do projeto (histórias 1 a 4, FR-007).
2. **PR 2**: outras telas e, por último, o tamanho mínimo (histórias 5 e 6).

Este PR traz só os documentos. Os dois saem na 0.4.0; no canal Devel, chegam a cada merge.

## Riscos

| Risco | Tratamento |
|---|---|
| Layout piscando entre ao lado e por cima | a decisão usa só a largura da janela e o estado da barra, nunca o tamanho do próprio painel |
| Terminal redesenhando a cada pixel | manter o ajuste atual do xterm e conferir com um programa de tela cheia aberto |
| `container-type` muda o posicionamento de menus e janelas internas | aplicar só na caixa, no cabeçalho e nas páginas; conferir menus e diálogos em cada captura |
| Esc interromper o agente por engano | testes das camadas e roteiro com agente trabalhando |
| Gerenciador de janelas ignora o tamanho mínimo (lado a lado no Linux) | abaixo de 480 px não há garantia, mas enviar e parar continuam visíveis |

## Complexidade

Sem violações a justificar.
