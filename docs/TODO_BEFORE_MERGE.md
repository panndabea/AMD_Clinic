# TODO before merge — remove cloud fallback (goal: 100% local)

> **Why:** the product promise is *everything on this machine*. The cloud
> fallback exists only as a demo-time safety net. Before this PR is merged,
> every cloud-model path must be removed so the chain is strictly:
> **Lemonade (local) → deterministic rules**.

## Checklist

- [ ] `pipeline/amdclinic/config.py`
      remove fields `cloud_base_url`, `cloud_model`, `cloud_api_key` and the
      three `get("CLOUD_*")` lines
- [ ] `pipeline/amdclinic/pipeline.py`
      remove the `elif config.cloud_base_url ...` cloud branch — keep only
      Lemonade client, else deterministic (`llm_mode` values: "Lemonade (local)"
      / "deterministic rules")
- [ ] `pipeline/amdclinic/llm.py`
      remove the `api_key` parameter / Bearer-header logic from
      `OpenAICompatClient` and update the module docstring (drop "cloud fallback")
- [ ] `pipeline/amdclinic/rag.py`
      no cloud references (verify: embeddings URL comes from `LEMONADE_BASE_URL`
      only) — nothing to change unless code moved
- [ ] `.env.example`
      delete the `# CLOUD_BASE_URL / CLOUD_MODEL / CLOUD_API_KEY` block
- [ ] `README.md`
      remove "cloud fallback" from the priority-chain sentence
- [ ] `docs/LEMONADE.md`
      remove the cloud-fallback paragraph in "Run the pipeline against it"
- [ ] PR description
      update "local-first, cloud fallback" wording to "local-first"
- [ ] `git grep -inE "cloud|CLOUD_"` returns **nothing**
- [ ] re-run `python3 pipeline/run.py --eval` → OVERALL PASS
- [ ] re-run `python3 pipeline/ask.py --bm25-only "LDL trend"` → correct docs
- [ ] `npm test` → 12/12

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
