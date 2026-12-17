import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";

async function startTestServer() {
  const db = createDatabase(":memory:");
  const app = createApp(db, { maxRequestsPerWindow: 100 });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  return {
    db,
    server,
    baseUrl: `http://127.0.0.1:${address.port}`
  };
}

test("GET / and GET /api/health return running status", async () => {
  const { db, server, baseUrl } = await startTestServer();
  try {
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    const rootBody = await rootRes.json();
    assert.equal(rootBody.status, "running");

    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ok");
    assert.equal(body.service, "syncdesk-backend");
  } finally {
    server.close();
    db.close();
  }
});

test("POST /api/contact validates and stores contact submissions in SQLite", async () => {
  const { db, server, baseUrl } = await startTestServer();
  try {
    const badRes = await fetch(`${baseUrl}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "A",
        email: "invalid-email",
        subject: "Hi",
        message: "short"
      })
    });
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${baseUrl}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        subject: "Testing SyncDesk Beta",
        message: "Interested in testing SyncDesk between Windows 11 and Pixel."
      })
    });
    assert.equal(okRes.status, 201);
    const saved = await okRes.json();
    assert.ok(saved.data.id >= 1);

    const listRes = await fetch(`${baseUrl}/api/contact`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.count, 1);
    assert.equal(listBody.messages[0].email, "aarav@example.com");

    const badJsonRes = await fetch(`${baseUrl}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json"
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(badJsonBody.error, "Invalid JSON payload.");
  } finally {
    server.close();
    db.close();
  }
});
