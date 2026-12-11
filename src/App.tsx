import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleHelp,
  FolderHeart,
  Home as HomeIcon,
  Leaf,
  LockKeyhole,
  Mic,
  ShieldCheck,
  X,
} from "lucide-react";
import Home from "./components/Home";
import { Records, Topic } from "./components/Records";
import {
  Consent,
  Organizing,
  Review,
  Transcribing,
} from "./components/Transcription";
import { DocumentViewer, UploadDocument } from "./components/Documents";
import { Prepare, Ready } from "./components/Appointment";
import { Button, Logo, Modal, type Route } from "./components/ui";
import { appointmentSelection } from "./lib/recipe";

import { clearAttachments } from "./lib/attachments";
import {
  consultation,
  initialRecords,
  loadRecords,
  persistRecords,
  topicName,
  transcript,
  upsertRecord,
  type HealthRecord,
  type TopicId,
} from "./lib/records";

const routes: Route[] = [
  "home",
  "consent",
  "transcribing",
  "organizing",
  "review",
  "records",
  "upload",
  "prepare",
  "ready",
  "topic/heart-health",
  "topic/medications",
  "topic/allergies",
  "topic/other-care",
];
function parseRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, "") as Route;
  return routes.includes(hash) ? hash : "home";
}
function initialRoute(): Route {
  const route = parseRoute();
  return route === "transcribing" || route === "organizing"
    ? "consent"
    : route === "ready"
      ? "prepare"
      : route;
}
type OpenModal =
  | { type: "document"; record: HealthRecord }
  | { type: "transcript" | "about" | "profile" }
  | null;

export default function App() {
  const [route, setRoute] = useState<Route>(initialRoute);
  const [records, setRecords] = useState<HealthRecord[]>(loadRecords);
  const [modal, setModal] = useState<OpenModal>(null);
  const [toast, setToast] = useState("");
  const [draft, setDraft] = useState<HealthRecord>(
    () =>
      loadRecords().find((r) => r.id === consultation.id) || {
        ...consultation,
      },
  );
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [uploadTarget, setUploadTarget] = useState<HealthRecord>();
  const [topic, setTopic] = useState<TopicId>("heart-health");
  const [selected, setSelected] = useState<string[]>(
    () => appointmentSelection(loadRecords()).selected,
  );
  const pageRef = useRef<HTMLElement>(null);
  const recordingRef = useRef(recording);
  recordingRef.current = recording;

  const navigate = useCallback((next: Route) => {
    setRoute(next);
    setModal(null);
    window.location.hash = `/${next}`;
  }, []);
  useEffect(() => {
    window.history.replaceState(null, "", `#/${route}`);
    const handleHash = () => {
      let next = parseRoute();
      if (next === "transcribing" && !recordingRef.current) next = "consent";
      setRoute(next);
      setModal(null);
    };
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []); // Initial URL normalization; subsequent navigation uses the hash listener.
  useEffect(() => {
    if (route.startsWith("topic/")) setTopic(route.split("/")[1] as TopicId);
    if (route !== "upload") setUploadTarget(undefined);
    window.scrollTo({ top: 0 });
    const heading = pageRef.current?.querySelector("h1");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
  }, [route]);
  useEffect(() => {
    if (!recording || paused) return;
    const timer = window.setInterval(
      () => setElapsed((value) => value + 1),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [recording, paused]);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 6500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  function commit(next: HealthRecord[]) {
    try {
      persistRecords(next);
    } catch {
      throw new Error(
        "Your browser could not save your records locally. Please allow storage for this app and try again.",
      );
    }
    setRecords(next);
  }
  function addMissing() {
    setUploadTarget(
      records.find((r) => r.id === "missing-echo" && r.status === "missing"),
    );
    navigate("upload");
  }
  function prepare() {
    setSelected(appointmentSelection(records).selected);
    navigate("prepare");
  }
  function start() {
    setElapsed(0);
    setPaused(false);
    setRecording(true);
    navigate("transcribing");
  }
  function finish() {
    setRecording(false);
    setPaused(false);
    navigate("organizing");
  }
  const finishOrganizing = useCallback(() => navigate("review"), [navigate]);
  function saveConsultation() {
    try {
      commit(upsertRecord(records, draft));
      setToast(
        `Your consultation is safely in your ${topicName(draft.topic)} records.`,
      );
      navigate(`topic/${draft.topic}`);
    } catch (e) {
      setToast(
        e instanceof Error
          ? e.message
          : "Your consultation could not be saved.",
      );
    }
  }
  function addRecord(record: HealthRecord) {
    const filled = records.some(
      (r) => r.id === record.id && r.status === "missing",
    );
    commit(upsertRecord(records, record));
    setToast(
      filled
        ? "The missing piece is here. Your heart ultrasound report is now in your records."
        : "Your document has been added to your records.",
    );
    navigate(`topic/${record.topic}`);
  }
  function updateRecord(record: HealthRecord) {
    try {
      commit(upsertRecord(records, record));
      if (record.id === draft.id) setDraft(record);
      setModal(null);
      setToast(`Record moved to ${topicName(record.topic)}.`);
    } catch (e) {
      setToast(
        e instanceof Error ? e.message : "This record could not be updated.",
      );
    }
  }
  const openRecord = (record: HealthRecord) =>
    setModal({ type: "document", record });
  const recordsActive =
    ["records", "upload"].includes(route) || route.startsWith("topic/");
  const focused = route === "transcribing" || route === "organizing";

  return (
    <div className={`app ${focused ? "focused-view" : ""}`}>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          pageRef.current?.focus();
        }}
      >
        Skip to main content
      </a>
      <aside className="sidebar">
        <button
          className="brand-button"
          onClick={() => navigate("home")}
          aria-label="Doctor Zhivago home"
        >
          <Logo />
        </button>

        <nav className="main-nav" aria-label="Main navigation">
          <button
            className={route === "home" ? "active" : ""}
            aria-current={route === "home" ? "page" : undefined}
            onClick={() => navigate("home")}
          >
            <HomeIcon size={22} />
            Home
          </button>
          <button
            className={recordsActive ? "active" : ""}
            aria-current={recordsActive ? "page" : undefined}
            onClick={() => navigate("records")}
          >
            <FolderHeart size={22} />
            My health records
          </button>
          <button
            className={
              ["consent", "transcribing", "organizing", "review"].includes(
                route,
              )
                ? "active"
                : ""
            }
            aria-current={
              ["consent", "transcribing", "organizing", "review"].includes(
                route,
              )
                ? "page"
                : undefined
            }
            onClick={() => navigate("consent")}
          >
            <Mic size={22} />
            Transcribe consultation
          </button>
        </nav>
        {recording && route !== "transcribing" && (
          <button
            className="recording-shortcut"
            onClick={() => navigate("transcribing")}
          >
            <Mic size={19} />
            {paused ? "Transcription paused" : "Return to transcription"}
            <ArrowRight size={17} />
          </button>
        )}
        <div className="sidebar-bottom">
          <button
            className="help-button"
            onClick={() => setModal({ type: "about" })}
          >
            <CircleHelp size={20} />A little help
          </button>
          <button
            className="profile-button"
            onClick={() => setModal({ type: "profile" })}
          >
            <span className="avatar">LB</span>
            <span>
              <strong>Lukas Brenner</strong>
              <small>My personal space</small>
            </span>
            <ChevronDown size={17} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span className="demo-badge">Demo · fictional data</span>
        </header>
        <main
          id="main-content"
          ref={pageRef}
          tabIndex={-1}
          className="page-content"
        >
          {route === "home" && (
            <Home
              records={records}
              navigate={navigate}
              addMissing={addMissing}
              prepare={prepare}
            />
          )}
          {route === "consent" && <Consent navigate={navigate} start={start} />}
          {route === "transcribing" && (
            <Transcribing
              elapsed={elapsed}
              paused={paused}
              pause={() => setPaused(!paused)}
              finish={finish}
            />
          )}
          {route === "organizing" && <Organizing complete={finishOrganizing} />}
          {route === "review" && (
            <Review
              records={records}
              draft={draft}
              setDraft={setDraft}
              save={saveConsultation}
              openTranscript={() => setModal({ type: "transcript" })}
              navigate={navigate}
              saved={records.some((r) => r.id === draft.id)}
            />
          )}
          {route === "records" && (
            <Records records={records} navigate={navigate} />
          )}
          {route.startsWith("topic/") && (
            <Topic
              key={route}
              records={records}
              topic={route.split("/")[1] as TopicId}
              navigate={navigate}
              openRecord={openRecord}
              addMissing={addMissing}
              prepare={prepare}
            />
          )}
          {route === "upload" && (
            <UploadDocument
              navigate={navigate}
              target={uploadTarget}
              defaultTopic={topic}
              addRecord={addRecord}
            />
          )}
          {route === "prepare" && (
            <Prepare
              records={records}
              selected={selected}
              setSelected={setSelected}
              navigate={navigate}
              openRecord={openRecord}
              addMissing={addMissing}
            />
          )}
          {route === "ready" && (
            <Ready
              records={records}
              selected={selected}
              navigate={navigate}
              openRecord={openRecord}
            />
          )}
        </main>
        <footer className="app-footer">
          <span>
            <Leaf size={15} />
            Private by design.{" "}
            <span className="amd-caption">
              Built for <strong>AMD</strong>
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <path
                  d="M5 1h10v10h-3V4H5V1ZM1 5h3v7h7v3H1V5Z"
                  fill="currentColor"
                />
              </svg>
            </span>
          </span>
          <span>Prepared sample data · No AI connected</span>
        </footer>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={21} />
          <span>{toast}</span>
          <button aria-label="Dismiss message" onClick={() => setToast("")}>
            <X size={18} />
          </button>
        </div>
      )}
      {modal?.type === "document" && (
        <DocumentViewer
          key={modal.record.id}
          record={modal.record}
          onClose={() => setModal(null)}
          update={updateRecord}
        />
      )}
      {modal?.type === "transcript" && (
        <Modal
          title="Your full consultation transcript"
          onClose={() => setModal(null)}
          wide
        >
          <p className="document-meta">
            11 December 2026 · Dr. Petra Wolff · Simulated conversation
          </p>
          <div className="transcript-text">
            {draft.transcript || transcript}
          </div>
          <Button onClick={() => setModal(null)}>Back to my summary</Button>
        </Modal>
      )}
      {modal?.type === "about" && (
        <Modal
          title="A little help with Doctor Zhivago"
          onClose={() => setModal(null)}
        >
          <div className="help-content">
            <p>
              Doctor Zhivago brings your consultations and medical documents together
              in a personal health archive.
            </p>
            <ol>
              <li>
                <strong>Keep the conversation.</strong> Try a sample
                transcription, review its summary, and save it.
              </li>
              <li>
                <strong>Find the missing piece.</strong> Open Heart health and
                add the sample heart ultrasound report.
              </li>
              <li>
                <strong>Take your history with you.</strong> Select records and
                download an appointment folder.
              </li>
            </ol>
            <div className="inline-notice">
              <ShieldCheck size={22} />
              <p>
                This is a prototype with fictional records. Transcription,
                document analysis and AMD processing are simulated. No
                microphone, camera, AI service or cloud sync is used. Your
                changes and imported files are kept in this app's local browser
                storage on this device.
              </p>
            </div>
            <p className="small-note">
              Browser and desktop copies have separate local storage. Clearing
              application or browser data removes saved demo records.
            </p>
            <Button onClick={() => setModal(null)}>Got it, thank you</Button>
          </div>
        </Modal>
      )}
      {modal?.type === "profile" && (
        <Modal title="Lukas's personal space" onClose={() => setModal(null)}>
          <div className="profile-dialog">
            <span className="avatar large-avatar">LB</span>
            <h3>Lukas Brenner</h3>
            <p>A fictional patient profile for the Doctor Zhivago demonstration.</p>
            <div className="inline-notice">
              <LockKeyhole size={21} />
              <p>
                Your saved changes stay in this app on this device. No account
                or sign-in is needed.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await clearAttachments();
                  commit(initialRecords.map((r) => ({ ...r })));
                  setDraft({ ...consultation });
                  setRecording(false);
                  setElapsed(0);
                  setSelected(appointmentSelection(initialRecords).selected);
                  setToast("The fictional demo records have been restored.");
                  navigate("home");
                } catch (e) {
                  setToast(
                    e instanceof Error
                      ? e.message
                      : "The demo could not be reset.",
                  );
                }
              }}
            >
              Start the demo again
            </Button>
            <p className="small-note">
              Restores the sample timeline and removes added records from this
              demo.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}
