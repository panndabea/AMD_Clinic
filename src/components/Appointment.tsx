import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  Download,
  FileText,
} from "lucide-react";
import {
  dateLabel,
  selectedAvailable,
  type HealthRecord,
} from "../lib/records";
import {
  patient,
  referenceDate,
  visit,
  type SourceFact,
} from "../lib/knowledge";
import {
  appointmentSelection,
  checkRecipe,
  factsForBrief,
} from "../lib/recipe";
import { Back, Button, PageHeading, type Navigate } from "./ui";

type CommonProps = {
  records: HealthRecord[];
  selected: string[];
  navigate: Navigate;
  openRecord: (record: HealthRecord) => void;
};
function SelectionRow({
  record,
  selected,
  toggle,
  openRecord,
  note,
}: {
  record: HealthRecord;
  selected: boolean;
  toggle: () => void;
  openRecord: (record: HealthRecord) => void;
  note?: string;
}) {
  return (
    <div className={`selection-row ${selected ? "selected" : ""}`}>
      <input
        type="checkbox"
        aria-label={`Include ${record.title}, ${dateLabel(record.date)}`}
        checked={selected}
        onChange={toggle}
      />
      <button onClick={() => openRecord(record)} className="selection-record">
        <strong>{record.title}</strong>
        <span>
          {dateLabel(record.date)}
          {note ? ` · ${note}` : ""}
        </span>
      </button>
    </div>
  );
}
export function Prepare({
  records,
  selected,
  setSelected,
  navigate,
  openRecord,
  addMissing,
}: CommonProps & {
  setSelected: (ids: string[]) => void;
  addMissing: () => void;
}) {
  const suggested = appointmentSelection(records);
  const checks = checkRecipe(records);
  const issues = checks.filter((check) => check.status !== "ok");
  const chosen = selectedAvailable(records, selected);
  const byId = new Map(records.map((record) => [record.id, record]));
  const toggle = (id: string) =>
    setSelected(
      selected.includes(id)
        ? selected.filter((value) => value !== id)
        : [...selected, id],
    );
  const otherIds = [
    ...suggested.optional,
    ...suggested.sensitive,
    ...suggested.unrelated,
  ];
  return (
    <div className="appointment-page">
      <Back onClick={() => navigate("home")}>Back to home</Back>
      <PageHeading
        title="Prepare for your appointment"
        description={`Cardiology · ${dateLabel(visit.date)} · ${visit.time} · ${visit.doctor}`}
      />
      {issues.length > 0 && (
        <section className="visit-checks" aria-labelledby="visit-check-title">
          <h2 id="visit-check-title">Before your visit</h2>
          {issues.map((check) => (
            <div key={check.id} className="visit-issue">
              <CircleAlert size={20} />
              <div>
                <strong>
                  {check.label}
                  {check.status === "missing"
                    ? " is missing"
                    : " needs updating"}
                </strong>
                <p>
                  {check.status === "outdated"
                    ? `${check.ageMonths} months old. The visit checklist accepts ${check.maxAgeMonths} months.`
                    : "No report was found in your records."}
                </p>
              </div>
              <button
                className="text-link"
                onClick={() =>
                  check.record ? openRecord(check.record) : addMissing()
                }
              >
                {check.record ? "View report" : "Add report"}
                <ArrowRight size={17} />
              </button>
            </div>
          ))}
        </section>
      )}
      <section className="document-selection">
        <div className="selection-heading">
          <h2>Records for your doctor</h2>
          <button
            className="text-link"
            onClick={() =>
              setSelected(
                suggested.selected.every((id) => selected.includes(id))
                  ? selected.filter((id) => !suggested.selected.includes(id))
                  : [...new Set([...selected, ...suggested.selected])],
              )
            }
          >
            {suggested.selected.every((id) => selected.includes(id))
              ? "Deselect suggested"
              : "Select suggested"}
          </button>
        </div>
        <p>Suggested for this visit. You can change every selection.</p>
        <div className="selection-list">
          {suggested.selected.map((id) => {
            const record = byId.get(id)!;
            const outdated = checks.some(
              (check) => check.record?.id === id && check.status === "outdated",
            );
            return (
              <SelectionRow
                key={id}
                record={record}
                selected={selected.includes(id)}
                toggle={() => toggle(id)}
                openRecord={openRecord}
                note={outdated ? "Update needed" : undefined}
              />
            );
          })}
        </div>
      </section>
      {otherIds.length > 0 && (
        <details className="other-documents">
          <summary>Other records · {otherIds.length}</summary>
          <p>
            These are left out by default. Select one only if you want to share
            it.
          </p>
          {otherIds.map((id) => {
            const record = byId.get(id)!;
            const note = suggested.sensitive.includes(id)
              ? "Sensitive · Private unless you select it"
              : suggested.optional.includes(id)
                ? "Previous record · Optional history"
                : "Not relevant to this visit";
            return (
              <SelectionRow
                key={id}
                record={record}
                selected={selected.includes(id)}
                toggle={() => toggle(id)}
                openRecord={openRecord}
                note={note}
              />
            );
          })}
        </details>
      )}
      <div className="package-summary">
        <p>{chosen.length} records selected</p>
        <Button disabled={!chosen.length} onClick={() => navigate("ready")}>
          Create my appointment folder
          <ArrowRight size={18} />
        </Button>
      </div>
    </div>
  );
}

function BriefFacts({
  records,
  facts,
  openRecord,
}: {
  records: HealthRecord[];
  facts: SourceFact[];
  openRecord: (record: HealthRecord) => void;
}) {
  const groups = [
    { type: "visit_reason", label: "Reason for the visit" },
    { type: "diagnosis", label: "Diagnoses as documented" },
    { type: "medication", label: "Latest documented medications" },
    { type: "allergy", label: "Allergies" },
    { type: "lab_value", label: "Latest reported laboratory results" },
  ];
  return (
    <div className="brief-facts">
      {groups.map((group) => {
        const items = facts.filter((fact) => fact.type === group.type);
        return (
          items.length > 0 && (
            <section key={group.type}>
              <h3>{group.label}</h3>
              {items.map((fact, index) => {
                const record = records.find((r) => r.id === fact.doc_id)!;
                return (
                  <div className="brief-fact" key={`${fact.doc_id}-${index}`}>
                    <p>{fact.value}</p>
                    <button
                      className="text-link"
                      aria-label={`View source for ${fact.value}`}
                      onClick={() => openRecord(record)}
                    >
                      {record.title} · {dateLabel(record.date, true)}
                      <ArrowRight size={15} />
                    </button>
                  </div>
                );
              })}
            </section>
          )
        );
      })}
      <p className="small-note">
        Values and flags are shown as written in the source documents, without
        interpretation.
      </p>
    </div>
  );
}
export function Ready({
  records,
  selected,
  navigate,
  openRecord,
}: CommonProps) {
  const chosen = selectedAvailable(records, selected);
  const omitted = records.filter(
    (record) => record.status === "available" && !selected.includes(record.id),
  );
  const issues = checkRecipe(records).filter((check) => check.status !== "ok");
  const facts = factsForBrief(records, selected);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false),
    [downloaded, setDownloaded] = useState(false),
    [error, setError] = useState("");
  async function download() {
    setSaving(true);
    setError("");
    try {
      const { exportAppointment } = await import("../lib/export");
      await exportAppointment(records, selected);
      setDownloaded(true);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Your folder could not be saved. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="ready-page">
      <Back onClick={() => navigate("prepare")}>Change my selection</Back>
      <PageHeading
        title="Your appointment folder is ready."
        description={`${patient.name} · Cardiology · ${dateLabel(visit.date)}`}
      />
      <div className="ready-package">
        <h2>One-page brief + {chosen.length} selected records</h2>
        <button
          className="review-selection-toggle"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
        >
          Review selected documents
          <ChevronDown className={expanded ? "rotated" : ""} size={20} />
        </button>
        {expanded && (
          <div className="ready-documents">
            {chosen.map((record) => (
              <button key={record.id} onClick={() => openRecord(record)}>
                <FileText size={18} />
                <span>
                  {record.title}
                  <small>{dateLabel(record.date)}</small>
                </span>
                <ArrowRight size={17} />
              </button>
            ))}
          </div>
        )}
        {issues.length > 0 && (
          <div className="ready-missing">
            <CircleAlert size={19} />
            <p>
              {issues
                .map(
                  (check) =>
                    `${check.label}: ${check.status === "missing" ? "not found" : "update needed"}`,
                )
                .join(" · ")}
            </p>
          </div>
        )}
      </div>
      <details className="brief-preview">
        <summary>Review the one-page brief</summary>
        <BriefFacts records={records} facts={facts} openRecord={openRecord} />
      </details>
      {omitted.length > 0 && (
        <details className="omitted-records">
          <summary>Not shared · {omitted.length} records</summary>
          <p>
            This list is for you. It is not included in the exported folder.
          </p>
          {omitted.map((record) => (
            <div key={record.id}>
              <span>{record.title}</span>
              <small>
                {record.sensitivity !== "normal"
                  ? "Sensitive · Not shared"
                  : "Not selected"}
              </small>
            </div>
          ))}
        </details>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      <Button
        icon={downloaded ? Check : Download}
        disabled={saving || !chosen.length}
        onClick={download}
      >
        {saving
          ? "Preparing your download…"
          : downloaded
            ? "Save appointment folder again"
            : "Save appointment folder"}
      </Button>
      {downloaded && (
        <p className="download-success" role="status">
          <Check size={18} />
          Your appointment folder has been downloaded.
        </p>
      )}
      <p className="export-note">
        ZIP folder with a one-page brief, source notes and your selected
        original documents.
      </p>
      <p className="sharing-note">
        You decide what to share. Nothing is sent automatically.
      </p>
      <Button variant="ghost" onClick={() => navigate("home")}>
        Back to home
        <ArrowRight size={18} />
      </Button>
      <span className="visually-hidden">
        Prepared {dateLabel(referenceDate)}
      </span>
    </div>
  );
}
