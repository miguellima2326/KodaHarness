# Plano

- **Motor**: agent-browser 0.45.1 (Apache-2.0), versão fixa e SHA-256 por sistema, com o `chrome-headless-shell` estável.
- **Rust** (`src-tauri/src/navegador.rs`): baixar, trocar, remover, comandos do motor e a ponte das imagens por WebSocket. O motor recusa páginas web nesse canal, por isso a ponte fica no Rust. Uma imagem por vez, com confirmação: se a tela atrasa, ele pula imagens.
- **Interface**: `src/navegador-logic.ts` (puro, testado), `src/navegador.ts` (estado e ordem dos pedidos), `src/components/Navegador.tsx` (painel e cartão).
- **Dependências**: `reqwest` e `rustls` já vinham com o updater. Novas: `tokio-tungstenite`, `futures-util` (já transitiva) e `zip`.

## O que o motor ensinou

- O canal de teclas descarta textos de 4 ou mais unidades: texto curto vai letra a letra, e o longo pelo comando de texto.
- Aba aberta por um clique só aparece depois de um comando: o painel pergunta logo após o clique.
- `--allowed-domains` recusa perfil salvo.
