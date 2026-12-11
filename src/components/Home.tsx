import {
  ArrowRight,
  ChevronRight,
  CircleAlert,
  FolderOpen,
  CalendarDays,
  Upload,
} from "lucide-react";
import type { HealthRecord } from "../lib/records";
import type { Navigate } from "./ui";

export default function Home({
  records,
  navigate,
  addMissing,
  prepare,
}: {
  records: HealthRecord[];
  navigate: Navigate;
  addMissing: () => void;
  prepare: () => void;
}) {
  const missing = records.some((record) => record.status === "missing");
  return (
    <div className="home-simple">
      <div className="home-heading">
        <h1>Good morning, Lukas.</h1>
        <p>Let’s get ready for your next appointment.</p>
      </div>
      <button className="consultation-entry" onClick={prepare}>
        <CalendarDays size={28} aria-hidden="true" />
        <span>
          <strong>Prepare for my appointment</strong>
          <span>Cardiology · 18 December, 09:30</span>
        </span>
        <ArrowRight size={24} aria-hidden="true" />
      </button>
      <div className="secondary-entries">
        <button onClick={() => navigate("records")}>
          <FolderOpen size={27} aria-hidden="true" />
          <span>
            <strong>My health records</strong>
            <span>Find your consultations and medical documents.</span>
          </span>
          <ChevronRight size={23} aria-hidden="true" />
        </button>
        <button onClick={() => navigate("upload")}>
          <Upload size={27} aria-hidden="true" />
          <span>
            <strong>Add a document</strong>
            <span>Keep a doctor's letter, test result or prescription.</span>
          </span>
          <ChevronRight size={23} aria-hidden="true" />
        </button>
      </div>
      {missing && (
        <div className="simple-reminder">
          <CircleAlert size={20} aria-hidden="true" />
          <p>Your heart ultrasound report is still missing.</p>
          <button className="text-link" onClick={addMissing}>
            Add the report
            <ArrowRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
