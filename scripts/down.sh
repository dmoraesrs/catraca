#!/usr/bin/env bash
# Derruba tudo o que a subida iniciou. Com --volumes, apaga também os dados do banco.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" == "--volumes" ]]; then
  docker compose down --remove-orphans --volumes
else
  docker compose down --remove-orphans
fi
