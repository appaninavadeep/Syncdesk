import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDatabase } from "./db.js";
import { createApp } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3001);
const dbPath = process.env.DB_PATH || path.join(__dirname, "..", "data", "syncdesk.sqlite");

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
  : ["http://localhost:5173", "http://127.0.0.1:5173"];

const db = createDatabase(dbPath);
const app = createApp(db, {
  allowedOrigin: allowedOrigins
});

app.listen(port, () => {
  console.log(`SyncDesk backend listening on http://localhost:${port}`);
});
