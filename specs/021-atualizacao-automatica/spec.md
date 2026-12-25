# 021 · Atualização automática

**Branch**: `021-atualizacao-automatica` · **Status**: rascunho, aguardando o dono

Pedido do dono: o Koda muda muito e toda vez é preciso pegar um build novo à mão. Facilitar as
atualizações.

Hoje: o app não sabe que existe versão nova; merge na `devel` não gera instalador; o release sai como
rascunho e só com tag; a versão continua `0.2.2` mesmo com muita coisa nova na `devel`.

## Histórias e cenários

### 1. Atualizar com um clique (P1)
1. Com uma versão nova publicada, o Koda mostra um aviso discreto na barra lateral, com o número da
   versão e o que mudou.
2. A pessoa clica em **Atualizar**, vê o progresso, e o Koda reabre na versão nova com as mesmas
   sessões, rascunhos e configurações.
3. Em **Depois**, o aviso daquela versão some até o Koda ser aberto de novo.

Teste: com a versão N instalada, publicar a N+1 e chegar nela sem abrir o navegador nem o terminal.

### 2. Receber cada mudança da `devel` (P1)
1. Em Configurações → Geral, a pessoa escolhe o canal: **Estável** (padrão) ou **Devel**.
2. No canal Devel, cada merge na `devel` que passa na checagem vira uma versão nova, sem passo manual.
3. No Estável, só chegam as versões lançadas com tag `v*`, depois que o dono publica o rascunho.

Teste: um merge na `devel` aparece como atualização no canal Devel e não aparece no Estável.

### 3. Não perder trabalho (P1)
1. Com agente trabalhando, pedido de permissão aberto ou fila com mensagem, **Atualizar** baixa a versão
   e mostra "Atualiza quando os agentes terminarem", com a opção de cancelar.
2. Quando tudo termina, o Koda avisa e pede a confirmação antes de reiniciar.
3. Comando em execução no terminal embutido também conta: o Koda avisa que ele será encerrado.

Teste: pedir a atualização no meio de um turno e conferir que ele termina inteiro.

### 4. Conferir na hora (P2)
Em Configurações → Geral aparecem a versão instalada, o canal, a última verificação e o botão
**Procurar atualização**, que responde com "Você está na versão mais recente", a versão nova ou o erro.

### Casos de borda
- Sem internet ou GitHub fora do ar: a verificação automática falha em silêncio; a manual mostra o motivo.
- Download interrompido, disco cheio ou assinatura inválida: nada é instalado e a versão atual continua
  funcionando.
- Sem permissão de escrita no local do app: explica e oferece o link do instalador.
- Vários merges seguidos: oferece direto a mais nova, sem passar pelas do meio.
- Build de uma plataforma falhou: ela não recebe aviso de uma versão que não existe para ela.
- Troca de Devel para Estável: continua na versão atual até sair uma estável mais nova. Não volta versão.
- Koda aberto com `pnpm tauri dev`: não procura atualização.

## Requisitos

### No app
- **FR-001** Procurar atualização ao abrir e a cada 4 horas, sem atrasar a abertura.
- **FR-002** Nunca instalar nem reiniciar sem clique da pessoa.
- **FR-003** Mostrar versão e novidades como texto formatado, sem executar HTML.
- **FR-004** Não reiniciar com agente trabalhando, permissão pendente ou fila com mensagem.
- **FR-005** Manter sessões, rascunhos, configurações e canal depois da atualização.
- **FR-006** Permitir escolher o canal e desligar a verificação automática.

### Na publicação
- **FR-007** Cada merge na `devel` publica uma versão do canal Devel para Windows e Linux, só se a
  checagem (tipos e testes) passar.
- **FR-008** O número da versão é gerado pela esteira, sempre crescente e comparável entre os dois canais.
  O app mostra esse mesmo número.
- **FR-009** As novidades do canal Devel saem dos títulos dos commits; as do Estável, de `docs/releases/`.
- **FR-010** Uma versão só é anunciada depois que seus arquivos estão disponíveis.
- **FR-011** Guardar as 10 últimas versões do canal Devel e apagar as anteriores. As estáveis ficam.

### Segurança
- **FR-012** Toda atualização é assinada, e o app recusa a que não bater com a chave pública que ele traz.
- **FR-013** A chave privada fica só nos segredos do GitHub e no backup do dono; nunca no repositório, em
  logs ou em builds de PR.
- **FR-014** A verificação não envia dados da pessoa, dos projetos ou das sessões.

### Por plataforma

| Instalação | Como atualiza |
|---|---|
| Windows (`setup.exe`) | dentro do app |
| Linux (`.AppImage`) | dentro do app |
| Arch, via `instalar-linux.sh` | dentro do app, na forma definida pelo teste abaixo |
| Windows (`.msi`), Linux (`.deb`, `.rpm`) | avisa e abre a página de download |
| macOS | dentro do app, só no Estável; depende de teste em um Mac |

## Primeiro passo: teste do AppImage no PC do dono

Antes do plano, conferir se o AppImage da esteira funciona no Arch com NVIDIA e Wayland, já com a correção
do Error 71 (PR #66):

- abre pelo menu, com ícone e nome certos na barra do Plasma;
- conversa, terminal, avisos com botões e ícone flutuante funcionam;
- os agentes são encontrados e iniciam sem herdar bibliotecas do AppImage;
- memória e tempo de abertura ficam próximos dos do binário atual.

**Passou**: `instalar-linux.sh` passa a instalar o AppImage.
**Falhou**: a esteira publica também o binário, assinado, e o Koda troca o arquivo em `~/.local/bin`,
guardando o anterior até o novo abrir.

### Resultado (2026-12-25): passa, com uma correção obrigatória

AppImage da v0.2.2 (esteira) no Arch, KDE Wayland, NVIDIA 615.71.09, com dados separados:

| Item | Resultado |
|---|---|
| Abrir e desenhar a janela | ok, com e sem `__NV_DISABLE_EXPLICIT_SYNC` |
| Identificação da janela (`koda`) e ícone na barra de título | ok |
| Tempo até a janela aparecer (3 vezes) | cerca de 510 ms; binário atual, 260 ms |
| Memória na tela inicial (PSS) | cerca de 285 MB; binário atual, 390 MB (versões diferentes do Koda) |
| Tamanho | 82 MB; binário atual, 9 MB |
| Ferramentas com as variáveis do AppImage | **falha**: `python3`, `node`, `pnpm`, `curl` e `git` por https não rodam |
| As mesmas ferramentas com as variáveis limpas | ok |

Causa: o AppImage define `LD_LIBRARY_PATH`, `PYTHONHOME` e outras, e o Koda as repassa aos processos que
abre. O teste rodou as ferramentas com uma cópia do ambiente do app, não por uma conversa.

- **FR-015** No AppImage, todo processo aberto pelo Koda (agentes, terminal, comandos curtos, links) recebe
  o ambiente sem as variáveis e os caminhos que o AppImage acrescentou.

Falta conferir à mão, com a FR-015 pronta: conversa, terminal, avisos com botões, ícone flutuante, menu e
barra do Plasma.

## Como saber que deu certo
- Do aviso à versão nova aberta: 1 clique (mais a confirmação, se havia agente trabalhando) e menos de
  1 minuto, sem contar o download.
- Um merge na `devel` chega ao app em até 30 minutos, sem passo manual (meta a conferir na esteira).
- Nenhum turno de agente é interrompido por atualização.
- Um arquivo alterado ou com assinatura errada nunca é instalado.

## Premissas e limites
- O repositório continua público: os arquivos vêm do GitHub Releases, sem token. Se virar privado, a
  atualização para de funcionar para quem não tiver acesso.
- A primeira versão com esta função ainda precisa ser instalada à mão.
- Se a chave privada for perdida, quem já instalou terá que reinstalar à mão.
- Assinar a atualização não tira o aviso do Windows ou do macOS na primeira instalação.
- Fora desta versão: atualizar só a interface, voltar versão pelo app, atualizar o Koda em outra máquina,
  atualizar os agentes, lojas e AUR.

## Decidido com o dono (2026-12-25)

1. **Reinício**: sempre com confirmação, mesmo quando a atualização esperou os agentes.
2. **macOS no canal Devel**: fica de fora, para a esteira não demorar mais.
3. **Repositório público**: é intencional. O comentário "Repositório privado" do `build.yml` está
   desatualizado e será corrigido na implementação.
