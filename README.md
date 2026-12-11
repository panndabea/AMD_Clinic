# AMD_Clinic

**A local AI agent that prepares your medical visit before anything leaves your computer.**

Built at *Local Hack for Local AI* (Copernicus Berlin × AMD, December 2026). Runs fully on-device with [Lemonade](https://lemonade-server.ai) on AMD Ryzen AI hardware.

---

## The problem

Before a specialist visit, patients have their medical history scattered across dozens of PDFs: hospital letters, lab results, medication plans, old ECGs. Two things go wrong:

- **The doctor spends the visit reconstructing the history** instead of advising, often because a key document is missing or out of date.
- **Patients over-share or under-share.** They send everything, including notes the specialist doesn't need, or forget the one result that matters.

Medical records are the most private data a person has. Uploading them to a cloud AI to get organized is exactly what most patients should not have to do.

## The solution

AMD_Clinic reads the patient's local folder, builds a structured picture of their health history, checks it against what the upcoming visit requires, and prepares a **minimal share package** for the doctor. Nothing is sent until the patient approves it.

1. **Inventory**: classify every document (type, date, issuer, specialty, sensitivity).
2. **Situation**: extract atomic facts (medications, diagnoses as written, lab values, allergies), each linked to its source document and quote, and build a timeline.
3. **Action**: compare against a visit recipe (e.g. cardiology), flag what is missing or outdated, and generate a one-page brief plus the selected documents for the doctor.

**The doctor arrives prepared to advise. The patient stays in control of what is shared.**

## Design principles

- 🔒 **Local by default.** Inference runs on-device via Lemonade. No document, extract or embedding leaves the machine unless the patient exports it.
- 📎 **Every line has a source.** Each fact in the brief links back to the document and quote it came from, so the patient can verify it in a glance.
- 🩺 **Organizes, never diagnoses.** The app does not interpret results. Lab flags are shown only as printed on the report.
- 📋 **Rules are written by humans.** What a visit requires lives in hand-written recipes (`recipes/*.yaml`). The "missing / outdated" check is deterministic code, not a model decision.
- 🙈 **Sensitive by default.** Mental health, sexual health and genetic documents are excluded from sharing unless the patient opts in.

## Architecture

```
raw documents (read-only)
        │
        ▼
[1] Document registry ──► doc_id, type, date, issuer, specialty, sensitivity
        │
        ▼
[2] Atomic facts ───────► type, value, doc_id, page, quote, date
        │                  (current medication = latest mention, computed in code)
        ▼
[3] RAG index ──────────► free-text questions from the patient only
        │
        ▼
Visit recipe check ─────► ok / outdated / missing
        │
        ▼
Share package ──────────► one-page brief + selected docs + "not shared" list
        │
        ▼
Patient approval ───────► export (PDF)
```

- **Model serving:** Lemonade Server (OpenAI-compatible API), NPU / iGPU on Ryzen AI.
- **Extraction:** structured JSON output, validated with a schema; one retry on invalid output.
- **Storage:** SQLite and a local folder. No external database.

## Repository structure

```
AMD_Clinic/
├── data/
│   ├── synthetic/patient_01/   # fictional patient record (10 PDFs), safe to commit
│   ├── gold/patient_01.json    # expected registry, facts and outcome, used for evaluation
│   ├── real/                   # git-ignored, real data never goes in the repo
│   └── README.md               # description of the synthetic scenario
├── recipes/
│   └── cardiology.yaml         # what a cardiology visit requires
├── .env.example
└── README.md
```

## Getting started

1. Install and start [Lemonade Server](https://lemonade-server.ai) and load an instruct model.
2. Copy the environment template and adjust it to your machine:
   ```bash
   cp .env.example .env
   ```
   | Variable | Meaning |
   |---|---|
   | `DATA_DIR` | Folder with the patient's documents |
   | `REFERENCE_DATE` | "Today" for the demo, so date checks are reproducible |
   | `LEMONADE_BASE_URL` | Lemonade endpoint (port depends on the Lemonade version, check your install) |
   | `MODEL_NAME` | Model loaded in Lemonade |
3. Run the app *(instructions will follow once the pipeline and UI are merged)*.

## Demo scenario

Fictional patient **Lukas Brenner** has a cardiology visit on **18.12.2026**. From his 10 documents, AMD_Clinic should:

- use the **current** medication plan (bisoprolol 5 mg, not the older 2.5 mg);
- flag the **ECG as outdated** (22 months, the recipe accepts 12);
- flag the **echocardiogram as missing** (recommended in the 2025 discharge letter, never done);
- include the **penicillin allergy** from 2009, because allergies don't expire;
- **exclude the psychotherapy note** by default, with an opt-in for the patient;
- leave out the dermatology report as not relevant.

See `data/README.md` for the full scenario.

## Evaluation

`data/gold/patient_01.json` contains the expected classification and facts for every synthetic document. The extraction step is measured against it (precision and recall on facts, and the share of facts with a valid source quote).

## Roadmap

- More visit recipes (general practice, orthopedics, insurance claims)
- OCR / vision model for scanned documents and photos
- Encrypted local index and one-click deletion of all derived data
- Same architecture for non-medical paperwork: residence permits, rental applications, contracts

## Disclaimer

AMD_Clinic is a hackathon prototype. It is not a medical device and does not provide medical advice. All data in this repository is synthetic.

## Team

*Add names and roles here.*
