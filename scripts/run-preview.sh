#!/bin/bash
# (Re)start the Vite preview for the Trading track app on port 4174.
# The preview dies when its parent exec session is reaped; run this with
# nohup so it survives. Usage: nohup bash scripts/run-preview.sh >/tmp/preview-trading.log 2>&1 &
cd "$(dirname "$0")/.." || exit 1
pkill -f "vite preview.*4174" 2>/dev/null || true
sleep 1
exec npm run preview -- --port 4174 --strictPort
