# Guia de validação

## Preparação do dono (uma vez, antes do PR 1)

1. Gerar a chave, com senha, fora do repositório:
   `pnpm tauri signer generate -w ~/.tauri/koda.key`
2. Guardar `koda.key` e a senha em um gerenciador de senhas. Sem elas não há como atualizar quem já instalou.
3. No GitHub, em Settings → Environments, criar `publicacao`. Em *Deployment branches and tags*, permitir só a
   branch `devel` e as tags `v*`.
4. Nesse ambiente, criar os segredos `TAURI_SIGNING_PRIVATE_KEY` (conteúdo de `koda.key`) e
   `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
5. Passar só o conteúdo de `koda.key.pub`, que vai para o `tauri.conf.json`. A chave privada nunca vai para a
   conversa com um agente.

6. Com o PR 1 na `devel` e os segredos criados: em Settings → Secrets and variables → Actions → *Variables*, criar
   `PUBLICAR` com o valor `sim`. Sem ela, a esteira de publicação não roda. Para a primeira versão sair sem novo
   merge: Actions → Publicar → *Run workflow*, na `devel`.

## Testes automáticos

```bash
pnpm exec tsc --noEmit && pnpm test
cd src-tauri && cargo test
```

## Esteira (PR 1)

1. Merge na `devel`: aparece `devel-v0.2.10xx` com `.sig`, e o `devel.json` aponta para ele. Anotar o tempo.
2. `releases/latest` continua na última estável.
3. Um PR gera o instalador do Windows sem acesso à chave.
4. Merge só com `.md`: nenhuma versão nova.

## App (PR 2), em Linux e Windows

1. **Um clique**: com a versão N instalada, publicar a N+1, clicar em **Atualizar** e conferir versão, sessões,
   rascunho e configurações.
2. **Ocupado**: pedir a atualização no meio de um turno. O turno termina inteiro e só então o Koda pede
   confirmação.
3. **Terminal**: com `sleep 600` rodando, o Koda avisa que ele será encerrado.
4. **Sem sobras**: depois de reabrir, nenhum agente antigo continua rodando.
5. **Recusas**: com um JSON de teste, usar arquivo alterado, assinatura de outra chave e assinatura de outra
   versão. Nada é instalado.
6. **Falhas**: sem internet, download cortado e pasta sem permissão. A versão atual continua abrindo.
7. **Canais**: Devel → Estável não volta versão; Estável não vê as do Devel.
8. **Links no AppImage**: abrir um link da conversa com o navegador fechado.

## Troca no PC do dono (PR 3)

1. Fechar o Koda.
2. Rodar `./scripts/instalar-linux.sh --canal devel`. O script copia a pasta de dados antes da troca e mostra
   onde ela ficou. Depois, escolher o canal Devel em Configurações → Geral.
3. Conferir sessões, configurações, ícone na barra, conversa com cada agente, terminal, avisos com botões e
   ícone flutuante.
4. Se os dados não aparecerem: restaurar a cópia e voltar com `./scripts/instalar-linux.sh --compilar`.
