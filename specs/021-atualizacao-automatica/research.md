# Pesquisa: Atualização automática

Conferido no código do `tauri-plugin-updater` 2.14.1, do `tauri` 2.13.1, na ajuda da CLI 2.13.1 e nas
execuções da esteira deste repositório.

## 1. Atualizador
- **Decisão**: `tauri-plugin-updater`, usado só pelo Rust, com `requireSignedVersion` ligado.
- **Motivo**: troca AppImage, NSIS e app do macOS; se a gravação do AppImage falhar, devolve o anterior.
  `requireSignedVersion` recusa um anúncio que junte número novo com arquivo antigo.
- **Recusado**: a API JavaScript do plugin (o endereço e a instalação ficariam ao alcance da interface);
  trocar o arquivo por conta própria.

## 2. Canais
- **Decisão**: um JSON por canal, em endereço fixo:
  - Estável: `releases/latest/download/latest.json`
  - Devel: `releases/download/canal-devel/devel.json`

  O app manda só o nome do canal; os endereços ficam no Rust.
- **Motivo**: `latest` ignora rascunho e pré-lançamento, então o Estável só muda quando o dono publica. Os
  releases do Devel são sempre pré-lançamento.
- **Recusado**: consultar a API do GitHub, que limita pedidos sem login.

## 3. Número da versão
- **Decisão**: Devel usa `MAIOR.MENOR.(1000 + número da execução)`, com `MAIOR.MENOR` do `package.json`.
  Estável sempre sobe o `MENOR`: `0.3.0`, `0.4.0`. Correção urgente no Estável usa `0.3.1` a `0.3.999`.
- **Exemplo**: `0.2.2` < `0.2.1001` (Devel) < `0.3.0` (Estável) < `0.3.1042` (Devel).
- **Motivo**: só cresce, compara entre canais e cabe no `.msi`, que exige números até 65535.
- **Cuidado**: depois de lançar, a `devel` precisa receber o `package.json` novo. A esteira para com erro se
  o número calculado não for maior que o último anunciado no Devel e o último Estável.
- **Recusado**: `0.3.0-devel.42` (o `.msi` não aceita texto); data como versão (perde a relação com o Estável).

## 4. Assinatura
- **Decisão**: montar sem chave e assinar depois com `tauri signer sign --app-version <versão>`, em uma etapa
  separada. `createUpdaterArtifacts` continua desligado.
- **Motivo**: a chave não convive com o build e suas dependências, e PRs continuam funcionando sem ela.
- **A conferir no PR 1**: o build com `pubkey` configurada e sem chave privada passa; o `.app.tar.gz` do macOS
  é gerado pela esteira.

## 5. JSON do anúncio
- **Decisão**: gerar com script próprio, na última etapa.
- **Motivo**: a `tauri-action` baixa, altera e reenvia o `latest.json` em cada plataforma; em paralelo, uma
  pode apagar a outra. Ela também não atende o canal Devel nem as novidades acumuladas.

## 6. Novidades
- **Decisão**: o JSON traz as 10 últimas versões do canal, cada uma com título `## <versão>`. O app mostra só
  as mais novas que a instalada. Devel: títulos dos commits sem os de merge. Estável: `docs/releases/`.
- **Motivo**: quem pula versões vê tudo o que mudou.

## 7. Tipo de instalação
- **Decisão**: o Rust informa como o app foi instalado (`bundle_type` do Tauri).
  - AppImage, `setup.exe` e macOS no Estável: atualiza no app.
  - `.msi`, `.deb` e `.rpm`: mostra a versão e abre a página do release.
  - Binário compilado à mão e `tauri dev`: não procura; Configurações explica.
- **Observação**: o plugin também instala `.deb` e `.rpm`, pedindo senha. Fica fora, como diz a spec.

## 8. Reabrir
- **Linux**: ao sair, encerra agentes e terminais e abre o AppImage com `ambiente::comando`. O reinício padrão
  do Tauri passaria adiante as variáveis do AppImage antigo.
- **Windows**: o plugin abre o instalador e encerra o processo na hora, sem passar pela saída normal. A limpeza
  vai no gancho `on_before_exit`.
- **macOS**: reinício padrão do Tauri.

## 9. Quando está ocupado
- **Decisão**: sessão em `running` ou `waiting`, fila com mensagem ou worktree em preparo impedem o reinício.
  Terminal com comando rodando só avisa.
- **Terminal**: em Linux e macOS, compara o grupo em primeiro plano com o shell. No Windows não há essa
  informação: qualquer terminal aberto conta.

## 10. Links no AppImage
- **Decisão**: comando próprio com `open::commands`, limpando o ambiente, e o clique automático do plugin
  desligado. Aceita só `http`, `https`, `mailto`, `tel` e `.md` dentro da pasta pessoal, como hoje.
- **Motivo**: o pacote `open` avisa no próprio código que não limpa o ambiente do AppImage.

## 11. Arch
- **Decisão**: `instalar-linux.sh` baixa o AppImage do canal escolhido para `~/.local/bin/koda`. O atalho não
  muda e o atualizador troca esse mesmo arquivo.
- **Confiança**: a primeira instalação depende do HTTPS do GitHub, como baixar pela página. As atualizações
  seguintes conferem a assinatura.
