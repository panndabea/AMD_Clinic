#!/bin/sh
# Start the local AI stack for AMD_Clinic — validated on this machine
# (AMD Ryzen AI 9 HX PRO 370, Radeon 890M iGPU, Ubuntu, no sudo required).
#
#   ~/.local/lemonade/lemonade-embeddable-<ver>-ubuntu-x64/  portable Lemonade
#   main LLM:  llamacpp:vulkan backend + Llama-3.2-1B-Instruct-GGUF (0.8 GB)
#   ASR:       whispercpp:cpu backend + Whisper-Small (0.5 GB), optional
#
# Usage:
#   scripts/lemonade.sh          start server + load main model
#   scripts/lemonade.sh --asr    also pull Whisper-Small for transcription
# Everything is idempotent; downloads resume and are cached in ~/.cache/lemonade.

LEMONADE_DIR=$(echo ~/.local/lemonade/lemonade-embeddable-*-ubuntu-x64 | awk '{print $NF}')
MODEL=Llama-3.2-1B-Instruct-GGUF
ASR_MODEL=Whisper-Small
PORT=13305

cd "$LEMONADE_DIR" || { echo "[lemonade] not installed — see docs/LEMONADE.md"; exit 1; }

if ! ./lemonade status >/dev/null 2>&1; then
    echo "[lemonade] starting server on port $PORT ..."
    nohup ./lemond > ~/.local/lemonade/server.log 2>&1 &
    for i in $(seq 1 20); do
        ./lemonade status >/dev/null 2>&1 && break
        sleep 1
    done
fi

./lemonade status >/dev/null 2>&1 || { echo "[lemonade] server failed to start; see ~/.local/lemonade/server.log"; exit 1; }
echo "[lemonade] server up: http://localhost:$PORT (OpenAI API at /v1)"

./lemonade backends install llamacpp:vulkan >/dev/null 2>&1

if ! ./lemonade list --downloaded 2>/dev/null | grep -q "$MODEL"; then
    echo "[lemonade] pulling $MODEL (one-time download) ..."
    ./lemonade pull "$MODEL" || exit 1
fi

echo "[lemonade] loading $MODEL ..."
./lemonade load "$MODEL" || exit 1

if [ "$1" = "--asr" ]; then
    ./lemonade backends install whispercpp:cpu >/dev/null 2>&1
    if ! ./lemonade list --downloaded 2>/dev/null | grep -q "$ASR_MODEL"; then
        echo "[lemonade] pulling $ASR_MODEL (one-time download) ..."
        ./lemonade pull "$ASR_MODEL" || exit 1
    fi
    ./lemonade load "$ASR_MODEL" && echo "[lemonade] ASR ready: $ASR_MODEL"
fi

echo "[lemonade] ready — OpenAI endpoint: http://localhost:$PORT/v1"
