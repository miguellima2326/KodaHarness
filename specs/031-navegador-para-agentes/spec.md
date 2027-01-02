# 031 · O agente usa o navegador

> O motor mudou em specs/032: a página agora é nativa e não há download.

Segunda parte do navegador integrado (specs/030). Pedido do dono: o agente usar o navegador, com "assumir controle".

## Histórias

1. **O agente usa, a pessoa vê.** Com o navegador instalado, o agente abre, lê, clica, escreve, rola, vê a imagem e o console. Na primeira vez da conversa o painel aparece sozinho (em janela estreita, só pelo globo).
2. **Assumir controle.** Enquanto o agente usa, o painel diz o que ele está fazendo e trava a página. "Assumir controle" libera para a pessoa e o agente espera; "Devolver" o deixa seguir. Na volta, o clique que estava esperando não é feito às cegas: ele lê a página de novo.
3. **Site novo pede permissão.** O pedido aparece na conversa. Permitir vale até o Koda fechar, Sempre vale para o projeto, Negar não abre. O que roda neste computador já começa liberado.

## Requisitos

- Nada é gravado na configuração dos agentes: as ferramentas existem só nas conversas abertas pelo Koda.
- O servidor só atende `127.0.0.1`, com um segredo por conversa, e recusa páginas da web. No Claude o segredo não aparece na linha de comando.
- A permissão vale para o site em que a página está, também depois de clique ou redirecionamento: conteúdo de site não liberado não chega ao agente.
- O Claude não pergunta de novo a cada clique: quem pergunta é o Koda, por site. "Sem travas" não pergunta.
- Fim do turno, interromper ou encerrar cancela os pedidos e devolve o controle.
- Dá para desligar em Extensões › Navegador.

## Limites

- **Antigravity fica de fora**: só aceita servidor gravado na configuração pessoal, com endereço fixo, e no modo usado pelo Koda ele não diz de qual conversa vem o pedido.
- Sessão por SSH não tem navegador.
- A permissão é do site da página. Imagens e scripts de outros endereços carregam, como em todo navegador.
- O agente não roda JavaScript, não baixa nem envia arquivos.
