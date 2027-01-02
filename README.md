<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/koda-logo-escuro.svg">
    <img src="docs/koda-logo-claro.svg" alt="Koda" width="320">
  </picture>
</p>

<p align="center">
  <b>Vários agentes de código, um app leve.</b><br>
  Claude Code, Codex, Antigravity e OpenCode lado a lado: quantas sessões quiser, em paralelo.
</p>

<p align="center">
  <a href="../../actions/workflows/build.yml"><img src="../../actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <img src="https://img.shields.io/badge/Windows%20%7C%20Linux%20%7C%20macOS-17181C?labelColor=B6F23C&color=17181C" alt="Plataformas">
</p>

---

O **Koda** é um app desktop feito em [Tauri 2](https://tauri.app) (Rust + React) para quem usa agentes de código no terminal e quer algo mais organizado do que várias abas, sem o peso do app oficial. Ele não tem servidor nem chave de API própria: usa os CLIs que você já tem instalados e logados.

## O que ele faz

| | |
|---|---|
| **Sessões em paralelo** | Claude Code, Codex, Antigravity (agy) e OpenCode ao mesmo tempo, agrupados por projeto, com o estado de cada um (pensando, escrevendo, esperando você). A barra lateral mostra só os projetos recentes, fechados; dá para **fixar** e **esconder** projetos (passe o mouse no nome) e as antigas ficam em "Ver mais antigas" e na busca. |
| **Limites de uso** | O rodapé mostra os limites do agente em uso: 5 horas e semana do Claude, janelas do Codex, quando cada uma renova e créditos extras. |
| **Histórico do Claude** | Abre e continua as conversas que já existem em `~/.claude/projects`. |
| **Diffs de verdade** | Cada edição aparece como no terminal: número da linha, `−` removido, `+` adicionado e sintaxe colorida. |
| **Permissões na conversa** | Aprovar, aprovar sempre ou negar, vendo o diff ou o comando antes. |
| **Comandos e modelos** | Comandos `/` de cada agente com autocompletar (no Antigravity, as skills instaladas), troca de modo de permissão e de modelo, com as versões que o próprio agente oferece (ex.: Opus 5.6, Opus 5.5, Sonnet 5.5 no Claude). |
| **Plugins e MCP** | Plugins e marketplaces do Claude Code; servidores MCP de **todos os agentes** (listar, adicionar, remover e **Entrar** nos que pedem login), aqui ou numa máquina cadastrada. |
| **Avisos** | O aviso diz qual agente, qual projeto e o que ele quer ("Claude · api: quer rodar `pnpm test`", "terminou: *Corrigi o teste…*", "tem uma pergunta"); **clicar abre a sessão**. Em Configurações → Geral: escolher os tipos, som e "não avisar tarefas rápidas". O ícone na barra de tarefas mostra quantas sessões esperam você. |
| **Koda no celular** | Em Configurações → Celular, pareie o aparelho por QR code para acompanhar as sessões, mandar mensagens, trocar o modelo e aprovar pedidos, pelo Wi-Fi ou por uma VPN. Vem desligado; cada aparelho novo é aceito no PC. |
| **Terminal embutido** | Terminal com abas na pasta da sessão (<kbd>Ctrl</kbd>+<kbd>'</kbd>). |
| **Revisão de alterações** | Arquivos alterados no git com diff, **comentários por linha que voltam para o agente** e commit dos arquivos que você marcar (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd>). |
| **GitHub na sessão** | Botão **Abrir PR** (cria a branch, faz o commit com a sua identidade, envia e abre o PR), situação do PR e da esteira (✅/❌) e **"Enviar falha ao agente"** com o log do erro. Usa a [CLI do GitHub](https://cli.github.com) já logada; o merge fica sempre com você. |
| **Agentes em outra máquina** | Cadastre um PC da sua rede (Configurações → Máquinas) e rode sessões nele por SSH: agente, terminal, diff, commit e PR acontecem lá. Usa a sua chave SSH e o seu `~/.ssh/config`, sem senha; a máquina remota precisa ser Linux. |
| **Worktree por sessão** | Cada agente pode trabalhar numa cópia isolada do repositório, numa branch `koda/<nome>`. |
| **Projetos** | Crie um projeto novo (pasta já com git) e ponha quantos agentes quiser nele; os worktrees ficam dentro do projeto na barra lateral. |
| **Worktree pronto para usar** | Ao criar o worktree, copia os `.env*`, instala as dependências no terminal da sessão (a primeira mensagem espera) e oferece **Rodar** com uma porta própria por worktree e link para o navegador. Configurável por projeto, ou no arquivo `.koda/worktree.json` do repositório para o time. |
| **Comparar agentes** | A mesma tarefa para 2 a 4 agentes, cada um no seu worktree; tela lado a lado com estado, arquivos, diff de cada um e entre dois, testes e permissões. Escolha o vencedor e traga as alterações (sem commit), abra o PR ou continue a conversa. Modo em etapas para gastar menos o limite (Ctrl+Shift+N). |
| **Tokens e custo** | Cada conversa mostra tokens, custo (quando o agente informa; em assinatura, o equivalente na API) e quanto do contexto já foi usado, com aviso a partir de 80% e "Compactar agora" no Claude. A tela **Uso** soma por agente, projeto e dia. |
| **Sessão a partir de issue** | Na Nova sessão ou Nova comparação, "A partir de uma issue" lista as issues abertas do GitHub (busca, minhas, rótulo). A sessão nasce com `#N título`, branch `koda/N-…` e a issue pronta na caixa de mensagem; o Abrir PR já vem com `Closes #N`. Opcional: comentar e se atribuir na issue. |
| **Aprovar pelo aviso** | Pedidos de permissão chegam com **Permitir / Negar / Abrir** no próprio aviso (Linux e Windows), sem abrir o Koda. Pedidos arriscados (`rm -rf`, push forçado, `reset --hard`, `sudo`, escrita fora do projeto) não têm Permitir no aviso. Na barra lateral, "N pedidos esperando" (Ctrl+Shift+P) responde todos de um lugar. |
| **SDD (Spec Kit)** | Tela **Specs**: features de `specs/` com a etapa de cada uma (Spec, Plano, Tarefas 7 de 9, Pronta), spec/plano/tarefas formatados e o próximo passo como botão (Esclarecer, Aprovar e planejar, Gerar tarefas, Implementar, "Implementar só esta"). **Nova feature** com qualquer agente: o Claude usa as skills do Spec Kit; Codex, Antigravity e OpenCode recebem as instruções da mesma skill. Sem Spec Kit, instala no terminal com o comando oficial. |
| **Perguntas com opções** | Quando o agente pergunta com opções (como na entrevista do `/speckit-clarify`), a conversa mostra um cartão: escolha única ou várias, "Outra resposta", teclas 1–9 e Enter, e Pular. Depois fica o resumo das respostas. |
| **Anexos** | Arraste arquivos ou pastas do computador para a janela, cole um print (Ctrl+V) ou use o clipe. Imagens vão como imagem para o Claude; arquivos vão pelo caminho. |
| **Fila e rascunho** | Com o agente ocupado, Enter põe a mensagem na fila. O que você digitou fica guardado por sessão. Texto colado grande vira "[Texto colado · N linhas]". |
| **Organizar sessões** | Duplo clique renomeia e escolhe uma cor. Selecionar texto da conversa já copia (dá para desligar). |
| **Ícone flutuante** | Um ícone do Koda que você arrasta pela tela (Ctrl+Shift+O). Um clique mostra o que precisa de aprovação ou resposta, o que está trabalhando e o que terminou. No Linux com Wayland o sistema não deixa o ícone ficar por cima sozinho. |
| **Janela pequena** | O Koda cabe em qualquer canto da tela, a partir de 480 × 480. Ctrl+B (Cmd+B no macOS) recolhe e mostra a barra lateral; sem espaço ao lado, as alterações abrem por cima da conversa. |
| **Temas e cores** | Tema claro, escuro ou igual ao sistema, seis tons de fundo e a cor de destaque que você quiser, pronta ou livre. O Koda ajusta a cor nos textos para nada ficar ilegível, e a página do celular usa a mesma aparência. |

## Instalação

Baixe o instalador da sua plataforma na página de [**Releases**](../../releases/latest). Depois disso, o Koda avisa quando sai versão nova: veja [Atualizações](#atualizações).

> O Koda ainda não tem assinatura digital, então o sistema pode avisar na primeira vez que você abrir. As instruções abaixo mostram como liberar.

### Windows 10 e 11

1. Baixe **`Koda_x.y.z_x64-setup.exe`** (recomendado, não precisa de administrador) ou o `.msi`.
2. Se aparecer *"O Windows protegeu o computador"*, clique em **Mais informações → Executar assim mesmo**.
3. O instalador baixa o **WebView2** sozinho, caso o Windows ainda não tenha.

Para os agentes funcionarem no Windows, instale também o [Git for Windows](https://git-scm.com/download/win) (o Claude Code usa o Git Bash) e o [Node.js LTS](https://nodejs.org) se for usar Codex ou OpenCode pelo npm.

### Linux

| Distribuição | Arquivo | Como instalar |
|---|---|---|
| Ubuntu, Debian, Mint, Pop!_OS | `.deb` | `sudo apt install ./Koda_*_amd64.deb` |
| Fedora, openSUSE | `.rpm` | `sudo dnf install ./Koda-*.x86_64.rpm` |
| Qualquer uma | `.AppImage` | `chmod +x Koda_*.AppImage && ./Koda_*.AppImage` |
| Arch, Manjaro, CachyOS | script | clone o repositório e rode `./scripts/instalar-linux.sh`: baixa o AppImage e cria o atalho no menu, sem sudo |

Os pacotes prontos pedem um sistema de 2024 em diante (glibc 2.39): Ubuntu 24.04, Mint 22, Debian 13, Fedora 40 ou mais novos.

### macOS 11 ou mais novo

1. Baixe o `.dmg` do seu Mac: **`aarch64`** para Apple Silicon (M1 em diante) ou **`x64`** para Intel.
2. Arraste o Koda para *Aplicativos*.
3. Na primeira vez, clique com o botão direito no app → **Abrir**. Se o macOS disser que o app "está danificado", rode `xattr -cr /Applications/Koda.app` no Terminal.

### Atualizações

O Koda procura versão nova ao abrir e a cada 4 horas. Quando acha, mostra um aviso na barra lateral com **O que mudou** e **Atualizar**. Ele baixa, confere a assinatura, espera os agentes terminarem e reabre atualizado. Nada é instalado sem você clicar.

| Instalado por | Como atualiza |
|---|---|
| `-setup.exe` (Windows), `.AppImage` ou `instalar-linux.sh` | dentro do app, com um clique |
| `.msi`, `.deb`, `.rpm`, macOS | o aviso abre a página de download |
| Compilado do código | não procura; atualize o código e compile de novo |

Em **Configurações → Geral** dá para procurar na hora, desligar a procura automática e escolher o canal:

- **Estável** (padrão): só os lançamentos.
- **Devel**: cada mudança assim que entra, e pode ter defeitos. Só Windows e Linux.

O atualizador chega na versão `0.3.0`. Quem tem uma versão anterior precisa instalar essa à mão, uma última vez.

## Agentes

O jeito mais fácil: abra a tela **Agentes prontos?** (botão 🤖 no rodapé da barra lateral; ela abre sozinha na primeira vez). Ela mostra o que está instalado e logado e tem os botões **Instalar** e **Entrar**, que rodam os comandos oficiais abaixo no terminal embutido, aqui ou numa máquina cadastrada. Senhas e chaves ficam só com o programa de cada agente.

Se preferir o terminal: instale e faça login em pelo menos um. O Koda encontra os executáveis no `PATH` e nas pastas de instalação comuns; dá para apontar outro caminho em **Configurações → Agentes**.

| Agente | Linux e macOS | Windows (PowerShell) | Login |
|---|---|---|---|
| **Claude Code** | `curl -fsSL https://claude.ai/install.sh \| bash` | `irm https://claude.ai/install.ps1 \| iex` | `claude` (assinatura Pro/Max ou API) |
| **OpenCode** | `curl -fsSL https://opencode.ai/install \| bash` | `npm i -g opencode-ai` | `opencode auth login` (tem modelos grátis) |
| **Codex** | `npm i -g @openai/codex @agentclientprotocol/codex-acp` | igual | `codex login` |
| **Antigravity** | `curl -fsSL https://antigravity.google/cli/install.sh \| bash` | `irm https://antigravity.google/cli/install.ps1 \| iex` | `agy login` (versões antigas: no primeiro uso) |

O Codex vem desativado por padrão; a tela **Agentes prontos?** liga ele sozinha quando fica pronto.

## Compilar do código-fonte

### 1. Pré-requisitos

Em todas as plataformas: [Rust](https://rustup.rs) (estável), [Node.js 22](https://nodejs.org) e [pnpm 9](https://pnpm.io/installation) (`npm i -g pnpm`).

**Windows:** [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) com a carga *Desenvolvimento para desktop com C++*. O WebView2 já vem no Windows 11 e nas versões atualizadas do 10.

**macOS:** `xcode-select --install`

**Linux:**

```bash
# Ubuntu / Debian
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev

# Fedora
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file libappindicator-gtk3-devel librsvg2-devel libxdo-devel
sudo dnf group install "c-development"

# Arch / Manjaro / CachyOS
sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg xdotool
```

### 2. Rodar e gerar o instalador

```bash
git clone git@github.com:miguellima2326/KodaHarness.git
cd KodaHarness
pnpm install
pnpm tauri dev      # abre o Koda em modo de desenvolvimento
pnpm tauri build    # gera os instaladores em src-tauri/target/release/bundle/
```

### 3. Instalar no menu (Linux)

```bash
./scripts/instalar-linux.sh                # baixa a versão estável e instala em ~/.local (sem sudo)
./scripts/instalar-linux.sh --canal devel  # baixa a versão mais recente do canal Devel
./scripts/instalar-linux.sh --compilar     # compila do código em vez de baixar
./scripts/instalar-linux.sh --so-icone     # só o ícone e o atalho, para usar com `pnpm tauri dev`
./scripts/instalar-linux.sh --remover      # desinstala; sessões e configurações ficam
```

O atalho `koda.desktop` é o que faz o KDE e o GNOME mostrarem o ícone do Koda na barra de tarefas. Sem ele aparece um ícone genérico.

## Atalhos

| Atalho | Ação |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>N</kbd> | Nova sessão |
| <kbd>Ctrl</kbd>+<kbd>,</kbd> | Configurações |
| <kbd>Ctrl</kbd>+<kbd>'</kbd> | Mostrar ou esconder o terminal |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd> | Painel de alterações |
| <kbd>Ctrl</kbd>+<kbd>Enter</kbd> | Salvar comentário no diff ou fazer o commit |
| <kbd>1</kbd> a <kbd>9</kbd> | Responder ao pedido ou à pergunta do agente (caixa de mensagem vazia) |
| <kbd>Tab</kbd> | Preencher a caixa com a sugestão de resposta do Claude |
| <kbd>↑</kbd> <kbd>↓</kbd> | Mensagens anteriores da sessão |

No macOS, use <kbd>Cmd</kbd> no lugar de <kbd>Ctrl</kbd> para Nova sessão e Configurações.

## Onde ficam os dados

- Histórico do Claude Code: só lido de `~/.claude/projects`, nunca alterado.
- Sessões dos outros agentes: pasta de dados do app (`~/.local/share/dev.miguel.cockpit` no Linux, `%APPDATA%\dev.miguel.cockpit` no Windows, `~/Library/Application Support/dev.miguel.cockpit` no macOS).
- Preferências da interface: armazenamento local do próprio app.

## Desenvolvimento

O projeto usa desenvolvimento guiado por especificação com o [Spec Kit](https://github.com/github/spec-kit). Os princípios estão em [`.specify/memory/constitution.md`](.specify/memory/constitution.md) e o fluxo em [`CLAUDE.md`](CLAUDE.md):

- `main` é a versão estável e `devel` a de integração.
- Todo trabalho sai de `devel` numa branch própria e volta por pull request.
- Cada PR é compilado automaticamente em Windows, Linux e macOS.
