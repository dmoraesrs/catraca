#!/usr/bin/env bash
# Gates do projeto: sintaxe, dependências vulneráveis e a suíte automatizada contra um banco descartável.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== G1 sintaxe"
find src test -name '*.js' -print0 | xargs -0 -n1 node --check

echo "== G2 dependências vulneráveis (npm audit, produção)"
npm audit --omit=dev --audit-level=high

echo "== G3 testes automatizados (node --test, projeto compose catraca-gates)"
status=0
docker compose -f compose.test.yaml up --build --quiet-pull --abort-on-container-exit --exit-code-from test --attach test || status=$?
docker compose -f compose.test.yaml down --volumes --remove-orphans >/dev/null 2>&1 || true
if [[ $status -ne 0 ]]; then
  echo "Gates reprovados (testes)." >&2
  exit "$status"
fi
echo "Gates aprovados."
