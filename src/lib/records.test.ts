import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import hashes from "../data/document-hashes.json";
import { describe, expect, it } from "vitest";
import gold from "../../data/gold/patient_01.json";
import {
  currentMedication,
  sampleKnowledge,
  sourceTexts,
  validateKnowledge,
} from "./knowledge";
import {
  checkRecipe,
  appointmentSelection,
  factsForBrief,
  monthsBetween,
} from "./recipe";
import {
  consultation,
  initialRecords,
  missingEcho,
  selectedAvailable,
  sortedRecords,
  upsertRecord,
} from "./records";

const normalized = (text: string) => text.replace(/\s+/g, " ").trim();
describe("the repository knowledge base", () => {
  it("uses the ten original documents and keeps each extracted fact linked to a source quote", () => {
    expect(sampleKnowledge.registry).toHaveLength(10);
    for (const document of sampleKnowledge.registry) {
      const bytes = readFileSync(
        new URL(
          `../../data/synthetic/patient_01/${document.file}`,
          import.meta.url,
        ),
      );
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(
        hashes[document.doc_id as keyof typeof hashes],
      );
    }
    expect(initialRecords.filter((record) => record.sourceFile)).toHaveLength(
      10,
    );
    for (const fact of sampleKnowledge.facts) {
      expect(normalized(sourceTexts[fact.doc_id]), fact.doc_id).toContain(
        normalized(fact.quote),
      );
      expect(fact.page).toBe(1);
    }
  });
  it("rejects source-free or orphaned facts before they can become a knowledge base", () => {
    expect(() =>
      validateKnowledge({
        ...sampleKnowledge,
        facts: [{ ...sampleKnowledge.facts[0], doc_id: "unknown" }],
      }),
    ).toThrow();
    expect(() =>
      validateKnowledge({
        ...sampleKnowledge,
        facts: [{ ...sampleKnowledge.facts[0], quote: "" }],
      }),
    ).toThrow();
    expect(() =>
      validateKnowledge({
        ...sampleKnowledge,
        registry: [...sampleKnowledge.registry, sampleKnowledge.registry[0]],
      }),
    ).toThrow();
  });
  it("uses the newest medication mention and retains all four current drugs", () => {
    expect(
      currentMedication(sampleKnowledge.facts).map((fact) => fact.value),
    ).toEqual(gold.expected.current_medication);
    expect(
      currentMedication(sampleKnowledge.facts).find(
        (fact) => fact.drug === "Bisoprolol",
      )?.doc_id,
    ).toBe("D07");
  });
  it("reproduces the gold outcomes by evaluating the human-written recipe", () => {
    const checks = checkRecipe(initialRecords);
    for (const [id, expected] of Object.entries(gold.expected.recipe_check)) {
      const actual = checks.find((check) => check.id === id)!;
      expect(actual.status, id).toBe(expected.status);
      if ("doc_id" in expected)
        expect(actual.record?.id, id).toBe(expected.doc_id);
    }
    expect(checks.find((check) => check.id === "ecg")).toMatchObject({
      ageMonths: 22,
      maxAgeMonths: 12,
    });
  });
  it("defaults to exactly the six intended documents, including the 2009 allergy passport", () => {
    const choice = appointmentSelection(initialRecords);
    expect([...choice.selected].sort()).toEqual(
      [...gold.expected.share_by_default].sort(),
    );
    expect([...choice.optional].sort()).toEqual(
      [...gold.expected.optional_history].sort(),
    );
    expect(choice.sensitive).toEqual(gold.expected.excluded_sensitive);
    expect(choice.unrelated).toEqual(gold.expected.not_relevant);
    expect(choice.selected).toContain("D08");
  });
  it("never promotes an old dose to current when the latest medication source is deselected", () => {
    const facts = factsForBrief(initialRecords, ["D06", "D04"]);
    expect(facts.some((fact) => fact.type === "medication")).toBe(false);
    expect(facts.every((fact) => ["D06", "D04"].includes(fact.doc_id))).toBe(
      true,
    );
    expect(
      factsForBrief(initialRecords, ["D07"]).find(
        (fact) => fact.drug === "Bisoprolol",
      )?.value,
    ).toBe("Bisoprolol 5 mg 1-0-0");
  });
  it("treats a cutoff date as current and the previous day as outdated", () => {
    const current = {
      ...initialRecords.find((r) => r.id === "D03")!,
      date: "2025-12-11",
    };
    expect(
      checkRecipe(upsertRecord(initialRecords, current)).find(
        (check) => check.id === "ecg",
      )?.status,
    ).toBe("ok");
    expect(
      checkRecipe(
        upsertRecord(initialRecords, { ...current, date: "2025-12-10" }),
      ).find((check) => check.id === "ecg")?.status,
    ).toBe("outdated");
    expect(monthsBetween("2025-02-08", "2026-12-11")).toBe(22);
  });
  it("does not count a lab report as cholesterol evidence unless the named test is present", () => {
    const withoutLdl = initialRecords.map((record) => ({
      ...record,
      facts: record.facts.filter((fact) => fact.test !== "LDL cholesterol"),
    }));
    expect(
      checkRecipe(withoutLdl).find((check) => check.id === "lipid_panel")
        ?.status,
    ).toBe("missing");
    expect(
      checkRecipe(withoutLdl).find((check) => check.id === "renal_function")
        ?.status,
    ).toBe("ok");
  });
  it("completes the missing ultrasound without duplicating the placeholder", () => {
    const updated = upsertRecord(initialRecords, {
      ...missingEcho,
      status: "available",
      date: "2026-12-11",
      content: "Fictional imported report.",
    });
    expect(updated).toHaveLength(initialRecords.length);
    expect(
      updated.filter((record) => record.id === missingEcho.id),
    ).toHaveLength(1);
    expect(
      checkRecipe(updated).find((check) => check.id === "echocardiogram")
        ?.status,
    ).toBe("ok");
    expect(appointmentSelection(updated).selected).toContain(missingEcho.id);
  });
  it("requires explicit selection for an imported private report", () => {
    const privateReport = {
      ...missingEcho,
      status: "available" as const,
      date: "2026-12-11",
      sensitivity: "private" as const,
    };
    const updated = upsertRecord(initialRecords, privateReport);
    expect(appointmentSelection(updated).selected).not.toContain(
      privateReport.id,
    );
    expect(appointmentSelection(updated).sensitive).toContain(privateReport.id);
    expect(selectedAvailable(updated, [privateReport.id])).toHaveLength(1);
  });
  it("saves corrected consultation drafts once and preserves the original knowledge base", () => {
    const saved = upsertRecord(upsertRecord(initialRecords, consultation), {
      ...consultation,
      content: "Corrected by Lukas.",
    });
    expect(
      saved.filter((record) => record.id === consultation.id),
    ).toHaveLength(1);
    expect(sortedRecords(saved, "heart-health")[0].content).toBe(
      "Corrected by Lukas.",
    );
    expect(initialRecords.some((record) => record.id === consultation.id)).toBe(
      false,
    );
  });
  it("never exports unavailable or unknown record IDs", () => {
    expect(
      selectedAvailable(initialRecords, ["D04", "missing-echo", "unknown"]).map(
        (record) => record.id,
      ),
    ).toEqual(["D04"]);
  });
});
