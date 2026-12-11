"""Pipeline orchestration: inventory -> facts -> recipe check -> share package."""

import json
import os
import re

from . import db, pdfout
from .cache import CachingLLM
from .config import Config
from .current import current_medications, medication_changes
from .facts import extract_facts
from .llm import LemonadeClient, OpenAICompatClient
from .pdftext import collapse, extract_pages
from .recipe import check_recipe, load_recipe
from .registry import classify_document
from .share import _patient_header, build_share_package, render_brief


def _doc_id(filename: str) -> str:
    m = re.match(r"^(D?\d+|[A-Za-z]\d+)_", filename)
    return m.group(1) if m else os.path.splitext(filename)[0]


def run_pipeline(config: Config) -> dict:
    # --- inventory ---------------------------------------------------------
    files = sorted(f for f in os.listdir(config.data_dir) if f.lower().endswith(".pdf"))
    pages_by_doc = {}
    registry, facts = [], []
    llm, llm_mode, cache = None, "deterministic rules", None
    if config.use_llm:
        client = LemonadeClient(config.lemonade_base_url, config.model_name)
        model = config.model_name
        if client.available():
            llm, llm_mode = client, "Lemonade (local)"
        elif config.cloud_base_url and config.cloud_model and config.cloud_api_key:
            cloud = OpenAICompatClient(config.cloud_base_url, config.cloud_model,
                                       api_key=config.cloud_api_key)
            if cloud.available():
                llm, llm_mode, model = cloud, f"cloud fallback ({config.cloud_model})", config.cloud_model
        # Cache every model answer locally. With no endpoint reachable, cached
        # answers from the local model are still used (works fully offline).
        cache = CachingLLM(llm, model, config.cache_dir, enabled=config.use_cache)
        if llm is None and cache.has_entries():
            llm_mode = f"Lemonade (local, cached answers only: {model})"
        if llm is not None or cache.has_entries():
            llm = cache
        else:
            cache = None

    for filename in files:
        doc_id = _doc_id(filename)
        pages = extract_pages(os.path.join(config.data_dir, filename))
        pages_by_doc[doc_id] = "\n".join(pages)
        doc = classify_document(doc_id, filename, pages, llm=llm)
        registry.append(doc)
        facts.extend(extract_facts(doc, pages))

    # --- situation ---------------------------------------------------------
    current = current_medications(facts)
    changes = medication_changes(facts, current)

    # --- action ------------------------------------------------------------
    recipe = load_recipe(config.recipe_path)
    recipe_check = check_recipe(recipe, registry, facts, config.reference_date)
    share = build_share_package(recipe, registry, facts, recipe_check)
    patient = _patient_header(registry, pages_by_doc)
    brief = render_brief(recipe, registry, facts, recipe_check, share,
                         current, changes, patient, config.reference_date)

    # --- persist (all local) ----------------------------------------------
    os.makedirs(config.out_dir, exist_ok=True)
    outputs = {}
    outputs["brief_md"] = os.path.join(config.out_dir, "brief.md")
    with open(outputs["brief_md"], "w", encoding="utf-8") as fh:
        fh.write(brief)
    outputs["brief_txt"] = os.path.join(config.out_dir, "brief.txt")
    with open(outputs["brief_txt"], "w", encoding="utf-8") as fh:
        fh.write(re.sub(r"[*#“”]", "", brief))
    outputs["brief_pdf"] = os.path.join(config.out_dir, "brief.pdf")
    pdfout.write_pdf(outputs["brief_pdf"], brief, "AMD_Clinic Visit Brief")
    outputs["share_package"] = os.path.join(config.out_dir, "share_package.json")
    with open(outputs["share_package"], "w", encoding="utf-8") as fh:
        json.dump(share, fh, indent=2, ensure_ascii=False)
    outputs["db"] = db.save_db(os.path.join(config.out_dir, "clinic.db"),
                               registry, facts, current, recipe_check)

    return {
        "registry": registry, "facts": facts, "current": current,
        "changes": changes, "recipe": recipe, "recipe_check": recipe_check,
        "share": share, "patient": patient, "brief": brief,
        "outputs": outputs, "llm_used": llm is not None,
        "llm_mode": llm_mode, "pages_by_doc": pages_by_doc,
        "cache": cache.stats() if cache else None,
    }
