#!/usr/bin/env bash
# Separa os plugins do GStreamer que o AppImage precisa para tocar o som dos avisos (Web Audio).
# O empacotador copia tudo o que houver em GSTREAMER_PLUGINS_DIR; a pasta do sistema inteira
# levaria vídeo, câmera e rede sem uso.
#
# Uso:  export GSTREAMER_PLUGINS_DIR="$(./scripts/som-appimage.sh <pasta>)"   # antes do `pnpm tauri build`
set -euo pipefail

destino="${1:?uso: som-appimage.sh <pasta>}"
origem="/usr/lib/$(uname -m)-linux-gnu/gstreamer-1.0"
[ -d "$origem" ] || origem=/usr/lib/gstreamer-1.0

mkdir -p "$destino"
for p in coreelements app audioconvert audioresample audiomixer interleave volume typefindfunctions playback autodetect pulseaudio alsa; do
  # Sem uma destas peças o som some sem erro na montagem: melhor parar aqui.
  [ -f "$origem/libgst$p.so" ] || { echo "falta o plugin libgst$p.so em $origem" >&2; exit 1; }
  cp -L "$origem/libgst$p.so" "$destino/"
done
cd "$destino" && pwd
