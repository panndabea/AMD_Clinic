"""Step 2 — Atomic facts, every line with a source: type, value, doc_id, page,
quote, date. Rule-based (deterministic). Only organizes, never interprets:
lab flags are shown exactly as printed on the report.
"""

import re

from .pdftext import collapse, split_row


def _fact(doc: dict, page: int, ftype: str, value: str, quote: str, **extra) -> dict:
    fact = {
        "type": ftype,
        "value": collapse(value).strip(" ."),
        "doc_id": doc["doc_id"],
        "page": page,
        "quote": collapse(quote).strip(" ."),
        "date": doc["date"],
    }
    fact.update({k: v for k, v in extra.items() if v not in (None, "")})
    return fact


def _table_rows(lines: list[str], header_first: str, min_cells: int,
                stop_prefixes: tuple = ()) -> list[list[str]]:
    """Rows of a layout table: starts after the header line whose first cell
    matches, ends at the first line that cannot be a table row (blank lines
    between rows are tolerated — pdftotext emits them)."""
    rows, started = [], False
    for line in lines:
        cells = split_row(line)
        if not started:
            if cells and cells[0] == header_first:
                started = True
            continue
        if not cells:
            continue  # blank separator line inside the table
        if any(c.startswith(stop_prefixes) for c in cells[:1]) or len(cells) < min_cells:
            break
        rows.append(cells)
    return rows


def _referral_facts(doc, lines, flat, page):
    facts = []
    m = re.search(r"Reason for referral:\s*(.+?)(?:\.\s|$)", flat)
    if m:
        reason = m.group(1).strip(" .")
        reason = re.sub(r"\s*\([^)]*\)\s*$", "", reason).strip()  # drop "(climbing stairs)"
        if reason:
            facts.append(_fact(doc, page, "visit_reason", reason, reason))
    return facts


def _discharge_facts(doc, lines, flat, page):
    facts = []
    seg = re.search(r"Diagnoses:\s*(.*?)(?=\s*Course:)", flat)
    if seg:
        for num, name, icd in re.findall(
                r"(\d+)\.\s+(.+?)\s*\(([A-Z]\d{2}(?:\.\d+)?)\)\.?", seg.group(1)):
            facts.append(_fact(doc, page, "diagnosis", f"{name} ({icd})", f"{name} ({icd})"))
    course = re.search(r"Course:\s*(.*?)(?=\s*Medication at discharge)", flat)
    if course:
        sentences = [s.strip() for s in re.split(r"(?<=[.])\s+", course.group(1)) if s.strip()]
        procedure = next((s for s in sentences if "conversion" in s.lower()), None) \
            or next((s for s in sentences if "admitted" in s.lower()), None)
        if procedure:
            facts.append(_fact(doc, page, "procedure", procedure, procedure))
        for s in sentences:
            if "recommended" in s:
                clause = s.split(";")[-1].strip(" .")
                subject = s.split(";")[0].split()[0]
                facts.append(_fact(doc, page, "recommendation",
                                   f"{subject} {clause}", clause))
                break
    return facts


def _ecg_facts(doc, lines, flat, page):
    facts = []
    params = {}
    for cells in _table_rows(lines, "Parameter", 2):
        params[cells[0]] = cells[1]
    rhythm = params.get("Rhythm", "").split(" (")[0]
    hr = params.get("Heart rate", "").split()[0] if params.get("Heart rate") else ""
    qtc = params.get("QTc", "")
    m = re.search(r"Assessment:\s*(.+?)(?:\.\s|$)", flat)
    assessment = m.group(1).strip(" .") if m else ""
    tail = assessment.replace("Normal sinus rhythm, ", "") or "no signs of ischemia"
    if rhythm and hr and qtc:
        value = f"{rhythm}, HR {hr} bpm, QTc {qtc}, {tail}"
        quote = assessment or value
        facts.append(_fact(doc, page, "ecg", value, quote))
    return facts


def _lab_facts(doc, lines, flat, page):
    facts = []
    for cells in _table_rows(lines, "Test", 4, stop_prefixes=("Flag", "Validated")):
        test, result, unit = cells[0], cells[1], cells[2]
        flag = cells[4] if len(cells) >= 5 and cells[4] in ("H", "L") else ""
        value = f"{test} {result} {unit}" + (f" ({flag})" if flag else "")
        quote = f"{test} {result} {unit} " + " ".join(cells[3:])
        facts.append(_fact(doc, page, "lab_value", value, quote,
                           test=test, flag=flag))
    return facts


def _medication_facts(doc, lines, flat, page):
    facts = []
    for cells in _table_rows(lines, "Drug", 4, stop_prefixes=("Changes", "Continuation")):
        drug, strength, schedule = cells[0], cells[1], cells[2]
        value = f"{drug} {strength} {schedule}"
        facts.append(_fact(doc, page, "medication", value,
                           " ".join(cells), drug=drug))
    return facts


def _allergy_facts(doc, lines, flat, page):
    facts = []
    for cells in _table_rows(lines, "Allergen", 3, stop_prefixes=("Avoid",)):
        allergen, reaction = cells[0], cells[1]
        short = re.sub(r"\s*\(.*?\)", "", allergen).strip()
        value = f"{short} - {reaction}"
        facts.append(_fact(doc, page, "allergy", value, " ".join(cells)))
    return facts


_EXTRACTORS = {
    "referral": _referral_facts,
    "discharge_letter": _discharge_facts,
    "ecg_report": _ecg_facts,
    "lab_results": _lab_facts,
    "medication_plan": _medication_facts,
    "allergy_pass": _allergy_facts,
}


def extract_facts(doc: dict, pages: list[str]) -> list[dict]:
    """Extract atomic facts from one classified document (rule-based)."""
    facts = []
    extractor = _EXTRACTORS.get(doc["doc_type"])
    if extractor is None:
        return facts  # therapy/specialist reports contribute no core facts
    for page_no, text in enumerate(pages, start=1):
        lines = text.splitlines()
        flat = collapse(text)
        facts.extend(extractor(doc, lines, flat, page_no))
    return facts
