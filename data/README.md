# Synthetic patient data (fictional, safe to commit)

All documents describe a **fictional** patient, Lukas Brenner (born 12.04.1968, Berlin).
No real medical data. Real patient files go in `data/real/`, which is git-ignored.

## Scenario
Lukas has a **cardiology visit on 18.12.2026**. The reference date for "today" in the demo is **11.12.2026**.
The app should prepare a one-page brief and a minimal share package for the cardiologist.

## Files
| ID  | File | Type | What it tests |
|-----|------|------|---------------|
| D01 | referral_cardiology_2026-11-28 | referral | Reason for the visit |
| D02 | discharge_letter_2025-02-10 | discharge letter | Diagnoses, discharge meds, echo recommendation |
| D03 | ecg_report_2025-02-08 | ECG | **Outdated** (22 months, recipe max 12) |
| D04 | lab_results_2026-10-20 | lab | Recent lipids + renal function, H flags |
| D05 | lab_results_2025-06-03 | lab | Older values (trend LDL 131 → 142) |
| D06 | prescription_2025-02-12 | medication plan | **Old** dose of bisoprolol (2.5 mg) |
| D07 | prescription_2026-09-14 | medication plan | **Current** meds (bisoprolol 5 mg, atorvastatin new) |
| D08 | allergy_pass_2009-05-19 | allergy pass | Old but still relevant (allergies never expire) |
| D09 | psychotherapy_summary_2026-07-02 | therapy report | **Sensitive**, excluded by default |
| D10 | dermatology_report_2026-05-11 | specialist report | Not relevant to cardiology |

**Missing on purpose:** echocardiogram (recommended in D02, never done).

## Gold file
`data/gold/patient_01.json` contains:
- `registry`: expected classification of each document
- `facts`: expected extracted facts, each with `doc_id`, `quote` and `date`
- `expected`: the expected outcome (current meds, recipe check, what to share or exclude, demo moments)

Use it to measure extraction accuracy (precision/recall on facts) and to test the recipe logic.

## Recipe
`recipes/cardiology.yaml` is written by hand. The "missing/outdated" check is deterministic code, not the model.

## Setup
```
# .env
DATA_DIR=./data/synthetic/patient_01
```
Add `data/real/` to `.gitignore`.
