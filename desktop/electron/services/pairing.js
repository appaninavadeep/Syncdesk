const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

class PairingManager {
  constructor(storagePath) {
    this.storagePath = storagePath;
    this.pairedDevices = new Map();
    this.pendingRequests = new Map();
    this.activePin = this.generatePin();
    this.load();
  }

  generatePin() {
    return String(crypto.randomInt(100000, 999999));
  }

  rotatePin() {
    this.activePin = this.generatePin();
    return this.activePin;
  }

  load() {
    if (!this.storagePath || !fs.existsSync(this.storagePath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.storagePath, "utf8"));
      if (Array.isArray(raw)) {
        for (const item of raw) {
          if (item && item.deviceId && item.token) {
            this.pairedDevices.set(item.deviceId, item);
          }
        }
      }
    } catch {
      // Start clean if storage is corrupted
    }
  }

  save() {
    if (!this.storagePath) return;
    fs.mkdirSync(path.dirname(this.storagePath), { recursive: true });
    fs.writeFileSync(
      this.storagePath,
      JSON.stringify([...this.pairedDevices.values()], null, 2),
      "utf8"
    );
  }

  createPairingRequest({ deviceId, deviceName, address, verificationCode }) {
    const requestId = crypto.randomUUID();
    const request = {
      requestId,
      deviceId,
      deviceName: deviceName || "Android Smartphone",
      address: address || "local",
      verificationCode: verificationCode || this.generatePin(),
      desktopAccepted: false,
      mobileAccepted: false,
      status: "pending",
      createdAt: new Date().toISOString()
    };
    this.pendingRequests.set(requestId, request);
    return request;
  }

  setMobileApproval(requestId, accepted) {
    const req = this.pendingRequests.get(requestId);
    if (!req) return null;
    if (!accepted) {
      req.status = "rejected";
      this.pendingRequests.delete(requestId);
      return { status: "rejected", request: req };
    }
    req.mobileAccepted = true;
    return this.tryFinalize(req);
  }

  setDesktopApproval(requestId, accepted) {
    const req = this.pendingRequests.get(requestId);
    if (!req) return null;
    if (!accepted) {
      req.status = "rejected";
      this.pendingRequests.delete(requestId);
      return { status: "rejected", request: req };
    }
    req.desktopAccepted = true;
    return this.tryFinalize(req);
  }

  tryFinalize(req) {
    if (req.desktopAccepted && req.mobileAccepted) {
      const token = crypto.randomBytes(32).toString("hex");
      const device = {
        deviceId: req.deviceId,
        deviceName: req.deviceName,
        token,
        pairedAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString()
      };
      this.pairedDevices.set(device.deviceId, device);
      this.pendingRequests.delete(req.requestId);
      this.save();
      return { status: "approved", device, request: req };
    }
    return { status: "awaiting_peer", request: req };
  }

  verifyToken(deviceId, candidateToken) {
    const device = this.pairedDevices.get(deviceId);
    if (!device || typeof candidateToken !== "string") return false;
    const expected = Buffer.from(device.token, "utf8");
    const provided = Buffer.from(candidateToken, "utf8");
    if (expected.length !== provided.length) return false;
    const ok = crypto.timingSafeEqual(expected, provided);
    if (ok) {
      const now = Date.now();
      const prev = device.lastSeenAt ? Date.parse(device.lastSeenAt) : 0;
      if (!prev || now - prev > 60_000) {
        device.lastSeenAt = new Date(now).toISOString();
        this.save();
      }
    }
    return ok;
  }

  listPairedDevices() {
    return [...this.pairedDevices.values()].map(({ token, ...safe }) => safe);
  }

  revokeDevice(deviceId) {
    const removed = this.pairedDevices.delete(deviceId);
    if (removed) this.save();
    return removed;
  }
}

module.exports = { PairingManager };
