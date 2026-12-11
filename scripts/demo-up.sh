#!/bin/sh
# Boot the complete local demo stack and verify every piece.
#   scripts/demo-up.sh        → everything up + health report
#   scripts/demo-up.sh --web  → also start the app dev server (port 5173)
#
# Endpoints after boot:
#   http://localhost:13305      Lemonade Server (LLM + web chat UI)
#   http://localhost:8021/v1    EmbeddingGemma 2 (RAG dense scorer)
#   http://localhost:5173       Doctor Zhivago app (with --web)

cd "$(dirname "$0")/.." || exit 1

echo "[1/4] Lemonade Server + LLM"
sh scripts/lemonade.sh || exit 1

echo "[2/4] Embeddings sidecar (EmbeddingGemma 2)"
sh scripts/embeddings-server.sh || exit 1

echo "[3/4] Pipeline sanity (deterministic eval)"
python3 pipeline/run.py --no-llm --eval 2>&1 | grep -E "OVERALL" || exit 1

if [ "$1" = "--web" ]; then
    echo "[4/4] App dev server"
    if ! python3 -c "
import urllib.request, sys
try:
    urllib.request.urlopen('http://localhost:5173', timeout=2)
except Exception:
    sys.exit(1)
"; then
        nohup npx vite --host 127.0.0.1 mkdir -p ~/.local/models && > ~/.local/models/app-dev.log 2>&1 &
        for i in $(seq 1 30); do
            python3 -c "
import urllib.request, sys
try:
    urllib.request.urlopen('http://localhost:5173', timeout=2)
except Exception:
    sys.exit(1)
" && break
            sleep 1
        done
    fi
    python3 -c "
import urllib.request
urllib.request.urlopen('http://localhost:5173', timeout=3)
print('app ready: http://localhost:5173')
" || { echo "app failed — see ~/.local/models/app-dev.log"; exit 1; }
else
    echo "[4/4] app: start with  npm run dev  (or: scripts/demo-up.sh --web)"
fi

echo
echo "=== DEMO STACK READY — all local, nothing leaves this machine ==="
