# Contrato: comandos do app

Interface → Rust. Só a janela principal chama.

| Comando | Recebe | Devolve |
|---|---|---|
| `atualizacao_info` | nada | `{ versao, tipo }` |
| `atualizacao_procurar` | `canal` | `null` ou `{ versao, notas, data, pagina }` |
| `atualizacao_baixar` | nada | fim do download; progresso pelo evento `atualizacao-progresso` `{ baixado, total? }` |
| `atualizacao_cancelar` | nada | interrompe o download e apaga o arquivo |
| `atualizacao_instalar` | nada | só volta se der erro; se der certo, o app fecha e reabre |
| `terminais_ocupados` | nada | quantidade de terminais com comando rodando |
| `abrir_fora` | `alvo` | abre link ou `.md` permitido |

- `canal` fora de `estavel` e `devel` é recusado. A interface nunca envia endereço, chave ou caminho.
- `baixar` e `instalar` usam a última versão encontrada por `procurar`; sem ela, dão erro.
- `instalar` recusa os tipos que não atualizam no app.
- Erros chegam em português e sem caminho interno: sem internet, assinatura inválida, sem permissão, sem espaço.
- O Rust não sabe se há agente trabalhando: quem confere é a interface, logo antes de chamar `instalar`.
