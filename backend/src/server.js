import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDatabase } from "./db.js";
import { createApp } from "./app.js";
import { createSupabaseStore } from "./supabaseStore.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const port = Number(process.env.PORT || 3001);
const dbPath = process.env.DB_PATH || path.join(__dirname, "..", "data", "syncdesk.sqlite");

const LOCAL_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
  : (origin, cb) => {
      if (!origin || LOCAL_ORIGIN_REGEX.test(origin)) {
        return cb(null, true);
      }
      return cb(new Error("Origin not allowed by SyncDesk CORS policy"));
    };

const supabaseStore = createSupabaseStore({
  url: process.env.SUPABASE_URL,
  apiKey:
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY
});

const db = createDatabase(dbPath);
const app = createApp(db, {
  allowedOrigin: allowedOrigins,
  supabaseStore
});

app.listen(port, "0.0.0.0", () => {
  console.log(
    `SyncDesk backend listening on http://localhost:${port} (database: ${supabaseStore ? "Supabase" : "SQLite"})`
  );
});
