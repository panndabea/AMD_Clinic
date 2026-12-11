#!/bin/sh
# Serve Qwen4-35B-A3B-GSQ-RCO (35B MoE, 3B active) on port 8022 — OpenAI API.
# Layout per the model card: model = shard 1, n-gram table = shard 2 (symlink),
# MTP layer (in-model) as speculative drafter. iGPU offload via -ngl 99; the
# token embedding and n-gram table stay on CPU/SSD automatically (lazy mmap).
#
#   scripts/qwen4-server.sh     (starts server if not running; waits for load)

BIN=$(echo ~/.cache/lemonade/bin/llamacpp/vulkan/llama-server)
DIR=~/.local/models/qwen4
S1="$DIR/Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00001-of-00002.gguf"
S2="$DIR/Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS-00002-of-00002.gguf"
NGRAM=$(echo ~/Downloads/ngram/Qwen4-35B-A3B-ngram-Q8_0.gguf)
PORT=8022

ok() { python3 -c "
import urllib.request, sys
try:
    urllib.request.urlopen('http://localhost:$PORT/health', timeout=2)
    sys.exit(0)
except Exception:
    sys.exit(1)
"; }

[ -x "$BIN" ] || { echo "llama-server not found"; exit 1; }
[ -f "$NGRAM" ] || { echo "n-gram table missing ($NGRAM) — still downloading? (resumable wget -c)"; exit 1; }

mkdir -p "$DIR"
# model file with the proper split name
SRC=$(echo ~/Downloads/Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS.gguf)
if [ ! -f "$S1" ]; then
    [ -f "$SRC" ] || { echo "model file missing: $SRC"; exit 1; }
    mv "$SRC" "$S1"
fi
# restore split.count=2 in the header (byte-patched to 1 earlier)
python3 - "$S1" <<'EOF'
import struct, sys
p = sys.argv[1]
f = open(p, 'r+b')
f.seek(4); struct.unpack('<I', f.read(4)); struct.unpack('<Q', f.read(8))
kvs = struct.unpack('<Q', f.read(8))[0]
def rs():
    n = struct.unpack('<Q', f.read(8))[0]
    return f.read(n).decode()
def scalar(t):
    fmt = {2:('H',2),4:('I',4),8:None,9:None,10:('Q',8)}[t]
    if fmt[0] is None: raise SystemExit('unexpected type')
    return struct.unpack('<'+fmt[0], f.read(fmt[1]))[0]
def skip(t):
    if t == 8: rs(); return
    if t == 9:
        et = struct.unpack('<I', f.read(4))[0]; n = struct.unpack('<Q', f.read(8))[0]
        size = {0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8}[et]
        f.seek(n * size, 1)
        return
    if t == 8: rs(); return
    scalar(t)
for i in range(kvs):
    k = rs(); t = struct.unpack('<I', f.read(4))[0]
    if k == 'split.count' and t == 2:
        off = f.tell()
        if struct.unpack('<H', f.read(2))[0] != 2:
            f.seek(off); f.write(struct.pack('<H', 2)); print('restored split.count=2')
        break
    skip(t)
f.close()
EOF
# n-gram table under the shard-2 name
[ -e "$S2" ] || ln -s "$NGRAM" "$S2"

if ! ok; then
    nohup "$BIN" --model "$S1" --host 127.0.0.1 --port "$PORT" \
        --ctx-size 8192 --threads 16 -ngl 99 \
        --spec-type draft-mtp --spec-draft-n-max 3 \
        --jinja > ~/.local/models/qwen4-server.log 2>&1 &
    for i in $(seq 1 120); do
        ok && break
        sleep 2
    done
fi

ok && echo "Qwen4 endpoint ready: http://localhost:$PORT/v1" \
   || { echo "failed — see ~/.local/models/qwen4-server.log"; tail -5 ~/.local/models/qwen4-server.log; exit 1; }
