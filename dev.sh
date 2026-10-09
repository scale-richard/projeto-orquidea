#!/usr/bin/env bash
# Sobe a API falsa e o app. NODE_ENV limpo: com ele em production o Vite roda o
# servidor de desenvolvimento se declarando producao e o dossie nao carrega.
set -e
cd "$(dirname "$0")"
unset NODE_ENV
node scripts/api-local.js &
npx vite --port 8765
