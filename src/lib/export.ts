import JSZip from "jszip";
import { jsPDF } from "jspdf";
import { dateLabel, selectedAvailable, type HealthRecord } from "./records";
import { patient, referenceDate, visit } from "./knowledge";
import { checkRecipe, factsForBrief } from "./recipe";
import { getAttachment } from "./attachments";

function textPdf(title: string, paragraphs: string[]) {
  const pdf = new jsPDF();
  let y = 24;
  pdf.setFontSize(18);
  pdf.setTextColor("#294c38");
  pdf.text(title, 18, y);
  y += 14;
  pdf.setFontSize(11);
  pdf.setTextColor("#243129");
  for (const paragraph of paragraphs)
    for (const line of pdf.splitTextToSize(paragraph, 174) as string[]) {
      if (y > 277) {
        pdf.addPage();
        y = 24;
      }
      pdf.text(line, 18, y);
      y += 6;
    }
  return pdf.output("arraybuffer");
}
function onePageBrief(
  records: HealthRecord[],
  selectedIds: string[],
  filenames: Map<string, string>,
) {
  const facts = factsForBrief(records, selectedIds);
  const chosen = selectedAvailable(records, selectedIds);
  const checks = checkRecipe(records).filter((check) => check.status !== "ok");
  const pdf = new jsPDF();
  let y = 18;
  pdf.setTextColor("#294c38");
  pdf.setFontSize(18);
  pdf.text("Cardiology appointment brief", 18, y);
  y += 9;
  pdf.setTextColor("#243129");
  pdf.setFontSize(10);
  pdf.text(`${patient.name} | Born 12 April 1968 | Fictional patient`, 18, y);
  y += 6;
  pdf.text(`${dateLabel(visit.date)}, ${visit.time} | ${visit.doctor}`, 18, y);
  y += 8;
  function heading(label: string) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text(label, 18, y);
    y += 5;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
  }
  function line(text: string) {
    for (const row of pdf.splitTextToSize(text, 174) as string[]) {
      pdf.text(row, 18, y);
      y += 4.5;
    }
  }
  const groups = [
    ["visit_reason", "Reason for visit"],
    ["diagnosis", "Diagnoses as documented"],
    ["medication", "Latest documented medications"],
    ["allergy", "Allergies"],
    ["lab_value", "Latest reported laboratory results"],
  ];
  for (const [type, label] of groups) {
    const group = facts.filter((fact) => fact.type === type);
    if (type === "medication" && !group.length) {
      heading(label);
      line("No current medication source was selected.");
      y += 2;
    }
    if (!group.length) continue;
    heading(label);
    for (const fact of group) {
      const startY = y;
      line(`${fact.value} [${fact.doc_id}, p.${fact.page}]`);
      const file = filenames.get(fact.doc_id);
      if (file)
        pdf.link(18, startY - 3, 174, y - startY, {
          url: `${file}#page=${fact.page}`,
        });
    }
    y += 2;
  }
  if (checks.length) {
    heading("Visit checklist");
    for (const check of checks)
      line(
        `${check.label}: ${check.record && !selectedIds.includes(check.record.id) ? "not included in this folder" : check.status === "missing" ? "not found in the archive" : `${check.ageMonths} months old; checklist maximum ${check.maxAgeMonths} months`}.`,
      );
    y += 2;
  }
  heading("Included source documents");
  for (const record of chosen)
    line(`${record.id} | ${record.title} | ${dateLabel(record.date)}`);
  y += 3;
  pdf.setFontSize(8);
  line(
    `Prepared ${dateLabel(referenceDate)} from synthetic source data. No model is connected.`,
  );
  line(
    "Values and flags are reproduced as reported. No medical interpretation or advice. Source quotes are in source-notes.json.",
  );
  if (y > 283)
    throw new Error(
      "The one-page brief is too long. Select fewer records for this appointment.",
    );
  return pdf.output("arraybuffer");
}
export async function buildAppointmentArchive(
  allRecords: HealthRecord[],
  selectedIds: string[],
) {
  const chosen = selectedAvailable(allRecords, selectedIds);
  if (!chosen.length)
    throw new Error("Select at least one available document for your folder.");
  const zip = new JSZip();
  const filenames = new Map<string, string>();
  for (const [index, record] of chosen.entries()) {
    let extension = "pdf",
      bytes: ArrayBuffer;
    if (record.attachment) {
      const original = await getAttachment(record.id);
      if (!original)
        throw new Error(
          `The original file for “${record.title}” is unavailable. Please add it again.`,
        );
      extension =
        original.name
          .split(".")
          .pop()
          ?.replace(/[^a-zA-Z0-9]/g, "") || "bin";
      bytes = await original.arrayBuffer();
    } else if (record.sourceUrl) {
      const response = await fetch(record.sourceUrl);
      if (!response.ok)
        throw new Error(
          `The original PDF for “${record.title}” could not be read.`,
        );
      bytes = await response.arrayBuffer();
    } else
      bytes = textPdf(record.title, [
        `${patient.name} | ${dateLabel(record.date)} | Fictional demonstration`,
        record.content,
        ...(record.recommendation
          ? ["Doctor's statements", record.recommendation]
          : []),
        ...(record.transcript
          ? ["Simulated transcript", record.transcript]
          : []),
      ]);
    const name = `${String(index + 1).padStart(2, "0")}-${record.id.replace(/[^a-zA-Z0-9-]/g, "")}-${record.title.replace(/[^a-zA-Z0-9 -]/g, "").replace(/ /g, "-")}.${extension}`;
    filenames.set(record.id, name);
    zip.file(name, bytes);
  }
  zip.file(
    "00-Appointment-brief.pdf",
    onePageBrief(allRecords, selectedIds, filenames),
  );
  zip.file(
    "source-notes.json",
    JSON.stringify(
      {
        patient_id: patient.id,
        reference_date: referenceDate,
        mode: "prepared-sample",
        documents: chosen.map((record) => ({
          id: record.id,
          title: record.title,
          date: record.date,
          file: filenames.get(record.id),
        })),
        facts: factsForBrief(allRecords, selectedIds),
      },
      null,
      2,
    ),
  );
  return zip.generateAsync({ type: "blob" });
}
export async function exportAppointment(
  records: HealthRecord[],
  selectedIds: string[],
) {
  const blob = await buildAppointmentArchive(records, selectedIds);
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "Doctor-Zhivago-Cardiology-Folder.zip";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
