# Plano

- **Tauri `unstable`**: é o que permite `Window::add_child`. Com mais de uma webview na janela, `WebviewWindow` deixa de valer para ela: os comandos recebem `Webview`, e `attention.rs` usa `get_window`.
- **`navegador.rs`**: abas por projeto, lugar, trava, downloads, janelinha de login e a parte real das ferramentas (`Reais`). Nunca chamar uma webview com `projetos` preso.
- **`navegador.js`**: ler e agir na página. **`navegador_inicio.js`**: trava, atalhos e console, em toda página. O console só é observado em endereços locais, para não parecer robô.
- **`navegador_agentes.rs`**: servidor MCP e permissões, agora sobre o trait `Paginas`, testado com uma página de mentira.
- **Painel**: reserva o lugar e avisa o Rust (100 ms + `ResizeObserver`); confere em pontos da área se algo abriu por cima.
- Saem agent-browser, Chrome, WebSocket e as dependências `reqwest`, `rustls`, `zip`, `tokio-tungstenite` e `futures-util`.
