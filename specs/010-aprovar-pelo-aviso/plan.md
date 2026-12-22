# Plano: aprovar ou negar pelo aviso

- O plugin de avisos do Tauri não tem botões no desktop. Comando próprio `aviso_com_botoes` (`src-tauri/src/aviso_botoes.rs`):
  - **Linux**: `org.freedesktop.Notifications.Notify` com `actions` pelo zbus (já usado no número do ícone); uma thread escuta `ActionInvoked` e emite `aviso-acao { chave, acao }`. Corpo escapado (o servidor lê marcação). Só usa botões se `GetCapabilities` tiver `actions`.
  - **Windows**: `tauri-winrt-notification` (já vinha com o plugin) com `add_button` e `on_activated`; id do app como o plugin faz.
  - Outros sistemas: devolve `false` e a interface manda o aviso comum.
- Verificado no KDE Plasma 6: os botões aparecem; **o Plasma tira os botões quando quem mandou sai do barramento**, por isso a conexão fica guardada pelo app inteiro.
- Interface: o aviso de permissão leva `pedido { chave, botoes }`; pedidos não são agrupados. Ao clicar, a resposta só vale se o pedido ainda estiver aberto e não for arriscado (checado de novo na hora); senão abre a sessão. A conversa mostra "pelo aviso"/"pela fila de pedidos".
- Arriscado = regras em `aprovar-logic.ts`, só na posição de comando (evita `grep -r sudo`), mais escrita fora da pasta do projeto.
