# Lemonade Server — validated local setup (no sudo, works on slow links)

This is the setup validated on the reference machine:

| | |
|---|---|
| CPU | AMD Ryzen AI 9 HX PRO 370 (24 threads) |
| iGPU | Radeon 890M (Strix) |
| NPU | present (`/dev/accel/accel0`) but Lemonade's NPU recipes (`ryzenai-llm`) are **Windows-only** — on Linux the NPU is reachable only via FastFlowLM (see NPU section below) |
| OS | Ubuntu 26.04, no root access |
| RAM | 30 GB |

On Linux the fastest AMD path is therefore **llama.cpp on the iGPU via Vulkan**
(RADV ships with Ubuntu, so no ROCm userspace install is needed).

## Stack (what actually runs)

| Endpoint | Model | Backend | Size |
|---|---|---|---|
| `/v1/chat/completions` | `Llama-3.2-1B-Instruct-GGUF` | `llamacpp:vulkan` (iGPU) | 0.8 GB |
| `/v1/audio/transcriptions` (ASR) | `Whisper-Small` | `whispercpp:cpu` | 0.5 GB |
| Server | Lemonade **embeddable** build | — | 10 MB |

The embeddable build is a portable tarball (server + CLI, no installer, no
sudo, no system Python dependencies). All downloads land in `~/.cache/lemonade`
and resume if the connection drops.

## Install (one-time)

```sh
mkdir -p ~/.local/lemonade && cd ~/.local/lemonade
wget https://github.com/lemonade-sdk/lemonade/releases/download/v2026.50.10/lemonade-embeddable-2026.50.10-ubuntu-x64.tar.gz
tar xzf lemonade-embeddable-2026.50.10-ubuntu-x64.tar.gz && rm lemonade-embeddable-*.tar.gz
```

## Start

```sh
scripts/lemonade.sh          # server + main model
scripts/lemonade.sh --asr    # additionally pull/load Whisper-Small
```

The script is idempotent: it starts `lemond` (port **13305**), installs the
`llamacpp:vulkan` backend, pulls and loads the model if needed, and prints the
OpenAI-compatible endpoint (`http://localhost:13305/v1`).

## Verify

```sh
# main model answers with valid JSON:
curl -s http://localhost:13305/v1/chat/completions -H 'Content-Type: application/json' \
  -d '{"model":"Llama-3.2-1B-Instruct-GGUF","messages":[{"role":"user","content":"Reply with exactly: {\"ok\": true}"}],"temperature":0}'
```

## Run the pipeline against it

```sh
cp .env.example .env
python3 pipeline/run.py --eval     # extraction validated against data/gold
python3 pipeline/run.py            # brief + share package into ./out/
python3 pipeline/run.py --no-llm   # deterministic fallback, no server needed
```

If the server is unreachable, the pipeline automatically falls back to its
deterministic extractors (same schema, same gold results).

## NPU (optional, needs ONE sudo line)

The XDNA2 NPU is validated up to the last step without root:
`amdxdna` in-tree driver, device ACLs grant the user access, XRT userspace
extracted from Ubuntu packages (`~/.local/xrt`), FastFlowLM v1.0.15 installed
(`~/.local/flm`, 57 MB, bundles its own NPU engine), `flm validate` shows
8 columns, firmware 1.1.2.64 — all green.

Serving is blocked only by the kernel memlock rlimit (FLM needs ~798 MB
lockable, Ubuntu grants 8 MB). No user-space workaround exists (user
namespaces are AppArmor-restricted on Ubuntu 26.04). One line for the admin:

```sh
sudo sh -c 'printf "* soft memlock unlimited\n* hard memlock unlimited\n" \
  > /etc/security/limits.d/flm.conf'
```

…then log out/in once. After that: `cd ~/.local/flm && LD_LIBRARY_PATH=$PWD/lib:$HOME/.local/xrt/usr/lib/x86_64-linux-gnu ./flm validate`
shows no error, and `flm serve <model>` runs LLM/ASR/embeddings on the NPU.

Without this line, everything above runs on iGPU (Vulkan) and CPU — which is
the default configuration of this repo.

## Qwen4-35B (parked — needs the 21.76 GB n-gram table)

Serves on port 8022 via `scripts/qwen4-server.sh` (hard-gated: exits cleanly
while the table is absent).

Verified requirements for `Qwen4-35B-A3B-GSQ-RCO-IQ3_XXS` (qwen4exp):

- The model ships as shard 1 (**complete, 15.5 GB, incl. the 0.49 GB MTP
  drafter layer**); the "second file" is the **n-gram table** — mandatory, it
  carries `per_layer_token_embd.weight` (arch requires it; absence is fatal).
- Minimum table: `ngram/Qwen4-35B-A3B-ngram-Q8_0.gguf` (21.76 GB, resumable
  `wget -c`). At runtime it is SSD-mmap'd and only needed rows are read —
  near-zero RAM/VRAM cost.
- `scripts/qwen4-server.sh` restores the split header (a local edit had set
  `split.count=1`), links the table as shard 2, and serves with the in-model
  MTP speculative drafter (`--spec-type draft-mtp` — vendor-tested, no
  external draft needed; DFlash2 would require GGUF conversion first).
- Memory: weights offload to the ~15 GB GTT pool (14.03 GB — right at the
  edge); start at `-c 8192`, fallback ladder: lower `-ngl` → KV quant →
  `--cpu-moe`.
- The user-side `model.safetensors` (395 MB) is a DFlash2 drafter; usable only
  after `convert_hf_to_gguf.py --target-model-dir <Qwen4 HF checkout>`
  conversion, and never combined with `draft-mtp`.

## Embeddings sidecar (port 8021)

`scripts/embeddings-server.sh` runs a second, tiny llama-server
(`--embedding --pooling mean`) with EmbeddingGemma 2 (768-dim) for the RAG
dense scorer in `pipeline/ask.py`. CPU mode keeps the iGPU free for the LLM.
Endpoint: `http://localhost:8021/v1` (`EMBEDDINGS_BASE_URL` / `EMBEDDINGS_MODEL`
in `.env`). Chunk embeddings are cached in `out/embeddings_cache.json`.

## Notes & troubleshooting

- **NPU models on Linux**: `lemonade pull Llama-3.2-1B-Instruct-NPU` fails with
  "Requires Windows" — expected. Use the GGUF + Vulkan path above.
- **Full Web UI** (model gallery, chat): ships only with the apt/snap/Windows
  packages. The embeddable build serves a status page at
  <http://localhost:13305> and `./lemonade chat` gives a terminal REPL.
- **ROCm**: not needed; `llamacpp:vulkan` was faster to set up without root.
  A `llamacpp:rocm` backend exists if you ever install ROCm userspace.
- **Slow connections**: pull models one at a time; the downloader resumes.
- Logs: `~/.local/lemonade/server.log`; `./lemonade logs` opens the log viewer.
