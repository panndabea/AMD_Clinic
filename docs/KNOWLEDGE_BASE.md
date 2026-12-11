# Knowledge-base integration

The interface uses the synthetic Lukas Brenner scenario added in upstream commit `166cc41`. The original PDFs, gold data and YAML recipe remain unchanged. The earlier Doctor Zhivago interface and simplified navigation are retained.

## Data and inference boundary

`src/lib/knowledge.ts` defines the validated `KnowledgeSnapshot` contract: a document registry, atomic facts and a processing mode. Every fact needs a document ID, page, quote and date. The current snapshot is explicitly `prepared-sample` and reads the registry and facts from the gold fixture. No extraction accuracy is claimed: these are pre-extracted sample answers, not model output.

The next local-model integration should produce the same validated registry/facts contract from actual document text. It can replace the fixture without changing deterministic recipe rules or consent and sharing controls. `.env.example` records the intended configuration names; the current UI does not consume them. No Lemonade, microphone or cloud service is called by this version.

`src/lib/records.ts` maps source documents into the archive. `src/lib/recipe.ts` evaluates `recipes/cardiology.yaml`; it does not read the gold `expected.recipe_check` or `expected.share_by_default` answers. Tests use those expected answers as an independent oracle.

## Behavior

- Ten original PDFs are available locally, grouped into Heart health, Medications, Allergies and Other care.
- The 18 December appointment and 11 December reference date come from the scenario. The appointment time is taken from D01.
- Recipe checks compare document kinds, named laboratory tests, specialties and calendar date cutoffs. The baseline ECG is 22 months old; the baseline echo report is absent.
- Latest medication mentions are computed per drug. An older medication plan does not become current when the newest plan is deselected.
- The 2009 allergy record remains relevant regardless of age.
- The baseline default package contains D01, D02, D03, D04, D07 and D08. Older labs and medication history are optional. D09 requires a patient opt-in; D10 is not relevant to the visit.
- Imported files are not analyzed. The patient checks document kind and date manually. General imports are private by default, with an explicit selection needed to share them. Imports contain no invented extracted facts.
- A sample ultrasound can fill the placeholder to demonstrate the interaction. It is clearly a generated demo report without clinical findings, separate from the original ten-PDF dataset.

## Sources and export

The UI shows the exact source quote and page for each prepared fact and can display or download the original PDF. Export copies the selected originals byte for byte. It adds `00-Appointment-brief.pdf` and `source-notes.json`; both use only facts whose sources are selected. The brief cites document IDs and pages and links to the included source files. Laboratory values and printed flags are reproduced without interpretation.

The omitted-records list is visible to the patient only. Excluded document names, content and facts are not added to the export. Sensitive records are included only after explicit selection.

Bundled PDF URLs are resolved on each launch and are not persisted, so a fresh build cannot strand saved records with obsolete asset URLs. Metadata and imported files are stored locally under Lukas's separate demo namespace.

## Updating the synthetic inputs

`src/data/document-texts.json` contains text extracted with Poppler, and `document-hashes.json` records SHA-256 hashes of the corresponding originals. To regenerate after changing the source PDFs:

```bash
# Requires pdftotext from Poppler on the developer's machine.
npm run knowledge:sync
npm test
npm run build
```

The application itself needs neither Poppler nor Python. Tests verify that cached text corresponds to the original PDFs and that every prepared quote exists in that text. Original files remain read-only. `data/real/` is ignored by Git.
