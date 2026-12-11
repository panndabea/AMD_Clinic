import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCheck,
  FileText,
  Pause,
  Pencil,
  Play,
  Square,
} from "lucide-react";
import { dateLabel, topicName, type HealthRecord } from "../lib/records";
import { Back, Button, FolderArt, PageHeading, type Navigate } from "./ui";

export function Consent({
  navigate,
  start,
}: {
  navigate: Navigate;
  start: () => void;
}) {
  const [consent, setConsent] = useState(false);
  return (
    <div className="narrow-page">
      <Back onClick={() => navigate("home")}>Back to home</Back>
      <PageHeading
        title="Keep a written record."
        description="Read your doctor's words again, whenever you need to."
      />
      <div className="consent-explanation">
        <p>Doctor Zhivago turns your consultation into text. In the full app:</p>
        <ul>
          <li>Audio is processed on your device.</li>
          <li>No audio or video recording is kept.</li>
          <li>You review the text before saving it.</li>
        </ul>
        <p className="small-note">
          This demo uses a sample conversation. Your microphone is not used.
        </p>
      </div>
      <label className="consent-checkbox">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>Everyone involved has agreed to the transcription.</span>
      </label>
      <Button disabled={!consent} onClick={start}>
        Start transcription
        <ArrowRight size={20} />
      </Button>
    </div>
  );
}

export function Transcribing({
  elapsed,
  paused,
  pause,
  finish,
}: {
  elapsed: number;
  paused: boolean;
  pause: () => void;
  finish: () => void;
}) {
  const time = `${Math.floor(elapsed / 60)
    .toString()
    .padStart(2, "0")}:${(elapsed % 60).toString().padStart(2, "0")}`;
  return (
    <div className="transcribing-page">
      <h1>
        {paused
          ? "Transcription paused."
          : "Your conversation is being transcribed."}
      </h1>
      <p>
        {paused
          ? "Continue whenever you’re ready."
          : "You can focus on your doctor."}
      </p>
      <div className={`waveform ${paused ? "paused" : ""}`} aria-hidden="true">
        {Array.from({ length: 41 }, (_, i) => (
          <span
            key={i}
            style={{
              height: `${15 + Math.abs(Math.sin(i * 1.7)) * (60 - Math.abs(20 - i) * 2)}px`,
              animationDelay: `${i * 0.06}s`,
              animationDuration: `${0.65 + (i % 7) * 0.13}s`,
            }}
          />
        ))}
      </div>
      <div
        className="elapsed"
        aria-label={`${Math.floor(elapsed / 60)} minutes ${elapsed % 60} seconds elapsed`}
      >
        {time}
      </div>
      <div className="transcription-actions">
        <Button
          variant="secondary"
          icon={paused ? Play : Pause}
          onClick={pause}
        >
          {paused ? "Resume" : "Pause"}
        </Button>
        <Button icon={Square} onClick={finish}>
          Finish transcription
        </Button>
      </div>
      <p className="small-note">
        Simulated transcription · No audio is captured
      </p>
    </div>
  );
}

export function Organizing({ complete }: { complete: () => void }) {
  const [stage, setStage] = useState(0);
  const stages = [
    "Preparing your transcript",
    "Identifying important information",
    "Connecting related documents",
    "Organizing your health records",
  ];
  useEffect(() => {
    const timer = window.setInterval(
      () => setStage((value) => Math.min(value + 1, 4)),
      850,
    );
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (stage === 4) complete();
  }, [stage, complete]);
  return (
    <div className="organizing-page">
      <div className="organizing-art" aria-hidden="true">
        <div className="conversation-slip slip-one">
          <span />
          <span />
          <span />
        </div>
        <div className="conversation-slip slip-two">
          <span />
          <span />
        </div>
        <FolderArt large />
        <span className="organize-check">
          <CheckCheck size={26} />
        </span>
      </div>
      <h1>Bringing it all together.</h1>
      <div className="processing-stages" aria-live="polite">
        {stages.map((label, index) => (
          <div
            key={label}
            className={
              index < stage ? "done" : index === stage ? "processing" : ""
            }
          >
            <span>{index < stage ? <Check size={17} /> : index + 1}</span>
            {label}
          </div>
        ))}
      </div>
      <button className="text-link" onClick={complete}>
        Go to my consultation
        <ArrowRight size={18} />
      </button>
    </div>
  );
}

export function Review({
  draft,
  setDraft,
  save,
  openTranscript,
  navigate,
  saved,
  records,
}: {
  draft: HealthRecord;
  setDraft: (draft: HealthRecord) => void;
  save: () => void;
  openTranscript: () => void;
  navigate: Navigate;
  saved: boolean;
  records: HealthRecord[];
}) {
  const [editing, setEditing] = useState(false);
  const echoFound = records.some(
    (r) => r.docType === "echo_report" && r.status === "available",
  );
  return (
    <div className="review-page">
      <Back onClick={() => navigate("home")}>Back to home</Back>
      <PageHeading
        title="Your consultation is ready."
        description={`${dateLabel(draft.date)} · ${draft.doctor}`}
      />
      <div className="draft-notice">
        <p>Sample draft. Please check the summary.</p>
        <button className="text-link" onClick={() => setEditing(!editing)}>
          <Pencil size={17} />
          {editing ? "Finish editing" : "Edit summary"}
        </button>
      </div>
      <section className="review-section">
        <h2>What you discussed</h2>
        {editing ? (
          <label className="field-label">
            Consultation summary
            <textarea
              aria-label="Consultation summary"
              value={draft.content}
              rows={5}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            />
          </label>
        ) : (
          <p>{draft.content}</p>
        )}
      </section>
      <section className="review-section">
        <h2>What your doctor recommended</h2>
        {editing ? (
          <label className="field-label">
            Doctor's recommendations
            <textarea
              aria-label="Doctor's recommendations"
              value={draft.recommendation}
              rows={5}
              onChange={(e) =>
                setDraft({ ...draft, recommendation: e.target.value })
              }
            />
          </label>
        ) : (
          <p>{draft.recommendation}</p>
        )}
      </section>
      <section className="review-section">
        <h2>Documents mentioned</h2>
        <div className="mentioned-doc">
          <span>Heart ultrasound report</span>
          <span
            className={
              echoFound ? "document-status" : "document-status missing"
            }
          >
            {echoFound ? "In your records" : "Copy needed"}
          </span>
        </div>
        <div className="mentioned-doc">
          <span>Cardiology referral</span>
          <span className="document-status">In your records</span>
        </div>
        <div className="mentioned-doc">
          <span>Laboratory results</span>
          <span className="document-status">In your records</span>
        </div>
        <button className="text-link" onClick={openTranscript}>
          <FileText size={18} />
          Read full transcript
        </button>
      </section>
      <div className="review-save">
        <p>
          Save under <strong>{topicName(draft.topic)}</strong>
        </p>
        <Button disabled={!draft.content.trim()} onClick={save}>
          {saved ? "Save changes to my records" : "Save to my health records"}
          <ArrowRight size={19} />
        </Button>
      </div>
    </div>
  );
}
