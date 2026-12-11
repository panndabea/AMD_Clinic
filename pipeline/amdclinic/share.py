"""Step 3 — Share package: minimal set of documents for the doctor.

Nothing is sent anywhere; the patient approves the package before export.
Order of rules (deterministic):
  1. sensitivity in exclude_by_default_sensitivity -> excluded (opt-in only)
  2. latest document per recipe requirement          -> shared by default
     older documents satisfying the same requirement  -> optional history
  3. referrals (visit context)                       -> shared
  4. documents providing always-include facts        -> shared
  5. specialty not relevant for the visit            -> not relevant
"""

import re

from .pdftext import split_row
from .recipe import candidates_for


def build_share_package(recipe: dict, registry: list[dict], facts: list[dict],
                        recipe_check: dict) -> dict:
    excl = set(recipe.get("exclude_by_default_sensitivity", []))
    always = set(recipe.get("always_include_facts", []))
    relevant = set(recipe.get("relevant_specialties", []))

    shared, optional, excluded, not_relevant = set(), set(), set(), set()

    for rc in recipe_check.values():
        if rc.get("doc_id"):
            shared.add(rc["doc_id"])
    for req in recipe["required"]:
        cands = candidates_for(req, registry, facts)
        optional.update(d["doc_id"] for d in cands[:-1])  # superseded versions

    for d in registry:
        did = d["doc_id"]
        if d["sensitivity"] in excl:
            excluded.add(did)
        elif did in shared or did in optional:
            continue
        elif d["doc_type"] == "referral":
            shared.add(did)
        elif any(f["doc_id"] == did and f["type"] in always for f in facts):
            shared.add(did)
        elif d["specialty"] not in relevant:
            not_relevant.add(did)
        else:
            optional.add(did)

    def brief(ids):
        return [{"doc_id": did, "file": d["file"], "doc_type": d["doc_type"]}
                for did in sorted(ids)
                for d in registry if d["doc_id"] == did]

    return {
        "shared_by_default": brief(shared),
        "optional_history": brief(optional),
        "excluded_sensitive": brief(excluded),
        "not_relevant": brief(not_relevant),
    }


# --------------------------------------------------------------------------- #
# One-page brief
# --------------------------------------------------------------------------- #

def _patient_header(registry: list[dict], pages: dict) -> dict:
    """Patient/visit info parsed from the referral's raw layout lines."""
    for d in registry:
        if d["doc_type"] != "referral":
            continue
        info = {"name": "unknown", "dob": "?", "insurance": "?",
                "doctor": "?", "appointment": "?"}
        for line in pages[d["doc_id"]].splitlines():
            cells = split_row(line)
            if len(cells) == 2 and cells[0] == "Patient":
                info["name"] = cells[1]
            elif len(cells) == 2 and cells[0] == "Date of birth":
                info["dob"] = cells[1]
            elif len(cells) == 2 and cells[0] == "Insurance":
                info["insurance"] = cells[1]
            elif line.strip().startswith("Referred to:"):
                info["doctor"] = line.split(":", 1)[1].strip()
            elif line.strip().startswith("Appointment:"):
                info["appointment"] = line.split(":", 1)[1].strip()
        return info
    return {}


def collapse(text: str) -> str:
    return " ".join(text.split()).strip(" .")


def render_brief(recipe: dict, registry: list[dict], facts: list[dict],
                 recipe_check: dict, share: dict, current: list[dict],
                 changes: list[dict], patient: dict, reference_date: str) -> str:
    by_id = {d["doc_id"]: d for d in registry}
    lines = []
    label = recipe.get("label", recipe.get("visit_type", "visit"))
    lines.append(f"# Visit Brief — {label}")
    lines.append("")
    lines.append(f"**Patient:** {patient.get('name', '?')}, born {patient.get('dob', '?')} "
                 f"· {patient.get('insurance', '?')}")
    lines.append(f"**Visit:** {patient.get('doctor', '?')} — {patient.get('appointment', '?')}")
    lines.append(f"**Prepared:** {reference_date} · AMD_Clinic, local only — "
                 "nothing has left this machine")
    lines.append("")

    lines.append("## Reason for visit")
    for f in facts:
        if f["type"] == "visit_reason":
            lines.append(f"- {f['value']} — {f['doc_id']} ({f['date']})")
    lines.append("")

    lines.append("## Current medication (latest mention per drug, computed in code)")
    for f in current:
        note = ""
        ch = next((c for c in changes if c["to"] is f), None)
        if ch and ch["kind"] == "changed":
            note = f" — changed from *{ch['from']['value']}* ({ch['from']['doc_id']}, {ch['from']['date']})"
        elif ch and ch["kind"] == "new":
            note = " — newly added"
        lines.append(f"- {f['value']} — {f['doc_id']} ({f['date']}){note}")
    lines.append("")

    lines.append("## Medical history (every line has a source)")
    for f in facts:
        if f["type"] == "diagnosis":
            lines.append(f"- {f['value']} — {f['doc_id']} ({f['date']}): “{f['quote']}”")
        if f["type"] == "procedure":
            lines.append(f"- {f['value']} — {f['doc_id']} ({f['date']})")
        if f["type"] == "recommendation":
            lines.append(f"- {f['value']} — {f['doc_id']} ({f['date']}): “{f['quote']}”")
        if f["type"] == "ecg":
            lines.append(f"- ECG {f['date']}: {f['value']} — {f['doc_id']}")
    for doc_date in sorted({f["date"] for f in facts if f["type"] == "lab_value"}, reverse=True):
        lab = [f for f in facts if f["type"] == "lab_value" and f["date"] == doc_date]
        doc_ids = sorted({f["doc_id"] for f in lab})
        vals = " · ".join(f["value"] for f in lab)
        lines.append(f"- Labs {doc_date} ({', '.join(doc_ids)}): {vals} — flags as printed")
    ldl = [f for f in facts if f["type"] == "lab_value"
           and "ldl" in f.get("test", "").lower()]
    if len(ldl) >= 2:
        ldl.sort(key=lambda f: f["date"])
        trend = " → ".join(f"{f['value'].split()[2]} ({f['doc_id']}, {f['date']})" for f in ldl)
        lines.append(f"- LDL cholesterol trend as reported: {trend} — no interpretation")
    for f in facts:
        if f["type"] == "allergy":
            lines.append(f"- Allergy: {f['value']} — {f['doc_id']} ({f['date']}); "
                         "allergies do not expire")
    lines.append("")

    lines.append(f"## Recipe check — {recipe.get('visit_type')} (deterministic, not model output)")
    for req in recipe["required"]:
        rc = recipe_check[req["id"]]
        if rc["status"] == "ok":
            lines.append(f"- **{req['id']}**: OK — {rc['doc_id']} "
                         f"({rc.get('age_months', '?')} months old)")
        elif rc["status"] == "outdated":
            lines.append(f"- **{req['id']}**: OUTDATED — {rc['doc_id']} is "
                         f"{rc['age_months']} months old (recipe allows {rc['max_age_months']})")
        else:
            note = rc.get("note", "no document found")
            lines.append(f"- **{req['id']}**: MISSING — {note}")
    lines.append("")

    lines.append("## Share package — nothing is sent until the patient approves")
    lines.append("**Shared by default:** " + ", ".join(
        f"{d['doc_id']} {d['doc_type']}" for d in share["shared_by_default"]))
    lines.append("**Optional history:** " + ", ".join(
        f"{d['doc_id']} {d['doc_type']}" for d in share["optional_history"]))
    lines.append("**Excluded (sensitive, opt-in required):** " + ", ".join(
        f"{d['doc_id']} {d['doc_type']} ({by_id[d['doc_id']]['sensitivity']})"
        for d in share["excluded_sensitive"]) or "none")
    lines.append("**Not relevant:** " + ", ".join(
        f"{d['doc_id']} {d['doc_type']}" for d in share["not_relevant"]) or "none")
    lines.append("")
    lines.append("*AMD_Clinic is a hackathon prototype, not a medical device. "
                 "It organizes documents; it does not diagnose or interpret.*")
    return "\n".join(lines) + "\n"
