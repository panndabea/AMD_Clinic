#!/usr/bin/env python3
"""AMD_Clinic — run the visit preparation pipeline.

Usage:
  python3 run.py                 # prepare the brief for DATA_DIR
  python3 run.py --eval          # also evaluate against the gold file
  python3 run.py --no-llm        # force deterministic extractors
"""

import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from amdclinic.config import load_config  # noqa: E402
from amdclinic.pipeline import run_pipeline  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser(description="AMD_Clinic visit preparation")
    ap.add_argument("--data-dir")
    ap.add_argument("--recipe")
    ap.add_argument("--out")
    ap.add_argument("--reference-date")
    ap.add_argument("--env", default=".env")
    ap.add_argument("--no-llm", action="store_true")
    ap.add_argument("--no-cache", action="store_true", help="ignore the local LLM cache")
    ap.add_argument("--eval", action="store_true", help="evaluate against gold file")
    args = ap.parse_args()

    config = load_config(args.env, overrides={
        "DATA_DIR": args.data_dir, "RECIPE_PATH": args.recipe,
        "OUT_DIR": args.out, "REFERENCE_DATE": args.reference_date,
        "USE_LLM": "false" if args.no_llm else None,
        "USE_CACHE": "false" if args.no_cache else None,
    })

    if not os.path.isdir(config.data_dir):
        print(f"error: DATA_DIR not found: {config.data_dir}", file=sys.stderr)
        return 2

    result = run_pipeline(config)

    mode = result.get("llm_mode", "deterministic rules")
    if not result["llm_used"]:
        mode += " (no LLM endpoint reachable — local rules in use)"
    print(f"AMD_Clinic pipeline [{mode}]")
    print(f"  documents: {len(result['registry'])}, facts: {len(result['facts'])}")
    if result.get("cache"):
        c = result["cache"]
        print(f"  llm cache: {c['hits']} hit, {c['misses']} model call(s)  [{c['dir']}]")
    for k, path in result["outputs"].items():
        print(f"  {k:14s} {path}")

    if args.eval:
        from eval_gold import evaluate
        ok = evaluate(result)
        return 0 if ok else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
