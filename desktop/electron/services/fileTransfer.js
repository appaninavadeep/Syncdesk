const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const EventEmitter = require("node:events");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon"
};

function sanitizeFileName(rawName) {
  const base = path.basename(String(rawName || "unnamed-file"));
  return base.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 180) || "unnamed-file";
}

class FileTransferServer extends EventEmitter {
  constructor({ pairingManager, privateMode, downloadDir, fallbackDownloadDir }) {
    super();
    this.pairingManager = pairingManager;
    this.privateMode = privateMode;
    this.downloadDir = downloadDir || path.join(os.homedir(), "Downloads", "SyncDesk");
    this.fallbackDownloadDir = fallbackDownloadDir || path.join(os.tmpdir(), "SyncDeskDownloads");
    this.sharedQueue = new Map(); // id -> { id, fileName, filePath, size }
    this.activeTransfers = new Map(); // id -> { id, direction, fileName, totalBytes, transferredBytes, status, abortFn }
    this.server = null;
    this.port = 0;
  }

  queueOutgoingFile(filePath) {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return null;
    const id = crypto.randomUUID();
    const fileName = sanitizeFileName(path.basename(filePath));
    const entry = {
      id,
      fileName,
      filePath,
      size: stat.size,
      createdAt: new Date().toISOString()
    };
    this.sharedQueue.set(id, entry);
    this.emit("queue-updated", this.listOutgoingFiles());
    return entry;
  }

  listOutgoingFiles() {
    return [...this.sharedQueue.values()].map(({ filePath, ...safe }) => safe);
  }

  removeOutgoingFile(fileId) {
    const removed = this.sharedQueue.delete(fileId);
    if (removed) {
      this.emit("queue-updated", this.listOutgoingFiles());
    }
    return removed;
  }

  listTransfers() {
    return [...this.activeTransfers.values()].map(({ abortFn, ...safe }) => safe);
  }

  cancelTransfer(transferId) {
    const entry = this.activeTransfers.get(transferId);
    if (!entry) return false;
    entry.status = "cancelled";
    if (typeof entry.abortFn === "function") {
      entry.abortFn();
    }
    this.emit("transfer-updated", { ...entry, abortFn: undefined });
    return true;
  }

  isAuthorized(req) {
    const deviceId = req.headers["x-syncdesk-device-id"];
    const token = req.headers["x-syncdesk-token"];
    if (!deviceId || !token) return false;
    return this.pairingManager.verifyToken(String(deviceId), String(token));
  }

  async start(port = 0) {
    if (this.server) return this.port;
    try {
      fs.mkdirSync(this.downloadDir, { recursive: true });
    } catch {
      this.downloadDir = this.fallbackDownloadDir;
      fs.mkdirSync(this.downloadDir, { recursive: true });
    }

    const server = http.createServer((req, res) => {
      this.handleRequest(req, res);
    });

    try {
      await new Promise((resolve, reject) => {
        const onListening = () => {
          server.off("error", onError);
          this.port = server.address().port;
          resolve();
        };
        const onError = (err) => {
          server.off("listening", onListening);
          reject(err);
        };
        server.once("error", onError);
        server.listen(port, "0.0.0.0", onListening);
      });
    } catch (err) {
      try {
        server.close();
      } catch {
        // Ignore close errors after failed bind
      }
      this.server = null;
      throw err;
    }

    this.server = server;
    this.server.on("error", () => {
      // Prevent unhandled HTTP server error events
    });

    return this.port;
  }

  async stop() {
    if (!this.server) return;
    await new Promise((resolve) => this.server.close(() => resolve()));
    this.server = null;
  }

  handleRequest(req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, x-syncdesk-device-id, x-syncdesk-token, x-file-name"
    );

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    // Serve built-in Mobile Web Companion fallback directly from Desktop port 4546 when Vite 5173 is not running
    if (req.method === "GET" && !url.pathname.startsWith("/files/")) {
      const candidateRoots = [
        process.resourcesPath ? path.join(process.resourcesPath, "mobile-web") : "",
        path.resolve(__dirname, "..", "..", "..", "website", "dist")
      ].filter(Boolean);
      const distRoot = candidateRoots.find((dir) => fs.existsSync(dir));
      if (distRoot) {
        const rel =
          url.pathname === "/" || url.pathname === "/mobile"
            ? "index.html"
            : url.pathname.replace(/^\/+/, "");
        const resolved = path.resolve(distRoot, rel);
        if (resolved.startsWith(distRoot + path.sep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
          const ext = path.extname(resolved).toLowerCase();
          res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
          fs.createReadStream(resolved).pipe(res);
          return;
        }
      }
    }

    if (!this.isAuthorized(req)) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized device token." }));
      return;
    }

    if (!this.privateMode.canShareFiles()) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "File sharing is paused in Private Mode." }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/files/list") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ files: this.listOutgoingFiles() }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/files/upload") {
      this.handleUpload(req, res, url);
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/files/download/")) {
      const fileId = url.pathname.replace("/files/download/", "");
      this.handleDownload(req, res, fileId);
      return;
    }

    if (req.method === "POST" && url.pathname.startsWith("/files/cancel/")) {
      const transferId = url.pathname.replace("/files/cancel/", "");
      const cancelled = this.cancelTransfer(transferId);
      res.writeHead(cancelled ? 200 : 404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ cancelled }));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  }

  handleUpload(req, res, url) {
    const headerName = req.headers["x-file-name"] || url.searchParams.get("name") || "upload.bin";
    let decodedName = String(headerName);
    try {
      decodedName = decodeURIComponent(decodedName);
    } catch {
      // Keep raw string if not percent-encoded
    }
    const fileName = sanitizeFileName(decodedName);
    const totalBytes = Number(req.headers["content-length"] || 0);
    const transferId = crypto.randomUUID();
    const targetPath = path.join(this.downloadDir, `${Date.now()}-${fileName}`);

    const writeStream = fs.createWriteStream(targetPath);
    const cleanupTarget = () => {
      try {
        fs.rmSync(targetPath, { force: true });
      } catch {
        // Ignore if already removed or locked externally
      }
    };
    const record = {
      id: transferId,
      direction: "mobile-to-laptop",
      fileName,
      totalBytes,
      transferredBytes: 0,
      status: "in_progress",
      savedPath: targetPath,
      abortFn: () => {
        req.destroy();
        writeStream.destroy();
      }
    };

    this.activeTransfers.set(transferId, record);
    this.emit("transfer-updated", { ...record, abortFn: undefined });

    req.on("data", (chunk) => {
      record.transferredBytes += chunk.length;
      this.emit("transfer-updated", { ...record, abortFn: undefined });
    });

    req.pipe(writeStream);

    writeStream.on("close", () => {
      if (record.status === "cancelled" || record.status === "failed") {
        cleanupTarget();
      }
    });

    writeStream.on("finish", () => {
      if (record.status === "cancelled") return;
      record.status = "completed";
      this.emit("transfer-updated", { ...record, abortFn: undefined });
      if (!res.writableEnded) {
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ transferId, fileName, bytes: record.transferredBytes }));
      }
    });

    const onError = () => {
      if (record.status !== "cancelled") {
        record.status = "failed";
        writeStream.destroy();
        this.emit("transfer-updated", { ...record, abortFn: undefined });
      }
      if (!res.writableEnded) {
        res.writeHead(499, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Transfer cancelled or interrupted." }));
      }
    };

    req.on("aborted", onError);
    writeStream.on("error", onError);
  }

  handleDownload(req, res, fileId) {
    const entry = this.sharedQueue.get(fileId);
    if (!entry || !fs.existsSync(entry.filePath)) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "File not found." }));
      return;
    }

    const transferId = crypto.randomUUID();
    const readStream = fs.createReadStream(entry.filePath);
    const record = {
      id: transferId,
      direction: "laptop-to-mobile",
      fileName: entry.fileName,
      totalBytes: entry.size,
      transferredBytes: 0,
      status: "in_progress",
      abortFn: () => {
        readStream.destroy();
        res.destroy();
      }
    };

    this.activeTransfers.set(transferId, record);
    this.emit("transfer-updated", { ...record, abortFn: undefined });

    const asciiFallback = entry.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_");
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(entry.size),
      "Content-Disposition": `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(entry.fileName)}`
    });

    readStream.on("data", (chunk) => {
      record.transferredBytes += chunk.length;
      this.emit("transfer-updated", { ...record, abortFn: undefined });
    });

    readStream.on("end", () => {
      if (record.status === "cancelled") return;
      record.status = "completed";
      this.emit("transfer-updated", { ...record, abortFn: undefined });
    });

    res.on("close", () => {
      if (!res.writableEnded && record.status === "in_progress") {
        record.status = "cancelled";
        readStream.destroy();
        this.emit("transfer-updated", { ...record, abortFn: undefined });
      }
    });

    readStream.on("error", () => {
      if (record.status === "in_progress") {
        record.status = "failed";
        this.emit("transfer-updated", { ...record, abortFn: undefined });
      }
      if (!res.writableEnded) res.destroy();
    });

    readStream.pipe(res);
  }
}

module.exports = { FileTransferServer, sanitizeFileName };
