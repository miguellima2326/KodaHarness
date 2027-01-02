# 032 · Navegador nativo

Troca o motor do navegador integrado (specs/030 e 031). O de antes era um Chrome sem janela que mandava imagens: ficava travado, e os buscadores pediam prova de que não era robô.

## O que muda

- A página é a webview do próprio sistema, encaixada no painel. Rola e responde como em qualquer navegador.
- Nada para baixar: já vem com o Koda. Em Extensões › Navegador dá para desligar o navegador ou só o uso pelos agentes.
- A busca volta a ser no Google.
- O arquivo que o site não mostra vai para a pasta de downloads.
- Login que abre janelinha (Google, GitHub) continua ligado à página que a abriu.

## O que continua

- Um navegador por projeto, com logins salvos e separados do navegador da pessoa.
- Agentes: mesmas ferramentas, permissão por site e Assumir controle (specs/031).

## Requisitos

- Página nenhuma fala com o Koda: capacidades por webview, comandos recusados pelo rótulo e endereços internos bloqueados.
- Conteúdo de site não liberado não chega ao agente, nem no meio de uma troca de página.
- O que o agente manda entra na página como dado (JSON), nunca como código.
- Menu ou janela do Koda por cima da página: ela se esconde e volta.
- O navegador baixado de antes e os logins dele são apagados na primeira abertura: o formato não serve mais.

## Limites

- O clique do agente é feito por código, e um site pode ignorá-lo: a pessoa assume o controle.
- `navegador_imagem` só existe no Linux.
- macOS: logins separados por projeto só a partir do 14.
- Quadros de outro site dentro da página não são lidos pelo agente, e a trava não os alcança.
- Com a página em foco, os atalhos do Koda não funcionam.
- Antigravity e sessões por SSH seguem de fora (specs/031).
