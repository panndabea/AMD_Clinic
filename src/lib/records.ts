import {
  documentLabels,
  patient,
  referenceDate,
  sampleKnowledge,
  sourcePdfUrl,
  sourceTexts,
  type DocumentType,
  type RegistryEntry,
  type Sensitivity,
  type SourceFact,
} from "./knowledge";

export type TopicId =
  "heart-health" | "medications" | "allergies" | "other-care";
export type HealthRecord = {
  id: string;
  title: string;
  date: string;
  topic: TopicId;
  type: "consultation" | "report" | "referral" | "prescription";
  status: "available" | "missing";
  doctor: string;
  description: string;
  content: string;
  recommendation?: string;
  transcript?: string;
  attachment?: boolean;
  docType: DocumentType;
  specialty: string;
  sensitivity: Sensitivity;
  facts: SourceFact[];
  sourceFile?: string;
  sourceUrl?: string;
};
export const topics: { id: TopicId; name: string; description: string }[] = [
  {
    id: "heart-health",
    name: "Heart health",
    description: "Cardiology, examinations and laboratory results",
  },
  {
    id: "medications",
    name: "Medications",
    description: "Current and previous medication plans",
  },
  { id: "allergies", name: "Allergies", description: "Your allergy records" },
  {
    id: "other-care",
    name: "Other care",
    description: "Other specialist and sensitive records",
  },
];
function topicFor(entry: RegistryEntry): TopicId {
  if (entry.doc_type === "medication_plan") return "medications";
  if (entry.doc_type === "allergy_pass") return "allergies";
  return ["cardiology", "general_practice", "laboratory"].includes(
    entry.specialty,
  )
    ? "heart-health"
    : "other-care";
}
export function recordsFromKnowledge(
  snapshot = sampleKnowledge,
): HealthRecord[] {
  return snapshot.registry.map((entry) => ({
    id: entry.doc_id,
    title: documentLabels[entry.doc_type],
    date: entry.date,
    topic: topicFor(entry),
    type:
      entry.doc_type === "referral"
        ? "referral"
        : entry.doc_type === "medication_plan"
          ? "prescription"
          : "report",
    status: "available",
    doctor: entry.issuer,
    description: entry.issuer,
    content: sourceTexts[entry.doc_id] || "",
    docType: entry.doc_type,
    specialty: entry.specialty,
    sensitivity: entry.sensitivity,
    facts: snapshot.facts.filter((fact) => fact.doc_id === entry.doc_id),
    sourceFile: entry.file,
    sourceUrl: sourcePdfUrl(entry.file),
  }));
}
export const missingEcho: HealthRecord = {
  id: "missing-echo",
  title: "Heart ultrasound report",
  date: "2025-02-10",
  topic: "heart-health",
  type: "report",
  status: "missing",
  doctor: "Recommended in the hospital discharge letter",
  description: "Recommended in your hospital letter. No report was found.",
  content: "",
  docType: "echo_report",
  specialty: "cardiology",
  sensitivity: "normal",
  facts: [],
};
export const initialRecords: HealthRecord[] = [
  ...recordsFromKnowledge(),
  missingEcho,
];
export const transcript = `Dr. Wolff: Good morning, Lukas. Let’s check what you need for your cardiology appointment on December 18.\n\nLukas: I have my referral and the laboratory results from October.\n\nDr. Wolff: Please bring those, your updated medication plan from September, your allergy passport and your hospital documents.\n\nLukas: Is the medication plan from February still the one to use?\n\nDr. Wolff: The September plan is the latest document. It lists bisoprolol 5 mg and atorvastatin 20 mg, alongside apixaban and ramipril. The February plan is an older record.\n\nLukas: I also have the ECG from my hospital stay.\n\nDr. Wolff: That is from February 2025. Your visit checklist asks for an ECG from the last twelve months. The discharge letter also recommended a heart ultrasound, but there is no report in this archive. Please ask the practice about both before your appointment.\n\nLukas: I will bring the documents together.\n\nDr. Wolff: Review the selection before sharing it. Your psychotherapy note does not need to be included by default.`;
export const consultation: HealthRecord = {
  id: "consultation-dec-11",
  title: "Consultation with Dr. Wolff",
  date: referenceDate,
  topic: "heart-health",
  type: "consultation",
  status: "available",
  doctor: "Dr. med. Petra Wolff",
  description: "Preparing for your cardiology appointment.",
  content:
    "You reviewed the documents for your cardiology appointment on December 18. The latest medication plan is from September 14. Your ECG is older than the visit checklist allows, and no heart ultrasound report was found.",
  recommendation:
    "Bring the referral, latest laboratory results, September medication plan, allergy passport and hospital documents. Ask the practice about an updated ECG and the missing heart ultrasound report.",
  transcript,
  docType: "consultation",
  specialty: "general_practice",
  sensitivity: "normal",
  facts: [],
};
export function topicName(id: TopicId) {
  return topics.find((t) => t.id === id)?.name || "Health records";
}
export function sortedRecords(records: HealthRecord[], topic?: TopicId) {
  return records
    .filter((r) => !topic || r.topic === topic)
    .sort((a, b) => b.date.localeCompare(a.date));
}
export function availableForAppointment(
  records: HealthRecord[],
  topic?: TopicId,
) {
  return sortedRecords(records, topic).filter((r) => r.status === "available");
}
export function upsertRecord(records: HealthRecord[], record: HealthRecord) {
  return [...records.filter((r) => r.id !== record.id), record];
}
export function selectedAvailable(records: HealthRecord[], ids: string[]) {
  return sortedRecords(records).filter(
    (r) => r.status === "available" && ids.includes(r.id),
  );
}
export function dateLabel(date: string, short = false) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: short ? "short" : "long",
    ...(short ? {} : { year: "numeric" }),
  });
}

const STORAGE_KEY = `medvault-${patient.id}-knowledge-v1`;
export function loadRecords(): HealthRecord[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "null",
    );
    if (
      Array.isArray(stored) &&
      stored.every(
        (r) =>
          r &&
          typeof r.id === "string" &&
          typeof r.title === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
          topics.some((t) => t.id === r.topic) &&
          ["available", "missing"].includes(r.status) &&
          typeof r.content === "string" &&
          typeof r.docType === "string" &&
          Array.isArray(r.facts) &&
          [
            "normal",
            "mental_health",
            "sexual_health",
            "genetic",
            "private",
          ].includes(r.sensitivity),
      )
    ) {
      // Resolve bundled assets again after each build; never persist stale hashed URLs.
      return stored.map((r) => ({
        ...r,
        sourceUrl: r.sourceFile ? sourcePdfUrl(r.sourceFile) : undefined,
      }));
    }
  } catch {
    /* Start from the synthetic knowledge base if local storage is unavailable or invalid. */
  }
  return structuredClone(initialRecords);
}
export function persistRecords(records: HealthRecord[]) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(records.map(({ sourceUrl: _url, ...record }) => record)),
  );
}
