import { parse } from "yaml";
import recipeText from "../../recipes/cardiology.yaml?raw";
import { currentMedication, referenceDate, type SourceFact } from "./knowledge";
import { sortedRecords, type HealthRecord } from "./records";

export type VisitRequirement = {
  id: string;
  doc_type: string;
  max_age_months: number | null;
  must_contain_test?: string;
  specialty?: string;
};
export type VisitRecipe = {
  visit_type: string;
  label: string;
  required: VisitRequirement[];
  always_include_facts: string[];
  relevant_specialties: string[];
  exclude_by_default_sensitivity: string[];
};
export type RecipeCheck = {
  id: string;
  label: string;
  status: "ok" | "outdated" | "missing";
  record?: HealthRecord;
  ageMonths?: number;
  maxAgeMonths: number | null;
};
const parsed: unknown = parse(recipeText);
function validateRecipe(value: unknown): VisitRecipe {
  const recipe = value as VisitRecipe;
  if (
    !recipe ||
    !Array.isArray(recipe.required) ||
    !Array.isArray(recipe.always_include_facts) ||
    !Array.isArray(recipe.relevant_specialties) ||
    !Array.isArray(recipe.exclude_by_default_sensitivity) ||
    !recipe.required.every(
      (r) =>
        typeof r.id === "string" &&
        typeof r.doc_type === "string" &&
        (r.max_age_months === null ||
          (Number.isInteger(r.max_age_months) && r.max_age_months >= 0)),
    )
  )
    throw new Error("The visit recipe is invalid.");
  return recipe;
}
export const cardiologyRecipe = validateRecipe(parsed);
const labels: Record<string, string> = {
  ecg: "ECG report",
  echocardiogram: "Heart ultrasound report",
  lipid_panel: "Cholesterol results",
  renal_function: "Kidney function results",
  current_medication: "Medication plan",
  cardiology_letters: "Hospital letter",
};
export function monthsBetween(earlier: string, later: string) {
  const start = new Date(`${earlier}T12:00:00Z`),
    end = new Date(`${later}T12:00:00Z`);
  return (
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    end.getUTCMonth() -
    start.getUTCMonth() -
    (end.getUTCDate() < start.getUTCDate() ? 1 : 0)
  );
}
function cutoffDate(reference: string, months: number) {
  const date = new Date(`${reference}T12:00:00Z`),
    day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() - months);
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return date.toISOString().slice(0, 10);
}
export function checkRecipe(
  records: HealthRecord[],
  recipe = cardiologyRecipe,
  today = referenceDate,
): RecipeCheck[] {
  return recipe.required.map((requirement) => {
    const record = sortedRecords(records).find(
      (r) =>
        r.status === "available" &&
        r.date <= today &&
        r.docType === requirement.doc_type &&
        (!requirement.specialty || r.specialty === requirement.specialty) &&
        (!requirement.must_contain_test ||
          r.facts.some(
            (f) =>
              f.type === "lab_value" &&
              f.test === requirement.must_contain_test,
          )),
    );
    return {
      id: requirement.id,
      label: labels[requirement.id] || requirement.id,
      status: !record
        ? "missing"
        : requirement.max_age_months !== null &&
            record.date < cutoffDate(today, requirement.max_age_months)
          ? "outdated"
          : "ok",
      record,
      ageMonths: record ? monthsBetween(record.date, today) : undefined,
      maxAgeMonths: requirement.max_age_months,
    };
  });
}
export function appointmentSelection(
  records: HealthRecord[],
  recipe = cardiologyRecipe,
) {
  const available = sortedRecords(records).filter(
    (r) => r.status === "available",
  );
  const requiredIds = new Set(
    checkRecipe(records, recipe).flatMap((check) =>
      check.record ? [check.record.id] : [],
    ),
  );
  const selected: string[] = [],
    optional: string[] = [],
    sensitive: string[] = [],
    unrelated: string[] = [];
  for (const record of available) {
    if (
      record.sensitivity === "private" ||
      recipe.exclude_by_default_sensitivity.includes(record.sensitivity)
    ) {
      sensitive.push(record.id);
      continue;
    }
    const always = record.facts.some((f) =>
      recipe.always_include_facts.includes(f.type),
    );
    const relevant = recipe.relevant_specialties.includes(record.specialty);
    if (record.docType === "medication_plan" && !requiredIds.has(record.id)) {
      optional.push(record.id);
      continue;
    }
    if (record.docType === "lab_results" && !requiredIds.has(record.id)) {
      optional.push(record.id);
      continue;
    }
    if (
      requiredIds.has(record.id) ||
      always ||
      (relevant && ["referral", "consultation"].includes(record.docType))
    )
      selected.push(record.id);
    else if (relevant) optional.push(record.id);
    else unrelated.push(record.id);
  }
  return { selected, optional, sensitive, unrelated };
}
export function factsForBrief(
  allRecords: HealthRecord[],
  selectedIds: string[],
) {
  const available = allRecords.filter(
    (r) => r.status === "available" && r.date <= referenceDate,
  );
  const facts = available.flatMap((r) => r.facts);
  const selected = new Set(selectedIds);
  const latestLabs = new Map<string, SourceFact>();
  for (const fact of facts.filter((f) => f.type === "lab_value" && f.test)) {
    if (
      !latestLabs.has(fact.test!) ||
      fact.date > latestLabs.get(fact.test!)!.date
    )
      latestLabs.set(fact.test!, fact);
  }
  const useful = [
    ...facts.filter((f) =>
      ["visit_reason", "diagnosis", "allergy"].includes(f.type),
    ),
    ...currentMedication(facts),
    ...latestLabs.values(),
  ];
  return useful.filter((f) => selected.has(f.doc_id));
}
export function medicationHistory(records: HealthRecord[]) {
  return records
    .filter((r) => r.status === "available")
    .flatMap((r) => r.facts)
    .filter((f) => f.type === "medication")
    .sort((a, b) => b.date.localeCompare(a.date));
}
