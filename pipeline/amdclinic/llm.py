"""Optional LLM clients (OpenAI-compatible API).

Priority: local Lemonade Server (fully on-device) -> optional cloud fallback
(if CLOUD_* is configured) -> deterministic rule-based extractors.
"""

import json
import urllib.error
import urllib.request


def _strip_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text
        if text.rstrip().endswith("```"):
            text = text.rstrip()[:-3]
    return text.strip()


class OpenAICompatClient:
    """Minimal OpenAI-compatible chat client (works with Lemonade and clouds)."""

    def __init__(self, base_url: str, model: str, api_key: str = "", timeout: int = 120):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.api_key = api_key
        self.timeout = timeout

    def available(self) -> bool:
        try:
            req = urllib.request.Request(self.base_url + "/models", method="GET")
            if self.api_key:
                req.add_header("Authorization", f"Bearer {self.api_key}")
            with urllib.request.urlopen(req, timeout=5) as r:
                return r.status == 200
        except Exception:
            return False

    def chat_json(self, system: str, user: str, schema_hint: str):
        """One chat completion asking for JSON; validated; one retry if invalid."""
        messages = [
            {"role": "system", "content": f"{system}\nAnswer ONLY with JSON matching: {schema_hint}"},
            {"role": "user", "content": user},
        ]
        last_err = None
        for _attempt in range(2):  # one retry on invalid output
            body = json.dumps(
                {"model": self.model, "messages": messages, "temperature": 0}
            ).encode()
            req = urllib.request.Request(
                self.base_url + "/chat/completions",
                data=body,
                headers={
                    "Content-Type": "application/json",
                    **({"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}),
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as r:
                    data = json.loads(r.read().decode())
                content = data["choices"][0]["message"]["content"]
                return json.loads(_strip_fences(content))
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                raise ConnectionError(f"endpoint unreachable at {self.base_url}: {e}") from e
            except (json.JSONDecodeError, KeyError, IndexError, TypeError) as e:
                last_err = e
                messages.append({
                    "role": "user",
                    "content": "That was not valid JSON for the schema. Reply again with valid JSON only.",
                })
        raise ValueError(f"Invalid JSON from model after one retry: {last_err}")


class LemonadeClient(OpenAICompatClient):
    """Local Lemonade Server (OpenAI-compatible, fully on-device)."""

    def __init__(self, base_url: str, model: str, timeout: int = 300):
        super().__init__(base_url, model, api_key="", timeout=timeout)
