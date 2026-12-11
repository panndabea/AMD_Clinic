import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  ArrowRight,
  Check,
  CircleAlert,
  Download,
  FileCheck2,
  FileText,
  FolderOpen,
  LockKeyhole,
  Upload,
  X,
} from "lucide-react";
import {
  dateLabel,
  topicName,
  topics,
  type HealthRecord,
  type TopicId,
} from "../lib/records";
import { patient, referenceDate, type DocumentType } from "../lib/knowledge";
import { getAttachment, saveAttachment } from "../lib/attachments";
import { Back, Button, Modal, PageHeading, type Navigate } from "./ui";

export function UploadDocument({
  navigate,
  target,
  defaultTopic,
  addRecord,
}: {
  navigate: Navigate;
  target?: HealthRecord;
  defaultTopic: TopicId;
  addRecord: (record: HealthRecord) => void;
}) {
  const [file, setFile] = useState<File>();
  const [sample, setSample] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState(target?.title || "");
  const [date, setDate] = useState(referenceDate);
  const [topic, setTopic] = useState<TopicId>(target?.topic || defaultTopic);
  const [docType, setDocType] = useState<DocumentType>(
    target?.docType || "other",
  );
  const [keepPrivate, setKeepPrivate] = useState(!target);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fillsMissing = docType === "echo_report" && topic === "heart-health";
  const hasDocument = Boolean(file || sample);
  function chooseFile(next?: File) {
    setError("");
    if (!next) return;
    if (!/\.(pdf|png|jpe?g|webp|txt)$/i.test(next.name)) {
      setError("Please choose a PDF, PNG, JPG, WebP or text document.");
      return;
    }
    if (next.size > 20 * 1024 * 1024) {
      setError("Please choose a document smaller than 20 MB.");
      return;
    }
    setFile(next);
    setSample(false);
    setTitle(
      target?.title || next.name.replace(/\.[^.]+$/, "").replace(/[_-]/g, " "),
    );
  }
  function useSample() {
    setFile(undefined);
    setSample(true);
    setTitle("Heart ultrasound report");
    setDate(referenceDate);
    setTopic("heart-health");
    setDocType("echo_report");
    setKeepPrivate(false);
    setError("");
  }
  async function save() {
    if (!hasDocument || !title.trim() || !date) return;
    setBusy(true);
    setError("");
    try {
      const id = fillsMissing
        ? target?.id || "missing-echo"
        : `document-${crypto.randomUUID()}`;
      if (file) await saveAttachment(id, file);
      addRecord({
        id,
        title: title.trim(),
        date,
        topic,
        type: "report",
        status: "available",
        doctor: sample
          ? "Fictional sample report"
          : `Added by ${patient.firstName}`,
        description: sample
          ? "A fictional sample report, now in your records."
          : "Document added from this device.",
        content: sample
          ? "Fictional heart ultrasound report added to demonstrate completing the archive. This is not part of the original ten-document knowledge base and contains no clinical findings. No examination or analysis was performed by this app."
          : `Original document: ${file!.name}. Added by ${patient.firstName}. This prototype does not analyze or interpret the file.`,
        docType,
        specialty: topic === "heart-health" ? "cardiology" : "other",
        sensitivity: keepPrivate ? "private" : "normal",
        facts: [],
        attachment: Boolean(file),
      });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "The document could not be saved. Please try again.",
      );
      setBusy(false);
    }
  }
  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files[0]);
  }
  return (
    <div className="upload-page">
      <Back
        onClick={() => navigate(target ? `topic/${target.topic}` : "records")}
      >
        Back to my records
      </Back>
      <PageHeading
        title="Add a document"
        description="Choose a file. Then check its details before saving."
      />
      {target && (
        <div className="inline-notice">
          <CircleAlert size={20} />
          <span>
            Adding this report will fill the missing piece in your{" "}
            <strong>{topicName(target.topic)}</strong> records.
          </span>
        </div>
      )}
      <div className="upload-layout">
        <div>
          <div
            className={`drop-zone ${dragging ? "dragging" : ""} ${hasDocument ? "has-file" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={drop}
          >
            <input
              ref={inputRef}
              className="visually-hidden"
              type="file"
              tabIndex={-1}
              aria-label="Choose a medical document"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
              onChange={(e) => chooseFile(e.target.files?.[0])}
            />
            {hasDocument ? (
              <>
                <span className="large-icon">
                  <FileCheck2 size={32} />
                </span>
                <h2>
                  {sample ? "Sample heart ultrasound report.pdf" : file!.name}
                </h2>
                <p>
                  {sample
                    ? "Fictional demonstration document"
                    : `${(file!.size / 1024 / 1024).toFixed(2)} MB · Kept on this device`}
                </p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setFile(undefined);
                    setSample(false);
                    if (inputRef.current) inputRef.current.value = "";
                  }}
                  icon={X}
                >
                  Choose a different document
                </Button>
              </>
            ) : (
              <>
                <span className="large-icon">
                  <Upload size={30} />
                </span>
                <h2>Drop your document here</h2>
                <p>or choose one from your device.</p>
                <Button
                  icon={FolderOpen}
                  onClick={() => inputRef.current?.click()}
                >
                  Choose a file
                </Button>
                <span className="small-note">
                  PDF, images or text · Up to 20 MB
                </span>
              </>
            )}
          </div>
          {!hasDocument && (
            <div className="sample-prompt">
              <span>
                <FileText size={20} />
                Just exploring?
              </span>
              <button className="text-link" onClick={useSample}>
                Try a sample heart ultrasound report
                <ArrowRight size={17} />
              </button>
            </div>
          )}
        </div>
        {hasDocument && (
          <div className="document-form">
            <div className="form-header">
              <FileText size={22} />
              <h2>
                {hasDocument ? "Check the details" : "Your document details"}
              </h2>
            </div>
            <p>
              {hasDocument
                ? "Check these details and change anything you need to."
                : "Choose a document to get started. You can check its details before saving."}
            </p>
            <label className="field-label">
              Document title
              <input
                aria-label="Document title"
                disabled={!hasDocument}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="For example, heart ultrasound report"
                maxLength={150}
              />
            </label>
            <label className="field-label">
              Document kind
              <select
                aria-label="Document kind"
                value={docType}
                onChange={(event) =>
                  setDocType(event.target.value as DocumentType)
                }
              >
                <option value="other">Other document</option>
                <option value="echo_report">Heart ultrasound report</option>
                <option value="ecg_report">ECG report</option>
                <option value="lab_results">Laboratory results</option>
                <option value="medication_plan">Medication plan</option>
                <option value="referral">Referral</option>
                <option value="allergy_pass">Allergy passport</option>
                <option value="discharge_letter">Hospital letter</option>
              </select>
            </label>
            <div className="form-two">
              <label className="field-label">
                Document date
                <input
                  aria-label="Document date"
                  disabled={!hasDocument}
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <label className="field-label">
                Health topic
                <select
                  aria-label="Health topic"
                  disabled={!hasDocument}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as TopicId)}
                >
                  {topics.map((t) => (
                    <option value={t.id} key={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="private-checkbox">
              <input
                type="checkbox"
                checked={keepPrivate}
                onChange={(event) => setKeepPrivate(event.target.checked)}
              />
              <span>
                Leave this document out of suggested appointment folders.
              </span>
            </label>
            {hasDocument && fillsMissing && (
              <div className="match-notice">
                <Check size={18} />
                <span>Connected to the missing heart ultrasound report.</span>
              </div>
            )}
            <p className="small-note">
              Check the details yourself. Your file has not been analyzed.
            </p>
            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}
            <Button
              icon={Check}
              disabled={!hasDocument || !title.trim() || !date || busy}
              onClick={save}
            >
              {busy ? "Saving on this device…" : "Add to my records"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function DocumentViewer({
  record,
  onClose,
  update,
}: {
  record: HealthRecord;
  onClose: () => void;
  update: (record: HealthRecord) => void;
}) {
  const [topic, setTopic] = useState(record.topic);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [url, setUrl] = useState(record.sourceUrl || "");
  const [attachmentName, setAttachmentName] = useState(record.sourceFile || "");
  const [error, setError] = useState("");
  const [image, setImage] = useState(false);
  useEffect(() => {
    let active = true;
    let href = "";
    if (record.attachment)
      getAttachment(record.id)
        .then((file) => {
          if (!file)
            throw new Error(
              "The original file is not available in local storage. Please add it again.",
            );
          if (!active) return;
          href = URL.createObjectURL(file);
          setUrl(href);
          setAttachmentName(file.name);
          setImage(
            file.type.startsWith("image/") ||
              /\.(png|jpe?g|webp)$/i.test(file.name),
          );
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
      if (href) URL.revokeObjectURL(href);
    };
  }, [record.id, record.attachment]);
  return (
    <Modal title={record.title} onClose={onClose} wide>
      <div className="document-meta">
        <span>{dateLabel(record.date)}</span>
        <i /> <span>{record.doctor}</span>
      </div>
      <div className="document-paper">
        <div className="document-letterhead">
          <span className="paper-cross">+</span>
          <span>
            {record.type === "consultation"
              ? "CONSULTATION SUMMARY"
              : "PERSONAL HEALTH RECORD"}
            <small>Lukas Brenner · Fictional demo profile</small>
          </span>
        </div>
        {record.type === "consultation" && (
          <span className="status-pill">AI-generated draft · Sample data</span>
        )}
        {record.sensitivity !== "normal" && (
          <p className="private-label">
            Private · Left out of appointment folders by default
          </p>
        )}
        {record.facts.length > 0 ? (
          <div className="source-facts">
            <h3>From this document</h3>
            {record.facts.map((fact, index) => (
              <details key={index}>
                <summary>{fact.value}</summary>
                <blockquote>{fact.quote}</blockquote>
                <p className="small-note">
                  Source: {record.title} · Page {fact.page} ·{" "}
                  {dateLabel(fact.date)}
                </p>
              </details>
            ))}
          </div>
        ) : (
          <p className={record.sourceFile ? "original-document-text" : ""}>
            {record.content}
          </p>
        )}

        {record.recommendation && (
          <>
            <h3>What your doctor recommended</h3>
            <p>{record.recommendation}</p>
          </>
        )}
        {url && (
          <div className="original-preview">
            {image ? (
              <img src={url} alt={`Your uploaded document: ${record.title}`} />
            ) : (
              <>
                <Button
                  variant="secondary"
                  onClick={() => setShowOriginal(!showOriginal)}
                >
                  {showOriginal
                    ? "Hide original document"
                    : "View original document"}
                </Button>
                {showOriginal && /\.(pdf|txt)$/i.test(attachmentName) && (
                  <iframe
                    className="pdf-preview"
                    title={`Original document: ${record.title}`}
                    src={url}
                  />
                )}
                <a className="text-link" href={url} download={attachmentName}>
                  <Download size={19} />
                  Save original document
                </a>
              </>
            )}
          </div>
        )}
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
      </div>
      {record.transcript && (
        <>
          <Button
            variant="secondary"
            icon={FileText}
            onClick={() => setShowTranscript(!showTranscript)}
          >
            {showTranscript ? "Hide full transcript" : "Read full transcript"}
          </Button>
          {showTranscript && (
            <div className="transcript-text">{record.transcript}</div>
          )}
        </>
      )}
      <div className="categorization">
        <label className="field-label">
          Filed under
          <select
            aria-label="Filed under"
            value={topic}
            onChange={(e) => setTopic(e.target.value as TopicId)}
          >
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant={topic !== record.topic ? "primary" : "secondary"}
          onClick={() => {
            if (topic !== record.topic) update({ ...record, topic });
            else onClose();
          }}
        >
          {topic !== record.topic ? "Save changed topic" : "Done"}
        </Button>
      </div>
      <div className="small-note">
        <LockKeyhole size={15} />
        You can move a record to another health topic at any time.
      </div>
    </Modal>
  );
}
