"""Local cache for LLM calls.

The local model is the slow step. Every model answer is stored on disk under a
key made of (model, system prompt, schema, document text). Same document +
same model + same prompt -> the cached answer is reused, no model call.
A new or changed document, a different model or an edited prompt -> new key,
so the model is called again for that document only.

Privacy: the cache stores only the key and the model's JSON answer, never the
document text. It lives in .cache/ (git-ignored) and can be wiped at any time:
everything in it can be recomputed from the patient's folder.
"""

import hashlib
import json
import os
import time


class CachingLLM:
    """Wraps an OpenAI-compatible client and caches chat_json() answers.

    `inner` may be None (no endpoint reachable): cached answers are still
    served, misses raise so callers fall back to deterministic rules.
    """

    def __init__(self, inner, model: str, cache_dir: str, enabled: bool = True):
        self.inner = inner
        self.model = model
        self.cache_dir = os.path.join(cache_dir, _safe(model))
        self.enabled = enabled
        self.hits = 0
        self.misses = 0
        os.makedirs(self.cache_dir, exist_ok=True)

    def has_entries(self) -> bool:
        return self.enabled and any(f.endswith(".json") for f in os.listdir(self.cache_dir))

    def _key(self, system: str, user: str, schema_hint: str) -> str:
        raw = json.dumps([self.model, system, schema_hint, user], ensure_ascii=False)
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def chat_json(self, system: str, user: str, schema_hint: str):
        key = self._key(system, user, schema_hint)
        path = os.path.join(self.cache_dir, f"{key}.json")
        if self.enabled and os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as fh:
                    entry = json.load(fh)
                self.hits += 1
                return entry["response"]
            except (OSError, ValueError, KeyError):
                pass  # corrupt entry: recompute below
        if self.inner is None:
            raise ConnectionError("no model endpoint and no cached answer")
        self.misses += 1
        t0 = time.time()
        response = self.inner.chat_json(system, user, schema_hint)
        if self.enabled:
            entry = {"model": self.model, "created_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
                     "seconds": round(time.time() - t0, 2), "response": response}
            tmp = path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as fh:
                json.dump(entry, fh, ensure_ascii=False, indent=2)
            os.replace(tmp, path)
        return response

    def stats(self) -> dict:
        return {"enabled": self.enabled, "hits": self.hits, "misses": self.misses,
                "dir": self.cache_dir}


def _safe(name: str) -> str:
    return "".join(c if c.isalnum() or c in "-_." else "_" for c in (name or "unknown"))
