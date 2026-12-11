"""Current medication = latest mention per drug, computed in code (not model)."""


def _drug(f: dict) -> str:
    return f.get("drug") or f["value"].split()[0]


def current_medications(facts: list[dict]) -> list[dict]:
    """For each drug, keep the mention with the latest (date, doc_id)."""
    meds = [f for f in facts if f["type"] == "medication"]
    latest = {}
    for f in meds:
        key = _drug(f)
        cur = latest.get(key)
        if cur is None or (f["date"], f["doc_id"]) > (cur["date"], cur["doc_id"]):
            latest[key] = f
    return [latest[k] for k in sorted(latest)]


def medication_changes(facts: list[dict], current: list[dict]) -> list[dict]:
    """Dose changes and newly added drugs, derived by comparing plans in code."""
    meds = [f for f in facts if f["type"] == "medication"]
    by_drug = {}
    for f in meds:
        by_drug.setdefault(_drug(f), []).append(f)
    latest_plan = max((f["doc_id"] for f in meds), default=None)
    changes = []
    for drug, mentions in by_drug.items():
        mentions.sort(key=lambda m: (m["date"], m["doc_id"]))
        current_fact = next((c for c in current if _drug(c) == drug), None)
        if current_fact is None:
            continue
        older = [m for m in mentions if m is not current_fact]
        if not older:
            if len({m["doc_id"] for m in mentions}) == 1 and mentions[0]["doc_id"] == latest_plan:
                changes.append({"drug": drug, "kind": "new", "to": current_fact})
            continue
        previous = older[-1]
        if previous["value"] != current_fact["value"]:
            changes.append({"drug": drug, "kind": "changed",
                            "from": previous, "to": current_fact})
    return changes
