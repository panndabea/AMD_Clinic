"""Configuration: CLI overrides > environment variables > .env file > defaults."""

import os
from dataclasses import dataclass


def load_env_file(path: str) -> dict:
    env = {}
    if not os.path.exists(path):
        return env
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            env[key.strip()] = value.strip().strip('"').strip("'")
    return env


@dataclass
class Config:
    data_dir: str
    reference_date: str
    lemonade_base_url: str
    model_name: str
    recipe_path: str
    out_dir: str
    use_llm: bool = True
    cloud_base_url: str = ""
    cloud_model: str = ""
    cloud_api_key: str = ""
    cache_dir: str = ".cache/llm"
    use_cache: bool = True
    embeddings_model: str = ""
    embeddings_base_url: str = ""


def load_config(env_file: str = ".env", overrides: dict | None = None) -> Config:
    overrides = overrides or {}
    file_env = load_env_file(env_file)

    def get(key: str, default=None):
        if overrides.get(key) is not None:
            return overrides[key]
        if os.environ.get(key):
            return os.environ[key]
        return file_env.get(key, default)

    return Config(
        data_dir=get("DATA_DIR", "./data/synthetic/patient_01"),
        reference_date=get("REFERENCE_DATE", "2026-12-11"),
        lemonade_base_url=get("LEMONADE_BASE_URL", "http://localhost:13305/v1"),
        model_name=get("MODEL_NAME", "Llama-3.2-1B-Instruct-GGUF"),
        recipe_path=get("RECIPE_PATH", "recipes/cardiology.yaml"),
        out_dir=get("OUT_DIR", "./out"),
        use_llm=str(get("USE_LLM", "true")).lower() != "false",
        cloud_base_url=get("CLOUD_BASE_URL", ""),
        cloud_model=get("CLOUD_MODEL", ""),
        cloud_api_key=get("CLOUD_API_KEY", ""),
        cache_dir=get("CACHE_DIR", ".cache/llm"),
        use_cache=str(get("USE_CACHE", "true")).lower() != "false",
        embeddings_model=get("EMBEDDINGS_MODEL", ""),
        embeddings_base_url=get("EMBEDDINGS_BASE_URL", ""),
    )
