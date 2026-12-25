#!/usr/bin/env bash
# Instala o Koda no menu do Linux (só para o seu usuário, sem sudo): baixa o AppImage pronto para
# ~/.local/bin/koda, põe os ícones no tema hicolor e cria o atalho koda.desktop. Depois disso o
# próprio Koda se atualiza, trocando esse mesmo arquivo.
# O nome "koda.desktop" precisa bater com o nome do executável: é por ele que o
# KDE/GNOME acham o ícone da janela (sem isso aparece um ícone genérico).
#
# Uso:  ./scripts/instalar-linux.sh               # baixa a última versão estável e instala
#       ./scripts/instalar-linux.sh --canal devel # baixa a última versão do canal Devel
#       ./scripts/instalar-linux.sh --compilar    # compila do código (não se atualiza sozinho)
#       ./scripts/instalar-linux.sh --so-icone    # só ícone + atalho (útil no `pnpm tauri dev`)
#       ./scripts/instalar-linux.sh --remover     # desinstala (sessões e configurações ficam)
set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd)"
dados="${XDG_DATA_HOME:-$HOME/.local/share}"
bin_dir="$HOME/.local/bin"
apps="$dados/applications"
icones="$dados/icons/hicolor"
releases="https://github.com/miguellima2326/KodaHarness/releases"

remover() {
  rm -f "$bin_dir/koda" "$bin_dir/koda-dev" "$apps/koda.desktop"
  for t in 32 64 128 256 512; do rm -f "$icones/${t}x${t}/apps/koda.png"; done
  atualizar
  echo "Koda removido."
}

atualizar() {
  command -v update-desktop-database >/dev/null && update-desktop-database "$apps" 2>/dev/null || true
  command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -f -t "$icones" 2>/dev/null || true
  command -v kbuildsycoca6 >/dev/null && kbuildsycoca6 >/dev/null 2>&1 || true
  command -v kbuildsycoca5 >/dev/null && kbuildsycoca5 >/dev/null 2>&1 || true
}

falhar() { echo "$*" >&2; exit 1; }

# AppImage tem "AI" + 2 logo depois do começo do cabeçalho ELF.
eh_appimage() { [ "$(od -An -tx1 -j8 -N3 "$1" 2>/dev/null | tr -d ' \n')" = "414902" ]; }

# O Koda instalado está aberto? Compilado: o executável é o próprio arquivo. AppImage: ele fica na variável.
koda_aberto() {
  local p
  for p in $(pgrep -u "$(id -u)" -x koda || true); do
    case "$(readlink "/proc/$p/exe" 2>/dev/null || true)" in "$bin_dir/koda"|"$bin_dir/koda (deleted)") return 0 ;; esac
    tr '\0' '\n' < "/proc/$p/environ" 2>/dev/null | grep -qxF "APPIMAGE=$bin_dir/koda" && return 0
  done
  return 1
}

baixar() {
  local json anuncio url versao
  [ "$(uname -m)" = x86_64 ] || falhar "Só há versão pronta para x86_64. Use --compilar."
  command -v curl >/dev/null || falhar "Falta o curl."
  if koda_aberto; then falhar "Feche o Koda e rode de novo."; fi

  if [ "$canal" = devel ]; then json="$releases/download/canal-devel/devel.json"
  else json="$releases/latest/download/latest.json"; fi
  anuncio="$(curl -fsSL --proto '=https' --proto-redir '=https' --retry 3 "$json")" || {
    [ "$canal" = devel ] || echo "Se o canal Estável ainda não tiver versão para baixar, use --canal devel ou --compilar." >&2
    falhar "Não consegui consultar a última versão."
  }
  # Só aceita o endereço de um AppImage deste repositório.
  url="$(grep -oE "\"$releases/download/[A-Za-z0-9._/-]+\\.AppImage\"" <<<"$anuncio" | head -n1 | tr -d '"')" || true
  [ -n "$url" ] || falhar "A última versão do canal não tem AppImage. Tente mais tarde ou use --compilar."
  versao="$(grep -oE '"version": *"[0-9.]+"' <<<"$anuncio" | head -n1 | grep -oE '[0-9][0-9.]*')" || true

  mkdir -p "$bin_dir"
  # Na mesma pasta, para a troca no fim ser de uma vez só.
  novo="$(mktemp "$bin_dir/.koda.XXXXXX")"
  trap 'rm -f "$novo"' EXIT
  echo "Baixando o Koda ${versao:-} (cerca de 80 MB)…"
  curl -fL --proto '=https' --proto-redir '=https' --retry 3 --progress-bar -o "$novo" "$url" || falhar "O download falhou. Nada foi trocado."
  eh_appimage "$novo" || falhar "O arquivo baixado não é um AppImage. Nada foi trocado."
  chmod 755 "$novo"

  # Primeira troca do compilado para o AppImage: guarda uma cópia dos dados.
  local pasta="$dados/dev.miguel.cockpit" copia
  if [ -f "$bin_dir/koda" ] && ! eh_appimage "$bin_dir/koda" && [ -d "$pasta" ]; then
    copia="$pasta.copia-$(date +%Y%m%d-%H%M%S)"
    cp -a "$pasta" "$copia"
    echo "Cópia dos seus dados: $copia"
  fi
  if koda_aberto; then falhar "O Koda foi aberto durante o download. Feche e rode de novo."; fi
  mv -f "$novo" "$bin_dir/koda"
  command -v fusermount3 >/dev/null || command -v fusermount >/dev/null || echo "Aviso: o AppImage precisa do FUSE (pacote fuse3 ou fuse)."
}

modo=baixar canal=estavel
while [ $# -gt 0 ]; do
  case "$1" in
    --remover) modo=remover ;;
    --so-icone) modo=icone ;;
    --compilar) modo=compilar ;;
    --canal)
      canal="${2:-}"
      case "$canal" in estavel|devel) shift ;; *) falhar "canal: use estavel ou devel" ;; esac ;;
    *) falhar "opção desconhecida: $1" ;;
  esac
  shift
done
[ "$modo" = remover ] && { remover; exit 0; }
so_icone=0; [ "$modo" = icone ] && so_icone=1
[ "$modo" = baixar ] && baixar

# Ícones (gerados pelo `pnpm tauri icon` em src-tauri/icons)
declare -A fonte=(
  [32]="32x32.png" [64]="64x64.png" [128]="128x128.png" [256]="128x128@2x.png" [512]="icon.png"
)
for t in "${!fonte[@]}"; do
  install -Dm644 "$raiz/src-tauri/icons/${fonte[$t]}" "$icones/${t}x${t}/apps/koda.png"
done

# No modo --so-icone o atalho abre o Koda em modo de desenvolvimento, por um
# lançador que usa o shell de login (o menu nem sempre tem o PATH do terminal).
exec_path="$bin_dir/koda-dev"
if [ "$so_icone" = 1 ]; then
  mkdir -p "$bin_dir"
  printf '#!/bin/sh\nexec "${SHELL:-/bin/bash}" -lc %s\n' "'cd \"$raiz\" && exec pnpm tauri dev'" > "$bin_dir/koda-dev"
  chmod 755 "$bin_dir/koda-dev"
fi
[ "$so_icone" = 1 ] || exec_path="$bin_dir/koda"
if [ "$modo" = compilar ]; then
  echo "Compilando o Koda (release)… isso leva alguns minutos na primeira vez."
  (cd "$raiz" && pnpm install --frozen-lockfile && pnpm tauri build --no-bundle)
  install -Dm755 "$raiz/src-tauri/target/release/koda" "$bin_dir/koda"
fi

mkdir -p "$apps"
cat > "$apps/koda.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Koda
Comment=Sessões de agentes de código (Claude, Codex, Antigravity, OpenCode)
Exec=$exec_path
Icon=koda
Terminal=false
StartupNotify=true
StartupWMClass=koda
Categories=Development;IDE;
Keywords=ia;ai;agente;agent;claude;codex;opencode;terminal;git;
EOF
# Não usar NoDisplay: a barra do Plasma ignora atalhos ocultos e mostra só a letra "K".

atualizar
if [ "$so_icone" = 1 ]; then
  echo "Ícone instalado. Feche e abra o Koda de novo para o ícone aparecer."
else
  echo "Koda instalado: procure \"Koda\" no menu de aplicativos (ou rode: koda)."
  if [ "$modo" = baixar ] && [ "$canal" = devel ]; then
    echo "Para receber as próximas: Configurações → Geral → Canal de atualização → Devel."
  fi
  case ":$PATH:" in *":$bin_dir:"*) ;; *) echo "Aviso: $bin_dir não está no seu PATH." ;; esac
fi
