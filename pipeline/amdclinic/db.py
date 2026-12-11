"""SQLite persistence: document registry and atomic facts (local only)."""

import sqlite3

_SCHEMA = """
CREATE TABLE IF NOT EXISTS documents (
    doc_id TEXT PRIMARY KEY, file TEXT, doc_type TEXT, date TEXT,
    issuer TEXT, specialty TEXT, sensitivity TEXT);
CREATE TABLE IF NOT EXISTS facts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, value TEXT,
    doc_id TEXT, page INTEGER, quote TEXT, date TEXT,
    test TEXT, flag TEXT, drug TEXT);
CREATE TABLE IF NOT EXISTS current_medication (
    drug TEXT PRIMARY KEY, value TEXT, doc_id TEXT, date TEXT);
CREATE TABLE IF NOT EXISTS recipe_check (
    requirement TEXT PRIMARY KEY, status TEXT, doc_id TEXT,
    age_months INTEGER, max_age_months INTEGER, note TEXT);
"""


def save_db(path: str, registry: list[dict], facts: list[dict],
            current: list[dict], recipe_check: dict) -> str:
    con = sqlite3.connect(path)
    try:
        con.executescript(_SCHEMA)
        con.execute("DELETE FROM documents")
        con.execute("DELETE FROM facts")
        con.execute("DELETE FROM current_medication")
        con.execute("DELETE FROM recipe_check")
        con.executemany(
            "INSERT INTO documents VALUES (:doc_id, :file, :doc_type, :date, "
            ":issuer, :specialty, :sensitivity)", registry)
        con.executemany(
            "INSERT INTO facts (type, value, doc_id, page, quote, date, test, flag, drug) "
            "VALUES (:type, :value, :doc_id, :page, :quote, :date, :test, :flag, :drug)",
            [{**f, "test": f.get("test"), "flag": f.get("flag"), "drug": f.get("drug")}
             for f in facts])
        con.executemany(
            "INSERT INTO current_medication VALUES (:drug, :value, :doc_id, :date)",
            [{"drug": f.get("drug") or f["value"].split()[0], **f} for f in current])
        con.executemany(
            "INSERT INTO recipe_check VALUES (:requirement, :status, :doc_id, "
            ":age_months, :max_age_months, :note)",
            [{"requirement": rid, "doc_id": rc.get("doc_id"),
              "age_months": rc.get("age_months"), "max_age_months": rc.get("max_age_months"),
              "note": rc.get("note"), **rc} for rid, rc in recipe_check.items()])
        con.commit()
    finally:
        con.close()
    return path
