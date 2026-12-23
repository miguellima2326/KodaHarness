# Plano: ajustes do uso real

- Comandos: os locais (`/cost`, `/context`) já chegam como mensagem do assistente; só faltava tratar `conversation_reset` (`/clear`).
- Fila do lado do Koda (igual para todos os motores e dá para tirar da fila), entregue quando o turno termina.
- Anexos: arrastar usa o evento de drag-and-drop do Tauri (vem com o caminho); imagem vai como bloco `image` base64 no Claude; nos outros motores vai o caminho (print colado é salvo em pasta temporária).
- Sessão remota: só imagens no Claude; arquivos locais não existem na outra máquina.
- Ícone flutuante: janela 60×60 sem bordas e transparente (menos no macOS); a telinha é outra janela. O app principal manda o estado por evento.
- Linux: no Wayland o sistema não permite "sempre por cima" nem escolher posição; no X11 funciona.
