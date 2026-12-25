# Plano de implementação: Temas e cores

**Branch**: `023-plano-e-tarefas` | **Data**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Resumo

Uma função pura recebe tema, tom e cor de destaque e devolve a lista completa de cores do app. O resto só
aplica essa lista: variáveis no CSS, tema do terminal, painel, bolha e página do celular. As cores fixas do
estilo viram variáveis que, no padrão, têm exatamente o valor de hoje.

## Contexto técnico

**Linguagem/versão**: TypeScript (React 19) e CSS; Rust só para a página do celular e o tema do sistema no Linux

**Dependências novas**: nenhuma (`zbus` já é usado no Linux)

**Armazenamento**: `aparencia` dentro de `cockpit.settings`, com `tema`, `cor`, `tomEscuro` e `tomClaro`; e
`koda.cores`, cópia das cores já calculadas, para abrir sem piscar

**Testes**: `node --test` para `tema-logic.ts`; `cargo test` para o CSS do celular; capturas do app real

**Restrições**: visual padrão idêntico ao atual; contraste do FR-005

## Verificação da constituição

| Princípio | Situação |
|---|---|
| I. Leve | ✅ Sem dependência. As cores são calculadas só quando a aparência muda. |
| II. Vários agentes | ✅ Vale para todos; a cor de cada agente é mantida. |
| III. Usa o que já tem | ✅ Só preferências locais. |
| IV. Identidade visual | ⚠️ Muda de sentido: emenda 2.0.0 no PR 1, aprovada com a spec. |
| V. Seguro | ✅ Permissão, erro e "Sem travas" não seguem o destaque. O celular só recebe cores validadas. |
| VI. Multiplataforma | ✅ Transparências com `rgb()` e variável, que funcionam no macOS 11. Tema do sistema conferido em cada plataforma. |
| Fluxo | ✅ Três PRs para a `devel`, com capturas. |

## Cores

| Grupo | O que é | Segue o destaque? |
|---|---|---|
| Fundo e texto | fundo, painéis, linhas, textos, menus, código, sombras | não; dependem do tema e do tom |
| Destaque cheio | fundo de botões, rosto, marcador: a cor exata da pessoa | sim |
| Destaque legível | textos, ícones, bordas e foco: a mesma cor, mais clara ou mais escura se faltar contraste | sim |
| Texto sobre o destaque | grafite ou branco, o que contrastar mais; preto quando nenhum dos dois chega a 4,5:1 | sim |
| Significado | permissão, erro, sucesso, alterações, realce de código, terminal | não; uma versão por tema |
| Agentes e sessões | cor de cada um, ajustada só onde faltar contraste | não |

O preto é necessário: num azul médio como `#0582c3`, grafite e branco param em 4,2:1. Com ele, o pior caso
fica em 4,58:1.

**Cores prontas**: Limão, Menta, Âmbar e Lilás (as de hoje), mais Azul, Turquesa, Rosa e Neve.

## Partes

| Parte | Onde | Papel |
|---|---|---|
| Regras | `src/tema-logic.ts` (novo, testado) | ler e validar o código da cor, contraste, ajuste, cores prontas, tons, lista final de cores, migração da configuração |
| Aplicação | `src/tema.ts` (novo) | aplica no documento, avisa as outras janelas e os terminais, acompanha o sistema, faz a prévia |
| Configuração | `src/settings.ts` | `aparencia`; sai `applyAccent` |
| Estilo | `src/App.css` | variáveis no lugar das cores fixas |
| Rosto | `src/components/KodaFace.tsx` | cor por variável; "erro" continua vermelho |
| Terminal | `src/components/Terminal.tsx` | tema trocado nos terminais abertos, sem recriar |
| Tela | `src/components/Aparencia.tsx` (novo) | tema, tom, cores prontas, seletor e voltar ao padrão |
| Seletor | `src/components/SeletorCor.tsx` (novo) | três controles (matiz, saturação, brilho) e o código |
| Abertura | `index.html` | aplica `koda.cores` antes do primeiro desenho |
| Sistema | `src-tauri/src/lib.rs`, `src-tauri/capabilities/` | barra de título no tema certo; no Linux, leitura do tema pelo portal se o WebKitGTK não informar |
| Celular | `src-tauri/src/celular/` | `/tema.css`, montado com as cores enviadas pelo app |

## Decisões

- **Migração**: sem `aparencia.cor`, vale o `accent` de hoje. O campo antigo fica guardado, para quem voltar
  de versão. Valor inválido vira o padrão só naquele campo.
- **Padrão idêntico**: as cores parecidas do escuro (`#f0c36b` e `#f2c25c`, por exemplo) não são unidas; cada
  uma vira variável com o seu valor.
- **Cores prontas**: um clique já vale. **Cor livre**: mostra a prévia na janela principal; **Usar esta cor**
  guarda e avisa as outras janelas. **Cancelar**, Esc ou sair da tela volta para a anterior.
- **Botão que some no fundo** (preto no escuro, branco no claro): ganha borda com o destaque legível.
- **Outras janelas**: aviso por evento do Tauri, que já é usado entre o painel e a janela principal.
- **Terminal**: o Koda troca só a paleta. Texto já escrito com as 16 cores padrão acompanha; cores próprias
  dos programas ficam.
- **Trilhas do seletor**: mostram a variação da cor, então são degradês. A emenda abre exceção só para elas.
- **Celular**: `/tema.css` aceita apenas nomes conhecidos e cores no formato `#rrggbb`. Em "Igual ao sistema",
  leva as duas versões e o celular escolhe. O logo continua verde.

## Ordem de entrega

1. **PR 1**: regras, destaque em tudo, seletor e constituição (histórias 1 e 2).
2. **PR 2**: tema claro e do sistema (história 3).
3. **PR 3**: tons e celular (histórias 4 e 5).

Este PR traz só os documentos.

## Riscos

| Risco | Tratamento |
|---|---|
| WebKitGTK não informar ou não acompanhar o tema do sistema | conferir no começo do PR 2; alternativa: portal do sistema por `zbus` |
| Cor fixa esquecida | teste que falha se `App.css` tiver cor escrita fora do bloco de variáveis; no PR 1, vale para o verde da marca |
| Visual padrão mudar sem querer | captura das mesmas telas antes e depois, comparadas ponto a ponto |
| Regras repetidas no fim do `App.css` valerem no lugar das primeiras | conferir a cor final na tela, não só no arquivo |
| Prévia pesada ao arrastar | no máximo uma aplicação por quadro; terminais só ao guardar |

## Complexidade

A emenda ao princípio IV é a única mudança de regra. Sem ela, a cor livre pedida pelo dono não seria possível.
