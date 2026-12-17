import express from "express";
import cors from "cors";
import helmet from "helmet";
import { insertContactMessage, listContactMessages } from "./db.js";
import { validateContactInput } from "./validation.js";

export function createApp(db, options = {}) {
  const app = express();
  const allowedOrigin = options.allowedOrigin || "*";
  const supabaseStore = options.supabaseStore || null;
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
      database: supabaseStore ? "supabase+sqlite-cache" : "sqlite",
      endpoints: ["/api/health", "/api/releases", "/api/contact"]
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "syncdesk-backend",
      database: supabaseStore ? "supabase" : "sqlite",
      timestamp: new Date().toISOString()
    });
  });

  app.get("/api/releases", async (_req, res) => {
    if (supabaseStore) {
      try {
        const platforms = await supabaseStore.listReleases();
        return res.json({
          product: "SyncDesk",
          version: platforms[0]?.version || "1.0.0-dev",
          source: "supabase",
          platforms
        });
      } catch {
        // Fallback to local metadata if offline
      }
    }

    return res.json({
      product: "SyncDesk",
      version: "1.0.0-dev",
      source: "local",
      platforms: [
        { name: "Windows Desktop", format: "Electron Source / Setup", status: "available-in-repo" },
        { name: "Android App", format: "Kotlin Compose Project", status: "available-in-repo" }
      ]
    });
  });

  app.post("/api/contact", rateLimitContact, async (req, res) => {
    const check = validateContactInput(req.body);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    // Store locally in SQLite as backup/audit cache
    const localSaved = insertContactMessage(db, check.data);

    if (supabaseStore) {
      try {
        const remoteSaved = await supabaseStore.insertContact(check.data);
        return res.status(201).json({
          message: "Contact message saved to Supabase.",
          data: {
            id: localSaved.id,
            createdAt: remoteSaved.createdAt,
            storage: "supabase"
          }
        });
      } catch (err) {
        return res.status(502).json({
          error: err.message || "Failed to save message to Supabase."
        });
      }
    }

    return res.status(201).json({
      message: "Contact message received.",
      data: {
        id: localSaved.id,
        createdAt: localSaved.createdAt,
        storage: "sqlite"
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
