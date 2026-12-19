#!/usr/bin/env bash
# Inicia o servidor do EditAI (página do iPhone + fila de edição).
set -e
cd "$(dirname "$0")/.."
if [ ! -x engine/.venv/bin/python ]; then
  python3 -m venv engine/.venv
  engine/.venv/bin/pip install -q -r engine/requirements.txt
fi
exec engine/.venv/bin/python engine/server.py
