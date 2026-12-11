"""Step 1 — Document registry: classify every document (rule-based, deterministic).

Produces: doc_id, file, doc_type, date, issuer, specialty, sensitivity.
If a Lemonade client is supplied and reachable, it classifies with a schema
validated LLM call; any failure falls back to the rules below.
"""

import re

from .pdftext import collapse

DOC_TYPES = [
    ("referral", r"Referral \(Überweisung\)"),
    ("discharge_letter", r"Discharge Letter|Entlassbrief"),
    ("ecg_report", r"ECG Report"),
    ("lab_results", r"Laboratory Results"),
    ("medication_plan", r"Medication Plan"),
    ("allergy_pass", r"Allergy Passport|Allergiepass"),
    ("therapy_report", r"Short Report to General Practitioner|Therapy Report"),
    ("specialist_report", r"Dermatology Report|Specialist Report|Facharztbericht"),
]

_REGISTRY_SCHEMA = (
    '{"doc_type": str, "date": "YYYY-MM-DD", "issuer": str, '
    '"specialty": str, "sensitivity": str} '
    "doc_type one of: referral, discharge_letter, ecg_report, lab_results, "
    "medication_plan, allergy_pass, therapy_report, specialist_report, other. "
    "sensitivity one of: normal, mental_health, sexual_health, genetic."
)

_LLM_SYSTEM = (
    "You classify medical documents for a patient's document registry. "
    "Use only the document text. Dates as YYYY-MM-DD (convert DD.MM.YYYY)."
)


def _head(text: str, n: int = 20) -> str:
    return "\n".join(text.splitlines()[:n])


def _detect_doc_type(text: str) -> str:
    head = _head(text)
    for dtype, pattern in DOC_TYPES:
        if re.search(pattern, head, re.IGNORECASE):
            return dtype
    return "other"


def _detect_date(text: str) -> str | None:
    m = re.search(r"Date:\s*(\d{2})\.(\d{2})\.(\d{4})", _head(text))
    return f"{m.group(3)}-{m.group(2)}-{m.group(1)}" if m else None


def _detect_issuer(text: str) -> str:
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    if not lines:
        return "unknown"
    first = lines[0]
    # Institutions (hospitals, laboratories) are named in the header.
    if re.match(r"^(Klinikum|Labor|.*\bMVZ\b|.*\bClinic\b|.*\bHospital\b)", first):
        return collapse(first.split(" - ")[0])
    # Practices: the issuer is the signing person (last line before the footer).
    for line in reversed(lines[-6:]):
        if line.startswith("SYNTHETIC") or line.startswith("Validated"):
            continue
        m = re.match(r"^((?:Dr\.|Prof\.)\s+med\.\s+[A-ZÄÖÜ][a-zäöü]+(?:\s+[A-ZÄÖÜ][a-zäöü]+)?)\s*,", line)
        if m:
            return m.group(1)
        m = re.match(r"^([A-ZÄÖÜ][a-zäöü]+\s+[A-ZÄÖÜ][a-zäöü]+)\s*,", line)
        if m and not line.startswith("Patient"):
            return m.group(1)
        m = re.match(r"^((?:Dr\.|Prof\.)\s+med\.\s+[A-ZÄÖÜ][a-zäöü]+(?:\s+[A-ZÄÖÜ][a-zäöü]+)?)$", line)
        if m:
            return m.group(1)
    return collapse(first)


def _detect_specialty(doc_type: str, text: str) -> str:
    if doc_type == "ecg_report":
        return "cardiology"  # ECG reports belong to cardiology in this registry
    if doc_type == "lab_results":
        return "laboratory"
    head = _head(text, 8)
    for pattern, spec in [
        (r"Cardiolog|Kardiolog", "cardiology"),
        (r"Psychotherap", "psychotherapy"),
        (r"Dermatolog", "dermatology"),
        (r"General Practice|Allgemeinmedizin|Hausarzt", "general_practice"),
    ]:
        if re.search(pattern, head, re.IGNORECASE):
            return spec
    return {
        "referral": "general_practice",
        "medication_plan": "general_practice",
        "discharge_letter": "general_practice",
    }.get(doc_type, "unknown")


def _detect_sensitivity(doc_type: str, specialty: str, text: str) -> str:
    if doc_type == "therapy_report" or specialty == "psychotherapy":
        return "mental_health"
    head = collapse(_head(text, 25))[:600]
    if re.search(r"\b(psychiatric|mental health|depress)\b", head, re.IGNORECASE):
        return "mental_health"
    if re.search(r"\b(genetic|DNA|hereditary)\b", head, re.IGNORECASE):
        return "genetic"
    if re.search(r"\b(sexual|HIV|gynecolog)\b", head, re.IGNORECASE):
        return "sexual_health"
    return "normal"


def _merge(rule: dict, llm_out: dict, valid_types: set) -> dict:
    """Rules are authoritative (validated); the LLM only fills gaps and may
    only make sensitivity MORE restrictive (sensitive-by-default)."""
    merged = dict(rule)
    if llm_out.get("doc_type") in valid_types and rule["doc_type"] == "other":
        merged["doc_type"] = llm_out["doc_type"]
    if rule["date"] == "" and llm_out.get("date"):
        merged["date"] = str(llm_out["date"])
    if rule["issuer"] == "unknown" and llm_out.get("issuer"):
        merged["issuer"] = str(llm_out["issuer"])
    if rule["specialty"] == "unknown" and llm_out.get("specialty"):
        merged["specialty"] = str(llm_out["specialty"])
    sensitive = {"mental_health", "sexual_health", "genetic", "private"}
    if llm_out.get("sensitivity") in sensitive and rule["sensitivity"] == "normal":
        merged["sensitivity"] = llm_out["sensitivity"]
    return merged


def classify_document(doc_id: str, filename: str, pages: list[str], llm=None) -> dict:
    text = "\n".join(pages)
    doc_type = _detect_doc_type(text)
    specialty = _detect_specialty(doc_type, text)
    rule = {
        "doc_id": doc_id,
        "file": filename,
        "doc_type": doc_type,
        "date": _detect_date(text) or "",
        "issuer": _detect_issuer(text),
        "specialty": specialty,
        "sensitivity": _detect_sensitivity(doc_type, specialty, text),
    }
    if llm is not None:
        try:
            out = llm.chat_json(_LLM_SYSTEM, text[:6000], _REGISTRY_SCHEMA)
            return _merge(rule, out, {d for d, _ in DOC_TYPES})
        except Exception:
            pass  # deterministic result stands
    return rule
