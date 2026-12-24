# Plano

| Parte | Onde | Papel |
|---|---|---|
| Servidor | `src-tauri/src/celular/servidor.rs` | pareamento, credenciais, `Host`/`Origin`, repasse. Sem Tauri, testado por HTTP. |
| Ponte | `src-tauri/src/celular/mod.rs` | redes, ligar/desligar, QR, eventos para a interface |
| Página | `src-tauri/src/celular/pagina.{html,js,css}` | consulta a cada 1 s; tudo como texto |
| Regras | `src/celular-logic.ts` | o que vai para o celular e o que ele pode pedir (testado) |
| App | `src/celular.ts`, `src/components/Celular.tsx` | publica, executa comandos, configurações e aceite |

Dependências novas (pequenas): `tiny_http`, `qrcode`, `if-addrs`, `sha2`.

Consulta periódica em vez de conexão aberta: mais simples, e remover um aparelho vale na hora.
Porta 47123, só no IP escolhido. No arquivo `celular.json` fica só o hash de cada credencial.
