# 030 · Navegador integrado (opcional)

> O motor mudou em specs/032: a página agora é nativa e não há download.

Pedido do dono: um navegador leve dentro do Koda, que a pessoa baixa ou não, e que os agentes também possam usar.

## Parte 1: o painel (esta entrega)

1. **Baixar só se quiser.** Extensões › Navegador mostra o tamanho, baixa com progresso e cancelar, atualiza e remove. O instalador do Koda quase não cresce.
2. **Ver a página ao lado da conversa.** O globo no topo abre o painel no lugar das alterações: endereço ou busca, voltar, avançar, recarregar, abas, largura de computador e "abrir no seu navegador".
3. **Usar de verdade.** Clique, arrastar, rolagem, teclado com acento, copiar, recortar e colar.
4. **Continuar logado.** Cada projeto tem o próprio navegador. Os logins ficam salvos até a pessoa apagar, no painel ou ao remover.

### Requisitos

- Só abre `http` e `https` pela barra de endereço. O motor é conferido por SHA-256; o Chrome vem do endereço oficial do Google.
- Se a pessoa já tem Chrome, Chromium, Brave ou Edge, só o motor é baixado.
- O perfil é separado do navegador da pessoa e fica numa pasta fechada aos outros usuários.
- O X do painel fecha o navegador; sair do Koda também. Escondido, ele se fecha depois de 1 hora parado.
- Copiar não lê campo de senha.

### Limites

- Conversas do mesmo projeto usam o mesmo navegador: dois não podem usar o mesmo perfil ao mesmo tempo.
- Não aparece em sessões por SSH: o `localhost` seria o deste computador, e não o da máquina.
- Alguns sites podem recusar um navegador sem janela.
- Sem som e sem extensões: a página chega como imagens.

## Parte 2: os agentes (próxima entrega)

1. **O agente usa o navegador do projeto**, nos quatro agentes, por MCP, e a pessoa vê no painel.
2. **Assumir controle.** Enquanto o agente mexe, o painel mostra isso e o botão "Assumir controle". O agente para de mexer na página; a pessoa faz o que precisa (um login, por exemplo) e usa "Devolver".
3. **Sites novos pedem permissão.** Só `localhost` começa liberado. A trava do motor não funciona com login salvo, então ela será do Koda.
