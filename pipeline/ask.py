#!/usr/bin/env python3
"""AMD_Clinic — ask the patient's own documents (hybrid RAG).

  python3 pipeline/ask.py "Welche Medikamente nimmt der Patient?"
  python3 pipeline/ask.py --bm25-only "LDL cholesterol trend"   # fully offline

Hybrid retrieval: BM25 (deterministic, offline-capable) + dense embeddings
(local endpoint), fused by reciprocal rank fusion. Every hit carries
(doc_id, page) so the answer can be verified against the source PDF.
"""

import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from amdclinic.config import load_config  # noqa: E402
from amdclinic.pdftext import extract_pages  # noqa: E402
from amdclinic.rag import (BM25, EmbeddingIndex, expand_query,  # noqa: E402
                           hybrid_search, make_chunks)


def main() -> int:
    ap = argparse.ArgumentParser(description="Ask the local document corpus")
    ap.add_argument("query")
    ap.add_argument("--top-k", type=int, default=5)
    ap.add_argument("--bm25-only", action="store_true",
                    help="disable the dense scorer (fully offline, deterministic)")
    ap.add_argument("--env", default=".env")
    args = ap.parse_args()

    config = load_config(args.env)
    files = sorted(f for f in os.listdir(config.data_dir) if f.lower().endswith(".pdf"))
    pages_by_doc = {}
    for filename in files:
        doc_id = os.path.splitext(filename)[0].split("_")[0]
        pages = extract_pages(os.path.join(config.data_dir, filename))
        pages_by_doc[doc_id] = "\n".join(pages)

    chunks = make_chunks(pages_by_doc)
    bm25 = BM25(chunks)

    embeddings = None
    dense_mode = "off (BM25 only)"
    if not args.bm25_only:
        embeddings = EmbeddingIndex(
            config.embeddings_base_url or config.lemonade_base_url,
            config.embeddings_model or "embeddinggemma-2-Q8_0",
            cache_path=os.path.join(config.out_dir, "embeddings_cache.json"))
        if embeddings.available():
            dense_mode = f"on ({config.embeddings_model or 'embeddinggemma-2-Q8_0'})"
        else:
            embeddings = None

    expanded = expand_query(args.query)
    hits = hybrid_search(expanded, chunks, bm25, embeddings, top_k=args.top_k)

    print(f"query: {args.query}")
    print(f"scorers: bm25=on (deterministic), dense={dense_mode}, "
          f"chunks={len(chunks)}")
    print("-" * 72)
    for h in hits:
        print(f"[{h['doc_id']} p.{h['page']}] bm25={h['bm25']:7.3f} "
              f"dense={h['dense']:7.4f} rrf={h['fused_rrf']:.5f}")
        print(f"    {h['text'][:180]}...")
    out_path = os.path.join(config.out_dir, "last_answer.json")
    os.makedirs(config.out_dir, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump({"query": args.query, "hits": hits}, fh,
                  indent=2, ensure_ascii=False)
    print(f"\nsaved: {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
