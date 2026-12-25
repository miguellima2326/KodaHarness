# Plano de implementação: Atualização automática

**Branch**: `021-atualizacao-plano` | **Data**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Resumo

O app usa o atualizador oficial do Tauri, chamado por comandos próprios no Rust. Uma esteira nova
(`publicar.yml`) gera, assina e anuncia uma versão a cada merge na `devel` e a cada tag `v*`. Cada canal é
um arquivo JSON de endereço fixo no GitHub Releases. No Arch, `instalar-linux.sh` passa a instalar o
AppImage. Motivos e alternativas em [research.md](./research.md).

## Contexto técnico

**Linguagem/versão**: Rust 2024 (Tauri 2.13) e TypeScript (React 19)

**Dependências novas**: `tauri-plugin-updater` 2.14 (só Rust, sem o recurso `zip`) e `open` 5 (já vinha com o
plugin de links, que saiu). `tokio` e `libc` viram dependências diretas. Nenhuma nova no `package.json`.

**Armazenamento**: canal e verificação automática nas configurações do app (`localStorage`); arquivo baixado
na pasta de cache do app

**Testes**: `node --test` para a lógica pura do app e da esteira; `cargo test`; roteiro em
[quickstart.md](./quickstart.md)

**Metas**: aviso até 30 min depois do merge. Hoje a checagem leva cerca de 2 min e o instalador mais lento
(Linux), 11 min

**Restrições**: nada instala nem reinicia sem clique; chave privada fora do repositório, dos logs e dos PRs;
o executável cresce no máximo 3 MB (medir antes do PR)

## Verificação da constituição

| Princípio | Situação |
|---|---|
| I. Leve | ⚠️ Dependência nova, justificada abaixo. Uma consulta a cada 4 h; o download fica em disco, não na memória. |
| II. Vários agentes | ✅ A regra de "ocupado" usa o estado comum das sessões. |
| III. Usa o que já tem | ✅ GitHub Releases, sem servidor nem token. |
| IV. Identidade visual | ✅ Aviso na barra lateral com os componentes atuais, limão só no botão. |
| V. Seguro | ✅ Assinatura e versão conferidas; reinício sempre confirmado. |
| VI. Multiplataforma | ✅ Linux e Windows nos dois canais; macOS só no Estável e, até o teste em um Mac, pela página do release. |
| Fluxo | ✅ A esteira só publica depois do merge do dono; o Estável continua saindo como rascunho. |

Reavaliado depois do desenho: sem violações.

## Partes

| Parte | Onde | Papel |
|---|---|---|
| Atualizador | `src-tauri/src/atualizacao.rs` (novo) | procurar, baixar, instalar, reabrir, tipo de instalação |
| Links no AppImage | `src-tauri/src/ambiente.rs`, `src/abrir.ts` (novo) | abrir links e `.md` com o ambiente limpo (resto da FR-015) |
| Terminal ocupado | `src-tauri/src/pty.rs` | diz se há comando rodando nos terminais |
| Regras | `src/atualizacao-logic.ts` (novo, testado) | ocupado, quando procurar, o que mostrar, novidades desde a versão instalada |
| Ligação | `src/atualizacao.ts` (novo) | estado único, chamadas ao Rust, relógio de 4 h |
| Tela | `src/components/Atualizacao.tsx` (novo), `Sidebar.tsx`, `Settings.tsx` | aviso, progresso, novidades, canal e **Procurar atualização** |
| Versão e anúncio | `scripts/publicar-logic.mjs` e `scripts/publicar.mjs` (novos) | número da versão, novidades, JSON do canal, o que apagar |
| Esteira | `.github/workflows/publicar.yml` (novo), `build.yml` | publicar; `build.yml` perde as tags e o comentário "privado" |
| Instalação no Arch | `scripts/instalar-linux.sh` | baixa o AppImage; `--compilar` mantém o jeito atual |
| Documentos | `README.md`, `CLAUDE.md` | instalação, canais, como lançar versão |

Formatos em [contracts/anuncio.md](./contracts/anuncio.md) e [contracts/comandos.md](./contracts/comandos.md);
estados em [data-model.md](./data-model.md).

## Esteira `publicar.yml`

Roda em push na `devel` e em tag `v*`. Mudança só em `specs/` ou `.md` não gera versão, porque o app não muda.

1. **versao**: calcula canal, número e novidades.
2. **checar**: tipos e testes, como hoje.
3. **montar**: instaladores **sem a chave**, com a versão calculada. Devel: Windows e Linux. Estável: também macOS.
4. **assinar**: única etapa com a chave, no ambiente `publicacao` do GitHub, que só aceita `devel` e tags `v*`.
   Instala a CLI do Tauri sem rodar scripts de pacotes.
5. **anunciar**: cria o release com os arquivos e, por último, publica o JSON do canal. No Devel, apaga os
   releases `devel-v*` além dos 10 mais novos. No Estável, deixa tudo em rascunho para o dono publicar.

Uma publicação por vez em cada canal. Com vários merges seguidos, o GitHub mantém só a mais nova na espera.

## Ordem de entrega

1. **PR 1, esteira**: versão, assinatura, anúncio e limpeza. Conferir que o canal Devel sai certo.
2. **PR 2, app**: atualizador, aviso, configurações, espera dos agentes e links.
3. **PR 3, instalação**: `instalar-linux.sh`, README e troca no PC do dono.

O PR 1 depende de o dono criar a chave e o ambiente (passo a passo no [quickstart.md](./quickstart.md)). A
primeira versão estável com atualizador é a `0.3.0`; a primeira no canal Devel sai depois do PR 2.

## Riscos

| Risco | Tratamento |
|---|---|
| O AppImage traz um WebKit mais antigo e pode não ler os dados gravados pelo atual | cópia da pasta de dados antes da troca; conferir sessões e configurações com a cópia |
| Fechar no Windows pula a limpeza e deixa agentes soltos | encerrar agentes e terminais antes de o instalador abrir |
| Versão nova não abre | instalar à mão a anterior, que continua em Releases |
| Chave perdida ou vazada | senha na chave e backup fora do GitHub; se vazar, trocar a chave e reinstalar à mão |
| macOS sem assinatura da Apple | só liberar a atualização no app depois do teste em um Mac |

## Complexidade

| Item | Por que é preciso | Alternativa mais simples recusada |
|---|---|---|
| `tauri-plugin-updater` | baixar, conferir assinatura e trocar o app com volta em caso de erro, em 3 sistemas | código próprio: mais trecho sensível para manter |
| Etapa de assinatura separada | uma dependência comprometida no build não alcança a chave | assinar no `tauri build`: a chave fica exposta a todo o build |
