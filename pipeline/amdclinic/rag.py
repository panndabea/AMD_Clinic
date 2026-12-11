"""Step 3b — Retrieval (RAG): hybrid search over the patient's own documents.

Two independent scorers, fused by reciprocal rank fusion (RRF):
  - dense:   embeddings via the local OpenAI-compatible endpoint (cosine)
  - lexical: BM25 (fully deterministic, works offline, catches exact tokens
             like drug names, dosages, ICD codes, lab values)

Every chunk keeps (doc_id, page) provenance so every answer line can be
verified against the source, like every fact in the pipeline.
"""

import json
import math
import os
import re
from urllib.request import Request, urlopen

from .pdftext import collapse

_TOKEN = re.compile(r"[0-9]+(?:[.,][0-9]+)?|[a-zA-ZäöüÄÖÜß]{2,}")

# Deterministic DE<->EN medical bridge for BM25 queries (no model involved).
# German documents may use German terms; patients may ask in either language.
_SYNONYMS = {
    "medikament": "medication", "medikamente": "medication", "medikation": "medication",
    "arznei": "medication", "tabletten": "medication",
    "cholesterin": "cholesterol", "ldl": "ldl", "blutfett": "cholesterol",
    "blutdruck": "blood pressure", "herz": "heart", "herzrhythmus": "rhythm",
    "ekg": "ecg", "elektrokardiogramm": "ecg",
    "niere": "kidney", "nierenwerte": "creatinine", "kreatinin": "creatinine",
    "allergie": "allergy", "allergien": "allergy", "penicillin": "penicillin",
    "untersuchung": "examination", "befund": "findings", "empfehlung": "recommendation",
    "diagnose": "diagnosis", "diagnosen": "diagnosis", "vorhofflimmern": "atrial fibrillation",
    "dosis": "dose", "dosierung": "dose", "mg": "mg",
    "krankenhaus": "hospital", "entlassbrief": "discharge letter",
    "labor": "laboratory", "blutbild": "laboratory",
}


def expand_query(query: str) -> str:
    """Deterministically expand each query token with its bridge term."""
    toks = tokenize(query)
    extra = [_SYNONYMS[t] for t in toks if t in _SYNONYMS]
    return query + " " + " ".join(extra)


def tokenize(text: str) -> list[str]:
    """Keep numbers with units ('5mg', '142', 'I48') — those are the tokens
    that matter in medical text. Lowercase, no stemming (deterministic)."""
    return [t.lower() for t in _TOKEN.findall(text)]


def make_chunks(pages_by_doc: dict, target_words: int = 130) -> list[dict]:
    """Chunk pages along blank-line paragraph boundaries, keeping provenance."""
    chunks = []
    for doc_id, text in pages_by_doc.items():
        for page_no, page in enumerate(text.split("\f") or [text], start=1):
            if page_no == 1 and "\f" not in text:
                page = text
            paras = [p.strip() for p in re.split(r"\n\s*\n", page) if p.strip()]
            cur, cur_words, cur_first = [], 0, None
            for para in paras:
                words = len(para.split())
                if cur and cur_words + words > target_words:
                    chunks.append({"doc_id": doc_id, "page": cur_first,
                                   "text": collapse("\n".join(cur))})
                    cur, cur_words = [], 0
                if not cur:
                    cur_first = page_no
                cur.append(para)
                cur_words += words
            if cur:
                chunks.append({"doc_id": doc_id, "page": cur_first,
                               "text": collapse("\n".join(cur))})
    return chunks


class BM25:
    """Okapi BM25 (k1=1.5, b=0.75). Deterministic; no network, no model."""

    def __init__(self, chunks: list[dict], k1: float = 1.5, b: float = 0.75):
        self.k1, self.b = k1, b
        self.docs = [tokenize(c["text"]) for c in chunks]
        self.doc_len = [len(d) for d in self.docs]
        self.avg_len = (sum(self.doc_len) / len(self.docs)) if self.docs else 1.0
        self.df: dict[str, int] = {}
        for d in self.docs:
            for term in set(d):
                self.df[term] = self.df.get(term, 0) + 1
        self.N = len(self.docs)

    def idf(self, term: str) -> float:
        n = self.df.get(term, 0)
        return math.log((self.N - n + 0.5) / (n + 0.5) + 1.0)

    def score(self, query: str, doc_idx: int) -> float:
        doc = self.docs[doc_idx]
        if not doc:
            return 0.0
        tf: dict[str, int] = {}
        for t in doc:
            tf[t] = tf.get(t, 0) + 1
        s, dl = 0.0, self.doc_len[doc_idx]
        for term in tokenize(query):
            f = tf.get(term, 0)
            if not f:
                continue
            s += self.idf(term) * f * (self.k1 + 1) / (
                f + self.k1 * (1 - self.b + self.b * dl / self.avg_len))
        return s

    def scores(self, query: str) -> list[float]:
        return [self.score(query, i) for i in range(self.N)]


class EmbeddingIndex:
    """Dense side: embeddings via an OpenAI-compatible /v1/embeddings endpoint.
    Chunk embeddings are cached in out/embeddings_cache.json (local only)."""

    def __init__(self, base_url: str, model: str, cache_path: str = "",
                 api_key: str = "", timeout: int = 300):
        self.url = base_url.rstrip("/") + "/embeddings"
        self.model = model
        self.api_key = api_key
        self.timeout = timeout
        self.cache_path = cache_path
        self.cache: dict = {}
        if cache_path and os.path.exists(cache_path):
            with open(cache_path, encoding="utf-8") as fh:
                self.cache = json.load(fh)

    def available(self) -> bool:
        try:
            self._embed(["ping"])
            return True
        except Exception:
            return False

    def _embed(self, texts: list[str]) -> list[list[float]]:
        body = json.dumps({"model": self.model, "input": texts}).encode()
        req = Request(self.url, data=body, method="POST",
                      headers={"Content-Type": "application/json",
                               **({"Authorization": f"Bearer {self.api_key}"}
                                  if self.api_key else {})})
        with urlopen(req, timeout=self.timeout) as r:
            data = json.loads(r.read().decode())
        rows = sorted(data["data"], key=lambda e: e["index"])
        return [e["embedding"] for e in rows]

    def embed_chunk(self, text: str) -> list[float] | None:
        key = str(hash(text))
        if key in self.cache:
            return self.cache[key]
        try:
            vec = self._embed([text])[0]
        except Exception:
            return None
        self.cache[key] = vec
        if self.cache_path:
            with open(self.cache_path, "w", encoding="utf-8") as fh:
                json.dump(self.cache, fh)
        return vec

    @staticmethod
    def cosine(a: list[float], b: list[float]) -> float:
        num = sum(x * y for x, y in zip(a, b))
        da = math.sqrt(sum(x * x for x in a))
        db = math.sqrt(sum(x * x for x in b))
        return num / (da * db) if da and db else 0.0


def rrf_fuse(bm25_ranking: list[int], dense_ranking: list[int], k: int = 60,
             w_bm25: float = 1.0, w_dense: float = 1.0) -> list[tuple[int, float]]:
    """Reciprocal rank fusion: rank-based, deterministic, no score scaling."""
    fused: dict[int, float] = {}
    for rank, idx in enumerate(bm25_ranking):
        fused[idx] = fused.get(idx, 0.0) + w_bm25 / (k + rank + 1)
    for rank, idx in enumerate(dense_ranking):
        fused[idx] = fused.get(idx, 0.0) + w_dense / (k + rank + 1)
    return sorted(fused.items(), key=lambda kv: -kv[1])


def hybrid_search(query: str, chunks: list[dict], bm25: BM25,
                  embeddings: EmbeddingIndex | None = None,
                  top_k: int = 5) -> list[dict]:
    """Fuse BM25 + dense rankings; always reports both scores for transparency."""
    bm25_scores = bm25.scores(query)
    bm25_order = sorted(range(len(chunks)), key=lambda i: -bm25_scores[i])
    bm25_ranking = [i for i in bm25_order if bm25_scores[i] > 0]

    dense_order: list[int] = []
    dense_scores: dict[int, float] = {}
    qvec = embeddings.embed_chunk(query) if embeddings else None
    if qvec:
        for i, c in enumerate(chunks):
            cvec = embeddings.embed_chunk(c["text"])
            if cvec:
                dense_scores[i] = EmbeddingIndex.cosine(qvec, cvec)
        dense_order = sorted(dense_scores, key=lambda i: -dense_scores[i])

    fused = rrf_fuse(bm25_ranking, dense_order)
    out = []
    for idx, score in fused[:top_k]:
        out.append({
            "doc_id": chunks[idx]["doc_id"], "page": chunks[idx]["page"],
            "text": chunks[idx]["text"],
            "fused_rrf": round(score, 5),
            "bm25": round(bm25_scores[idx], 3),
            "dense": round(dense_scores.get(idx, 0.0), 4),
        })
    return out
