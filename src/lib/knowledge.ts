import gold from "../../data/gold/patient_01.json";
import documentTexts from "../data/document-texts.json";

export type DocumentType =
  | "referral"
  | "discharge_letter"
  | "ecg_report"
  | "echo_report"
  | "lab_results"
  | "medication_plan"
  | "allergy_pass"
  | "therapy_report"
  | "specialist_report"
  | "consultation"
  | "other";
export type Sensitivity =
  "normal" | "mental_health" | "sexual_health" | "genetic" | "private";
export type RegistryEntry = {
  doc_id: string;
  file: string;
  doc_type: DocumentType;
  date: string;
  issuer: string;
  specialty: string;
  sensitivity: Sensitivity;
};
export type SourceFact = {
  type: string;
  value: string;
  doc_id: string;
  page: number;
  quote: string;
  date: string;
  drug?: string;
  test?: string;
  flag?: string;
};
export type KnowledgeSnapshot = {
  patientId: string;
  registry: RegistryEntry[];
  facts: SourceFact[];
  mode: "prepared-sample" | "local-model";
};

export const patient = {
  id: gold.patient_id,
  name: "Lukas Brenner",
  firstName: "Lukas",
  initials: "LB",
  dateOfBirth: "1968-04-12",
};
export const referenceDate = gold.expected.reference_date;
export const visit = {
  ...gold.expected.visit,
  time: "09:30",
  label: "Cardiology appointment",
};
export const documentLabels: Record<DocumentType, string> = {
  referral: "Cardiology referral",
  discharge_letter: "Hospital discharge letter",
  ecg_report: "ECG report",
  echo_report: "Heart ultrasound report",
  lab_results: "Laboratory results",
  medication_plan: "Medication plan",
  allergy_pass: "Allergy passport",
  therapy_report: "Psychotherapy summary",
  specialist_report: "Dermatology report",
  consultation: "Consultation",
  other: "Medical document",
};

export function validateKnowledge(
  snapshot: KnowledgeSnapshot,
): KnowledgeSnapshot {
  const ids = new Set(snapshot.registry.map((document) => document.doc_id));
  if (ids.size !== snapshot.registry.length)
    throw new Error("Document identifiers must be unique.");
  for (const document of snapshot.registry) {
    if (
      !document.doc_id ||
      !documentLabels[document.doc_type] ||
      !/^\d{4}-\d{2}-\d{2}$/.test(document.date) ||
      !document.issuer ||
      ![
        "normal",
        "mental_health",
        "sexual_health",
        "genetic",
        "private",
      ].includes(document.sensitivity)
    )
      throw new Error(`Invalid document: ${document.doc_id}`);
  }
  for (const fact of snapshot.facts) {
    if (
      !ids.has(fact.doc_id) ||
      !fact.value ||
      !fact.quote ||
      !Number.isInteger(fact.page) ||
      fact.page < 1 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(fact.date)
    )
      throw new Error(
        `A fact needs a valid document, page, quote and date: ${fact.doc_id}`,
      );
  }
  return snapshot;
}

// Model extraction will produce this same validated registry + facts contract.
// This step deliberately reads prepared synthetic data; it makes no inference call.
export const sampleKnowledge = validateKnowledge({
  patientId: gold.patient_id,
  registry: gold.registry as RegistryEntry[],
  facts: gold.facts as SourceFact[],
  mode: "prepared-sample",
});
export const sourceTexts: Record<string, string> = documentTexts;
const pdfAssets = import.meta.glob("../../data/synthetic/patient_01/*.pdf", {
  query: "?url",
  import: "default",
  eager: true,
}) as Record<string, string>;
export function sourcePdfUrl(file: string) {
  const url = pdfAssets[`../../data/synthetic/patient_01/${file}`];
  if (!url) throw new Error(`The source PDF is missing: ${file}`);
  return url;
}

export function currentMedication(facts: SourceFact[]) {
  const latest = new Map<string, SourceFact>();
  for (const fact of facts.filter((f) => f.type === "medication" && f.drug)) {
    const previous = latest.get(fact.drug!);
    if (!previous || fact.date > previous.date) latest.set(fact.drug!, fact);
  }
  return [...latest.values()];
}
