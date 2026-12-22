# Guia de validação: agentes em outra máquina

Pré-requisitos: uma máquina Linux acessível por chave (ex.: o PC da 3060), com Claude e/ou OpenCode instalados e logados lá.

```bash
pnpm test && (cd src-tauri && cargo test) && pnpm tauri dev
```

1. **Cadastro (H1)**: Configurações → Máquinas → Adicionar: nome "PC 3060", endereço `miguel-devel@192.168.1.3` → Testar. *Esperado*: conectado, Linux, Claude ✓, OpenCode ✓, Codex ✗.
2. **Máquina nova (FR-004)**: cadastre um endereço ainda fora do known_hosts. *Esperado*: impressão digital na tela; só conecta depois de confirmar.
3. **Erros (H1 cenário 2)**: endereço `ninguem@192.168.1.250`. *Esperado*: "a máquina não respondeu" em até 10 s.
4. **Sessão remota (H2)**: Nova sessão → Onde: PC 3060 → escolher uma pasta de lá → Claude → "rode hostname e liste os arquivos". *Esperado*: resposta com o nome do PC e os arquivos de lá; etiqueta "PC 3060" na barra lateral.
5. **Parar (SC-003)**: com o agente trabalhando, clique em parar; depois, no PC: `pgrep -fa claude`. *Esperado*: nada da sessão. Repita fechando o Koda.
6. **Terminal e alterações (H3)**: abra o terminal da sessão remota e rode `hostname`; peça ao agente para criar um arquivo e abra o painel. *Esperado*: nome do PC; diff do arquivo criado lá.
7. **Queda (FR-010)**: com a sessão aberta, derrube a rede por 1 minuto e volte. *Esperado*: aviso de conexão perdida; ao enviar de novo, a conversa continua.
