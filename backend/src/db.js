import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

/**
 * Initialize SQLite database and ensure required tables exist.
 * Uses Node.js built-in node:sqlite (Node 22.5+ / 26.x).
 */
export function createDatabase(dbPath) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  return db;
}

export function insertContactMessage(db, { fullName, email, subject, message }) {
  const createdAt = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO contact_messages (full_name, email, subject, message, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const result = stmt.run(fullName, email, subject, message, createdAt);
  return {
    id: Number(result.lastInsertRowid),
    fullName,
    email,
    subject,
    message,
    createdAt
  };
}

export function listContactMessages(db, limit = 50) {
  const stmt = db.prepare(`
    SELECT id, full_name AS fullName, email, subject, message, created_at AS createdAt
    FROM contact_messages
    ORDER BY id DESC
    LIMIT ?
  `);
  return stmt.all(limit);
}
