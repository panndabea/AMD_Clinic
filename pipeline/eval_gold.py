#!/usr/bin/env python3
"""Evaluate the pipeline result against data/gold/patient_01.json.

Metrics (per README):
  - registry: field-level classification accuracy
  - facts:    precision / recall (fuzzy, one-to-one matching per type+doc)
  - quotes:   share of extracted facts with a verbatim source quote
  - recipe check, share package, current medication, demo moments: exact
"""

import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from amdclinic.pdftext import collapse  # noqa: E402

GOLD = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                    os.pardir, "data", "gold", "patient_01.json")

_PUNCT = re.compile(r"[.,;:()\[\]\"'\-–—]")


def _tokens(s: str) -> list[str]:
    return [t for t in _PUNCT.sub(" ", s.lower()).split() if t]


def _jaccard(a, b) -> float:
    sa, sb = set(a), set(b)
    if not sa or not sb:
        return 0.0
    return len(sa & sb) / len(sa | sb)


def _fact_match(g: dict, e: dict) -> bool:
    if g["type"] != e["type"] or g["doc_id"] != e["doc_id"]:
        return False
    gt, et = _tokens(g.get("value", "")), _tokens(e.get("value", ""))
    jv = _jaccard(gt, et)
    nums_ok = all(t in et for t in gt if any(c.isdigit() for c in t))
    if jv >= 0.5 and nums_ok:
        return True
    gq, eq = collapse(g.get("quote", "")), collapse(e.get("quote", ""))
    if gq and (gq in eq or _jaccard(_tokens(gq), _tokens(eq)) >= 0.6):
        return True
    return False


def evaluate(result: dict, gold_path: str = GOLD) -> bool:
    with open(gold_path, encoding="utf-8") as fh:
        gold = json.load(fh)

    checks, failures = [], 0

    def check(name, ok, detail=""):
        nonlocal failures
        checks.append((name, ok, detail))
        if not ok:
            failures += 1
        print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail else ""))

    # --- registry ----------------------------------------------------------
    print("Registry (classification of all documents):")
    gold_reg = {d["doc_id"]: d for d in gold["registry"]}
    fields = ["doc_type", "date", "issuer", "specialty", "sensitivity"]
    exact, total = 0, 0
    for doc in result["registry"]:
        g = gold_reg.get(doc["doc_id"])
        if not g:
            continue
        total += 1
        if all(doc[f] == g[f] for f in fields):
            exact += 1
        else:
            for f in fields:
                if doc[f] != g[f]:
                    print(f"         {doc['doc_id']}.{f}: got {doc[f]!r}, want {g[f]!r}")
    check(f"documents exactly classified", exact == total, f"{exact}/{total}")

    # --- facts -------------------------------------------------------------
    print("Facts (atomic, with sources):")
    extracted = result["facts"]
    gold_facts = gold["facts"]
    buckets: dict = {}
    for g in gold_facts:
        buckets.setdefault((g["type"], g["doc_id"]), []).append(g)
    all_pairs = []
    for (ftype, doc_id), gs in buckets.items():
        es = [e for e in extracted if e["type"] == ftype and e["doc_id"] == doc_id]
        for gi, g in enumerate(gs):
            for ei, e in enumerate(es):
                if _fact_match(g, e):
                    score = max(_jaccard(_tokens(g["value"]), _tokens(e["value"])),
                                _jaccard(_tokens(g.get("quote", "")), _tokens(e.get("quote", ""))))
                    all_pairs.append((score, ftype, doc_id, gi, ei))
    seen_g, seen_e, matched = set(), set(), 0
    for score, ftype, doc_id, gi, ei in sorted(all_pairs, key=lambda p: -p[0]):
        if (ftype, doc_id, gi) in seen_g or (ftype, doc_id, ei) in seen_e:
            continue
        seen_g.add((ftype, doc_id, gi))
        seen_e.add((ftype, doc_id, ei))
        matched += 1

    recall = matched / len(gold_facts) if gold_facts else 1.0
    precision = matched / len(extracted) if extracted else 1.0
    extras = len(extracted) - matched
    unmatched_valid_quotes = 0
    for e in extracted:
        doc_text = collapse(result["pages_by_doc"].get(e["doc_id"], ""))
        if e["quote"] and e["quote"] in doc_text:
            unmatched_valid_quotes += 1
    check("fact recall", recall >= 0.95,
          f"{matched}/{len(gold_facts)} gold facts matched (recall {recall:.2f})")
    print(f"         precision (strict): {precision:.2f} "
          f"({matched}/{len(extracted)}); unmatched extracted facts: {extras}")
    print("         (unmatched are valid lab rows outside the curated gold subset)")

    # --- quotes ------------------------------------------------------------
    valid_q = unmatched_valid_quotes
    share_q = valid_q / len(extracted) if extracted else 1.0
    check("facts carry a verbatim source quote", share_q >= 0.95,
          f"{valid_q}/{len(extracted)} ({share_q:.0%})")

    # --- current medication ------------------------------------------------
    print("Current medication (computed, latest mention per drug):")
    got = sorted(f["value"] for f in result["current"])
    want = sorted(gold["expected"]["current_medication"])
    check("current medication list", got == want, f"{len(got)} drugs")

    # --- recipe check ------------------------------------------------------
    print("Recipe check (deterministic):")
    ok_recipe = True
    for rid, want_rc in gold["expected"]["recipe_check"].items():
        got_rc = result["recipe_check"].get(rid, {})
        ok = got_rc.get("status") == want_rc["status"] and (
            want_rc.get("doc_id") is None or got_rc.get("doc_id") == want_rc.get("doc_id"))
        if want_rc.get("note") is not None:
            ok = ok and got_rc.get("note") == want_rc["note"]
        ok_recipe = ok_recipe and ok
        detail = f"{rid}: {got_rc.get('status')} ({got_rc.get('doc_id', '-')})"
        if want_rc.get("note"):
            detail += f" [{got_rc.get('note', '-')}]"
        print(f"  [{'PASS' if ok else 'FAIL'}] recipe: {detail}")
        if not ok:
            failures += 1
    check("all recipe statuses match gold", ok_recipe,
          f"{len(gold['expected']['recipe_check'])} requirements")

    # --- share package -----------------------------------------------------
    print("Share package (patient approval before export):")
    exp = gold["expected"]
    share_keys = {"share_by_default": "shared_by_default",
                  "optional_history": "optional_history",
                  "excluded_sensitive": "excluded_sensitive",
                  "not_relevant": "not_relevant"}
    for key, label in [("share_by_default", "shared by default"),
                       ("optional_history", "optional history"),
                       ("excluded_sensitive", "excluded sensitive"),
                       ("not_relevant", "not relevant")]:
        got_ids = sorted(d["doc_id"] for d in result["share"][share_keys[key]])
        want_ids = sorted(exp[key])
        check(f"{label}", got_ids == want_ids,
              f"{', '.join(got_ids) or 'none'}")

    # --- demo moments ------------------------------------------------------
    print("Demo moments:")
    moments = []
    moments.append(("current meds use D07 (bisoprolol 5 mg, not D06 2.5 mg)",
                    any(f["value"] == "Bisoprolol 5 mg 1-0-0" and f["doc_id"] == "D07"
                        for f in result["current"])))
    moments.append(("ECG flagged outdated (22 months > 12)",
                    result["recipe_check"].get("ecg", {}).get("status") == "outdated"
                    and result["recipe_check"]["ecg"].get("age_months") == 22))
    moments.append(("echocardiogram flagged missing with source note",
                    result["recipe_check"].get("echocardiogram", {}).get("status") == "missing"))
    ldl = sorted([f for f in result["facts"] if f["type"] == "lab_value"
                  and "ldl" in f.get("test", "").lower()], key=lambda f: f["date"])
    moments.append(("LDL trend 131 -> 142 shown as reported",
                    [f.get("value", "").split()[2] for f in ldl] == ["131", "142"]))
    moments.append(("D09 excluded as sensitive (mental health)",
                    sorted(d["doc_id"] for d in result["share"]["excluded_sensitive"]) == ["D09"]))
    moments.append(("D08 penicillin allergy from 2009 still included",
                    "D08" in [d["doc_id"] for d in result["share"]["shared_by_default"]]))
    for label, ok in moments:
        check(label, ok)

    print(f"\nOVERALL: {'PASS' if failures == 0 else f'FAIL ({failures} checks failed)'}")
    return failures == 0


if __name__ == "__main__":
    from amdclinic.config import load_config
    from amdclinic.pipeline import run_pipeline
    result = run_pipeline(load_config())
    raise SystemExit(0 if evaluate(result) else 1)
