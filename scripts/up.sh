#!/usr/bin/env bash
# Sobe banco e aplicação; a aplicação migra o banco e roda a seed na subida.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose up -d --build --wait
port="${PORT:-3000}"
for _ in $(seq 1 60); do
  if curl -fs "http://localhost:${port}/health" >/dev/null; then
    echo "Catraca no ar em http://localhost:${port}"
    exit 0
  fi
  sleep 1
done
echo "A aplicação não respondeu em http://localhost:${port}/health" >&2
docker compose logs app | tail -50 >&2
exit 1
