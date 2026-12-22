#!/usr/bin/env bash
# Instala o Koda compilado do código-fonte no menu do Linux (só para o seu usuário, sem sudo):
# binário em ~/.local/bin, ícones no tema hicolor e o atalho koda.desktop.
# O nome "koda.desktop" precisa bater com o nome do executável: é por ele que o
# KDE/GNOME acham o ícone da janela (sem isso aparece um ícone genérico).
#
# Uso:  ./scripts/instalar-linux.sh            # compila em modo release e instala
#       ./scripts/instalar-linux.sh --so-icone # só ícone + atalho (útil no `pnpm tauri dev`)
#       ./scripts/instalar-linux.sh --remover  # desinstala
set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd)"
dados="${XDG_DATA_HOME:-$HOME/.local/share}"
bin_dir="$HOME/.local/bin"
apps="$dados/applications"
icones="$dados/icons/hicolor"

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

case "${1:-}" in
  --remover) remover; exit 0 ;;
  --so-icone) so_icone=1 ;;
  "") so_icone=0 ;;
  *) echo "opção desconhecida: $1"; exit 1 ;;
esac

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
if [ "$so_icone" = 0 ]; then
  echo "Compilando o Koda (release)… isso leva alguns minutos na primeira vez."
  (cd "$raiz" && pnpm install --frozen-lockfile && pnpm tauri build --no-bundle)
  install -Dm755 "$raiz/src-tauri/target/release/koda" "$bin_dir/koda"
  exec_path="$bin_dir/koda"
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
  case ":$PATH:" in *":$bin_dir:"*) ;; *) echo "Aviso: $bin_dir não está no seu PATH." ;; esac
fi
