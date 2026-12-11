"""Visit recipe: hand-written rules (recipes/*.yaml) + deterministic check.

The "missing / outdated" decision is pure code, never a model decision.
Includes a tiny YAML subset parser (scalars, inline lists, lists of dicts)
so the app has zero third-party dependencies.
"""

import re
from datetime import date

from .pdftext import collapse


def _indent(line: str) -> int:
    return len(line) - len(line.lstrip())


def _scalar(s: str):
    s = s.strip()
    if s.startswith("[") and s.endswith("]"):
        inner = s[1:-1].strip()
        return [_scalar(x) for x in inner.split(",")] if inner else []
    if (s[:1] + s[-1:]) in ('""', "''") and len(s) >= 2:
        return s[1:-1]
    if s.lower() in ("null", "~", ""):
        return None
    if re.fullmatch(r"-?\d+", s):
        return int(s)
    if re.fullmatch(r"-?\d+\.\d+", s):
        return float(s)
    return s


def _clean_line(line: str) -> str:
    line = line.split(" #")[0].rstrip()
    return line


def _block(lines: list[str], i: int, indent: int):
    """Parse one block (dict or list) starting at lines[i] with given indent."""
    if lines[i].strip().startswith("- "):
        items = []
        while i < len(lines) and lines[i].strip().startswith("- ") and _indent(lines[i]) == indent:
            rest = lines[i].strip()[2:]
            if ":" in rest and not rest.strip().startswith("["):
                k, _, v = rest.partition(":")
                d = {k.strip(): (_scalar(v) if v.strip() else None)}
                i += 1
                while (i < len(lines) and lines[i].strip()
                       and not lines[i].strip().startswith("- ")
                       and _indent(lines[i]) > indent):
                    k2, _, v2 = lines[i].strip().partition(":")
                    d[k2.strip()] = _scalar(v2)
                    i += 1
                items.append(d)
            else:
                items.append(_scalar(rest))
                i += 1
        return items, i
    d = {}
    while i < len(lines) and lines[i].strip() and not lines[i].strip().startswith("- "):
        k, _, v = lines[i].strip().partition(":")
        if v.strip() == "" and i + 1 < len(lines) and lines[i + 1].strip():
            d[k.strip()], i = _block(lines, i + 1, _indent(lines[i + 1]))
        else:
            d[k.strip()] = _scalar(v)
            i += 1
    return d, i


def load_recipe(path: str) -> dict:
    with open(path, encoding="utf-8") as fh:
        lines = [_clean_line(l) for l in fh.read().splitlines()]
    lines = [l for l in lines if l.strip()]
    obj, i = _block(lines, 0, 0)
    return obj


def months_between(iso_from: str, iso_to: str) -> int:
    d1 = date.fromisoformat(iso_from)
    d2 = date.fromisoformat(iso_to)
    months = (d2.year - d1.year) * 12 + (d2.month - d1.month)
    if d2.day < d1.day:
        months -= 1
    return months


def _doc_has_test(facts: list[dict], doc_id: str, test: str) -> bool:
    return any(f["type"] == "lab_value" and f["doc_id"] == doc_id
               and test.lower() in collapse(f.get("test", "")).lower()
               for f in facts)


def candidates_for(req: dict, registry: list[dict], facts: list[dict]) -> list[dict]:
    """All documents that could satisfy a requirement (regardless of age)."""
    out = []
    for d in registry:
        if d["doc_type"] != req["doc_type"]:
            continue
        if req.get("specialty") and d["specialty"] != req["specialty"]:
            continue
        test = req.get("must_contain_test")
        if test and not _doc_has_test(facts, d["doc_id"], test):
            continue
        out.append(d)
    return sorted(out, key=lambda d: (d["date"], d["doc_id"]))


_MISSING_HINTS = {
    "echocardiogram": ("echo", "echocardiograph"),
}


def _missing_note(req_id: str, facts: list[dict]) -> str | None:
    """If something was recommended but never done, point to the source."""
    hints = _MISSING_HINTS.get(req_id, (req_id,))
    for f in facts:
        if f["type"] == "recommendation":
            text = collapse(f["value"]).lower()
            if any(h in text for h in hints):
                d = date.fromisoformat(f["date"])
                return f"Recommended in {f['doc_id']} ({d.month:02d}/{d.year}), no report found"
    return None


def check_recipe(recipe: dict, registry: list[dict], facts: list[dict],
                 reference_date: str) -> dict:
    """Deterministic ok / outdated / missing for every requirement."""
    result = {}
    for req in recipe["required"]:
        req_id = req["id"]
        cands = candidates_for(req, registry, facts)
        if not cands:
            entry = {"status": "missing"}
            note = _missing_note(req_id, facts)
            if note:
                entry["note"] = note
            result[req_id] = entry
            continue
        latest = cands[-1]
        max_age = req.get("max_age_months")
        age = months_between(latest["date"], reference_date)
        entry = {"status": "ok", "doc_id": latest["doc_id"], "age_months": age}
        if max_age is not None and age > max_age:
            entry.update(status="outdated", max_age_months=max_age)
        result[req_id] = entry
    return result
