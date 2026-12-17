import express from "express";
import cors from "cors";
import helmet from "helmet";
import { insertContactMessage, listContactMessages } from "./db.js";
import { validateContactInput } from "./validation.js";

export function createApp(db, options = {}) {
  const app = express();
  const allowedOrigin = options.allowedOrigin || "*";
  const rateLimitWindowMs = options.rateLimitWindowMs ?? 60_000;
  const maxRequestsPerWindow = options.maxRequestsPerWindow ?? 20;
  const hits = new Map();

  app.use(helmet());
  app.use(cors({ origin: allowedOrigin }));
  app.use(express.json({ limit: "32kb" }));

  function rateLimitContact(req, res, next) {
    const key = req.ip || "local";
    const now = Date.now();
    for (const [k, entry] of hits.entries()) {
      if (now - entry.start > rateLimitWindowMs) hits.delete(k);
    }
    const record = hits.get(key);
    if (!record || now - record.start > rateLimitWindowMs) {
      hits.set(key, { start: now, count: 1 });
      return next();
    }
    if (record.count >= maxRequestsPerWindow) {
      return res.status(429).json({ error: "Too many submissions. Please wait a minute." });
    }
    record.count += 1;
    return next();
  }

  app.get("/", (_req, res) => {
    res.json({
      service: "SyncDesk Backend API",
      status: "running",
      endpoints: ["/api/health", "/api/releases", "/api/contact"]
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "syncdesk-backend",
      timestamp: new Date().toISOString()
    });
  });

  app.get("/api/releases", (_req, res) => {
    res.json({
      product: "SyncDesk",
      version: "1.0.0-dev",
      platforms: [
        { name: "Windows Desktop", format: "Electron Source / Setup", status: "available-in-repo" },
        { name: "Android App", format: "Kotlin Compose Project", status: "available-in-repo" }
      ]
    });
  });

  app.post("/api/contact", rateLimitContact, (req, res) => {
    const check = validateContactInput(req.body);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const saved = insertContactMessage(db, check.data);
    return res.status(201).json({
      message: "Contact message received.",
      data: {
        id: saved.id,
        createdAt: saved.createdAt
      }
    });
  });

  app.get("/api/contact", (_req, res) => {
    const messages = listContactMessages(db, 25);
    res.json({ count: messages.length, messages });
  });

  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
      return res.status(400).json({ error: "Invalid JSON payload." });
    }
    if (err?.message?.includes("CORS")) {
      return res.status(403).json({ error: err.message });
    }
    return res.status(500).json({ error: "Internal server error." });
  });

  return app;
}
