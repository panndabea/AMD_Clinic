import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  CircleAlert,
  FileText,
  FolderOpen,
  Mic,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import {
  dateLabel,
  sortedRecords,
  topicName,
  topics,
  type HealthRecord,
  type TopicId,
} from "../lib/records";
import { Back, Button, PageHeading, type Navigate } from "./ui";

export function Records({
  records,
  navigate,
}: {
  records: HealthRecord[];
  navigate: Navigate;
}) {
  const [query, setQuery] = useState("");
  const matches = topics.filter(
    (t) =>
      t.name.toLowerCase().includes(query.toLowerCase()) ||
      records.some(
        (r) =>
          r.topic === t.id &&
          r.title.toLowerCase().includes(query.toLowerCase()),
      ),
  );
  return (
    <div className="records-page">
      <PageHeading
        title="My health records"
        description="Choose a health topic to see your records."
      >
        <Button
          variant="secondary"
          icon={Plus}
          onClick={() => navigate("upload")}
        >
          Add a document
        </Button>
      </PageHeading>
      <label className="search-field">
        <Search size={20} />
        <input
          aria-label="Search health records"
          placeholder="Find a topic or document"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="topic-list">
        {matches.map((topic) => {
          const available = records.filter(
            (r) => r.topic === topic.id && r.status === "available",
          );
          const consultations = available.filter(
            (r) => r.type === "consultation",
          ).length;
          const missing = records.some(
            (r) => r.topic === topic.id && r.status === "missing",
          );
          return (
            <button
              className="topic-entry"
              key={topic.id}
              onClick={() => navigate(`topic/${topic.id}`)}
            >
              <FolderOpen size={35} aria-hidden="true" />
              <span className="topic-entry-copy">
                <strong>{topic.name}</strong>
                <span>
                  {consultations} consultation{consultations === 1 ? "" : "s"} ·{" "}
                  {available.length - consultations} document
                  {available.length - consultations === 1 ? "" : "s"}
                </span>
                {missing && (
                  <small>
                    <CircleAlert size={15} />1 document missing
                  </small>
                )}
              </span>
              <ChevronRight size={23} />
            </button>
          );
        })}
      </div>
      {!matches.length && (
        <div className="empty-state">
          <h2>No records found for “{query}”</h2>
          <p>Try a health topic or document title.</p>
          <Button variant="secondary" onClick={() => setQuery("")}>
            Show all topics
          </Button>
        </div>
      )}
    </div>
  );
}

export function Topic({
  records,
  topic,
  navigate,
  openRecord,
  addMissing,
  prepare,
}: {
  records: HealthRecord[];
  topic: TopicId;
  navigate: Navigate;
  openRecord: (r: HealthRecord) => void;
  addMissing: () => void;
  prepare: () => void;
}) {
  const own = sortedRecords(records, topic);
  return (
    <div className="topic-page">
      <Back onClick={() => navigate("records")}>All health records</Back>
      <PageHeading
        title={topicName(topic)}
        description="Your consultations and documents, in date order."
      >
        <Button onClick={prepare}>
          Prepare for my next appointment
          <ArrowRight size={19} />
        </Button>
      </PageHeading>
      <div className="timeline">
        {own.map((record) => (
          <div
            key={record.id}
            className={`timeline-item ${record.status === "missing" ? "is-missing" : ""}`}
          >
            <span className="timeline-date">{dateLabel(record.date)}</span>
            <button
              className="timeline-card"
              onClick={() =>
                record.status === "missing" ? addMissing() : openRecord(record)
              }
            >
              <span className="timeline-icon">
                {record.status === "missing" ? (
                  <CircleAlert size={23} />
                ) : record.type === "consultation" ? (
                  <Mic size={23} />
                ) : (
                  <FileText size={23} />
                )}
              </span>
              <span className="timeline-content">
                <strong>{record.title}</strong>
                <span>{record.description}</span>
                {record.status === "missing" && (
                  <small>Report mentioned, but not in your records</small>
                )}
              </span>
              {record.status === "missing" ? (
                <span className="missing-action">
                  <Upload size={19} />
                  Add the report
                </span>
              ) : (
                <ChevronRight size={22} />
              )}
            </button>
          </div>
        ))}
      </div>
      <Button
        variant="secondary"
        icon={Plus}
        onClick={() => navigate("upload")}
      >
        Add a document
      </Button>
    </div>
  );
}
