# TODO before merge — remove cloud fallback (goal: 100% local)
#
# ✅ EXECUTED 2026-12-11 — kept as record of the guard.

> **Why:** the product promise is *everything on this machine*. The cloud
> fallback existed only as a demo-time safety net. Before this PR is merged,
> every cloud-model path must be removed so the chain is strictly:
> **Lemonade (local) → deterministic rules**.

## Checklist

- [x] `pipeline/amdclinic/config.py` — cloud fields + `get("CLOUD_*")` removed
- [x] `pipeline/amdclinic/pipeline.py` — cloud branch removed (Lemonade → rules)
- [x] `pipeline/amdclinic/llm.py` — `api_key`/Bearer logic removed, docstring updated
- [x] `pipeline/amdclinic/rag.py` — no cloud references (embeddings URL from
      `LEMONADE_BASE_URL` / `EMBEDDINGS_BASE_URL` only)
- [x] `.env.example` — CLOUD block deleted
- [x] `README.md` — no cloud-fallback wording (product-pitch mention kept)
- [x] `docs/LEMONADE.md` — no cloud-fallback paragraph present
- [ ] PR description — update "local-first, cloud fallback" wording to "local-first"
- [x] `git grep -inE "cloud|CLOUD_"` — only product-pitch/PRD mentions remain
- [x] `python3 pipeline/run.py --eval` → OVERALL PASS
- [x] `python3 pipeline/ask.py --bm25-only "LDL trend"` → correct docs
- [x] `npm test` → 12/12

## Find everything

```sh
git grep -inE "cloud|CLOUD_|api_key|Bearer" -- ':!docs/TODO_BEFORE_MERGE.md'
```

## Note on git history

The first two commit messages mention "cloud fallback"; history stays as is
(rewrite only if the team requires it).

## Context

Added 2026-12-11 per team decision: cloud fallback was useful while the local
stack was being validated on a slow connection; it must not ship. The NPU
(FLM), iGPU (Vulkan), ASR (Whisper/Moonshine) and BM25 retrieval are all local
and stay.
