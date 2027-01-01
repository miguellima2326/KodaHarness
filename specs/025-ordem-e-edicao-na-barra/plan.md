# Plano

- `src/ordem-logic.ts` (puro, testado): aplica a ordem guardada, põe o item na posição e junta com a ordem antiga.
  Guardada em `localStorage`, chave `koda.ativas.ordem`, com o id do agente quando existe.
- `Sidebar`: arraste com eventos de ponteiro. O arrastar do HTML não serve: o Tauri já captura esse evento para
  soltar arquivos na conversa.
- `MenuSessao` ganha o modo `naBarra`, sem a janela por cima.
