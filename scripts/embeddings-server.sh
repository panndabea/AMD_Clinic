#!/bin/sh
# Serve EmbeddingGemma 2 for /v1/embeddings on a second port, fully local.
# Uses the llama-server binary that ships with Lemonade's Vulkan backend.
# Embedding models are tiny (300M) — CPU mode keeps the iGPU free for the LLM.
#
#   scripts/embeddings-server.sh    (idempotent; endpoint http://localhost:8021/v1)

BIN=$(echo ~/.cache/lemonade/bin/llamacpp/vulkan/llama-server)
MODEL=$(echo ~/.local/models/embeddinggemma-2-Q8_0.gguf)
PORT=8021

ok() { python3 -c "
import urllib.request, sys
try:
    urllib.request.urlopen('http://localhost:$PORT/health', timeout=2)
    sys.exit(0)
except Exception:
    sys.exit(1)
"; }

[ -x "$BIN" ] || { echo "llama-server not found — install Lemonade backend first (docs/LEMONADE.md)"; exit 1; }
[ -f "$MODEL" ] || { echo "model not found — download embeddinggemma-2-Q8_0.gguf to ~/.local/models"; exit 1; }

if ! ok; then
    nohup "$BIN" --embedding -m "$MODEL" --port "$PORT" --host 127.0.0.1 \
        --ctx-size 2048 --threads 8 --pooling mean \
        > ~/.local/models/embeddings-server.log 2>&1 &
    for i in $(seq 1 30); do
        ok && break
        sleep 1
    done
fi

ok && echo "embeddings endpoint ready: http://localhost:$PORT/v1" \
   || { echo "failed to start — see ~/.local/models/embeddings-server.log"; exit 1; }
