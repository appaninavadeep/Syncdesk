const { WebSocketServer } = require("ws");
const EventEmitter = require("node:events");

class SyncWebSocketServer extends EventEmitter {
  constructor({ pairingManager, privateMode, remoteInput }) {
    super();
    this.pairingManager = pairingManager;
    this.privateMode = privateMode;
    this.remoteInput = remoteInput;
    this.wss = null;
    this.port = 0;
    this.activeClient = null; // { ws, deviceId, deviceName, authenticated }
    this.pendingSockets = new Map(); // requestId -> ws
    this.heartbeatTimer = null;
  }

  async start(port = 0) {
    if (this.wss) return this.port;

    const wss = new WebSocketServer({ port, host: "0.0.0.0" });
    try {
      await new Promise((resolve, reject) => {
        const onListening = () => {
          wss.off("error", onError);
          this.port = wss.address().port;
          resolve();
        };
        const onError = (err) => {
          wss.off("listening", onListening);
          reject(err);
        };
        wss.once("listening", onListening);
        wss.once("error", onError);
      });
    } catch (err) {
      try {
        wss.close();
      } catch {
        // Ignore close errors after failed bind
      }
      this.wss = null;
      throw err;
    }

    this.wss = wss;
    this.wss.on("error", () => {
      // Keep runtime socket server errors from crashing the main process
    });

    this.wss.on("connection", (ws, req) => {
      ws.missedPings = 0;
      ws.on("pong", () => {
        ws.missedPings = 0;
      });
      const state = {
        ws,
        deviceId: null,
        deviceName: null,
        authenticated: false,
        address: req.socket.remoteAddress || "local"
      };

      ws.on("message", (raw) => {
        ws.missedPings = 0;
        this.handleMessage(state, raw);
      });

      ws.on("close", () => {
        for (const [reqId, pending] of this.pendingSockets.entries()) {
          if (pending.ws === ws) {
            this.pendingSockets.delete(reqId);
            this.pairingManager.pendingRequests.delete(reqId);
            this.emit("pairing-rejected", { requestId: reqId, reason: "Mobile disconnected." });
          }
        }
        if (this.activeClient && this.activeClient.ws === ws) {
          this.activeClient = null;
          this.emit("connection-changed", null);
        }
      });
    });

    this.heartbeatTimer = setInterval(() => {
      if (!this.wss) return;
      for (const client of this.wss.clients) {
        client.missedPings = (client.missedPings || 0) + 1;
        if (client.missedPings >= 4) {
          client.terminate();
          continue;
        }
        try {
          client.ping();
        } catch {
          // Ignore closed sockets
        }
      }
    }, 25000);

    return this.port;
  }

  async stop() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (!this.wss) return;
    if (this.activeClient?.ws) {
      this.activeClient.ws.close();
    }
    await new Promise((resolve) => this.wss.close(() => resolve()));
    this.wss = null;
    this.activeClient = null;
  }

  sendJson(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  respondDesktopPairing(requestId, accepted) {
    const pending = this.pendingSockets.get(requestId);
    const ws = pending?.ws;
    const result = this.pairingManager.setDesktopApproval(requestId, accepted);
    if (!result) return null;

    if (result.status === "rejected") {
      this.sendJson(ws, { type: "pair:rejected", requestId, reason: "Rejected on Windows laptop." });
      this.pendingSockets.delete(requestId);
      return result;
    }

    if (result.status === "approved") {
      this.finalizeSocketAuth(pending, result.device, requestId);
    } else {
      this.sendJson(ws, { type: "pair:desktop_accepted", requestId });
    }
    return result;
  }

  finalizeSocketAuth(pending, device, requestId) {
    const ws = pending?.ws || pending;
    if (!ws) return;
    if (pending?.state) {
      pending.state.deviceId = device.deviceId;
      pending.state.deviceName = device.deviceName;
      pending.state.authenticated = true;
    }
    this.pendingSockets.delete(requestId);
    if (this.activeClient && this.activeClient.ws !== ws) {
      this.activeClient.ws.close(1000, "Replaced by newer connection");
    }
    this.activeClient = {
      ws,
      deviceId: device.deviceId,
      deviceName: device.deviceName,
      authenticated: true,
      connectedAt: new Date().toISOString()
    };
    this.sendJson(ws, {
      type: "pair:approved",
      deviceId: device.deviceId,
      token: device.token,
      privateMode: this.privateMode.getState()
    });
    this.emit("connection-changed", {
      deviceId: device.deviceId,
      deviceName: device.deviceName,
      connectedAt: this.activeClient.connectedAt
    });
  }

  disconnectActive() {
    if (!this.activeClient) return false;
    this.sendJson(this.activeClient.ws, { type: "session:disconnect", reason: "Disconnected by user" });
    this.activeClient.ws.close(1000, "Disconnected by user");
    this.activeClient = null;
    this.emit("connection-changed", null);
    return true;
  }

  broadcastPrivateMode() {
    if (this.activeClient?.ws) {
      this.sendJson(this.activeClient.ws, {
        type: "private:state",
        privateMode: this.privateMode.getState()
      });
    }
  }

  broadcastJson(payload) {
    if (this.activeClient?.ws) {
      this.sendJson(this.activeClient.ws, payload);
    }
  }

  handleMessage(state, raw) {
    let msg;
    try {
      msg = JSON.parse(raw.toString("utf8"));
    } catch {
      return;
    }

    if (msg.type === "pair:request") {
      if (!msg.deviceId || typeof msg.deviceId !== "string") {
        this.sendJson(state.ws, { type: "error", error: "deviceId is required for pairing." });
        return;
      }
      const req = this.pairingManager.createPairingRequest({
        deviceId: msg.deviceId,
        deviceName: msg.deviceName,
        address: state.address,
        verificationCode: msg.verificationCode
      });
      this.pendingSockets.set(req.requestId, { ws: state.ws, state });
      this.sendJson(state.ws, {
        type: "pair:pending",
        requestId: req.requestId,
        verificationCode: req.verificationCode
      });
      this.emit("pairing-request", req);
      return;
    }

    if (msg.type === "pair:mobile_decision") {
      const result = this.pairingManager.setMobileApproval(msg.requestId, Boolean(msg.accepted));
      if (!result) return;
      if (result.status === "rejected") {
        this.pendingSockets.delete(msg.requestId);
        this.emit("pairing-rejected", result.request);
      } else if (result.status === "approved") {
        this.finalizeSocketAuth({ ws: state.ws, state }, result.device, msg.requestId);
      }
      return;
    }

    if (msg.type === "auth:hello") {
      const ok = this.pairingManager.verifyToken(msg.deviceId, msg.token);
      if (!ok) {
        this.sendJson(state.ws, { type: "auth:failed", error: "Invalid or revoked token." });
        state.ws.close(4001, "Unauthorized");
        return;
      }
      state.deviceId = msg.deviceId;
      state.deviceName = msg.deviceName || "Android Device";
      state.authenticated = true;
      if (this.activeClient && this.activeClient.ws !== state.ws) {
        this.activeClient.ws.close(1000, "Replaced by reconnecting session");
      }
      this.activeClient = {
        ws: state.ws,
        deviceId: state.deviceId,
        deviceName: state.deviceName,
        authenticated: true,
        connectedAt: new Date().toISOString()
      };
      this.sendJson(state.ws, {
        type: "auth:ok",
        privateMode: this.privateMode.getState()
      });
      this.emit("connection-changed", {
        deviceId: state.deviceId,
        deviceName: state.deviceName,
        connectedAt: this.activeClient.connectedAt
      });
      return;
    }

    // Reject all control commands unless authenticated
    if (!state.authenticated) {
      this.sendJson(state.ws, { type: "error", error: "Authentication required." });
      return;
    }

    if (msg.type === "ping") {
      this.sendJson(state.ws, { type: "pong", ts: msg.ts || Date.now() });
      return;
    }

    if (msg.type === "private:update") {
      const updated = this.privateMode.update(msg.privateMode);
      this.emit("private-mode-changed", updated);
      this.broadcastPrivateMode();
      return;
    }

    if (msg.type === "session:disconnect") {
      this.disconnectActive();
      return;
    }

    // Remote control events are gated by Private Mode
    if (!this.privateMode.canRemoteControl()) {
      this.sendJson(state.ws, {
        type: "control:blocked",
        reason: "Remote control is paused in SyncDesk Private Mode."
      });
      return;
    }

    switch (msg.type) {
      case "remote:mouse_move":
        this.remoteInput.moveMouse(msg.dx || 0, msg.dy || 0);
        break;
      case "remote:mouse_click":
        this.remoteInput.clickMouse(msg.button || "left");
        break;
      case "remote:scroll":
        this.remoteInput.scrollMouse(msg.deltaY || 0);
        break;
      case "remote:key":
        this.remoteInput.tapVirtualKey(msg.key);
        break;
      case "remote:text":
        this.remoteInput.typeText(msg.text);
        break;
      case "remote:shortcut":
        this.remoteInput.sendShortcut(msg.keys || []);
        break;
      case "remote:lock":
        this.remoteInput.lockScreen();
        break;
      default:
        break;
    }
  }
}

module.exports = { SyncWebSocketServer };
