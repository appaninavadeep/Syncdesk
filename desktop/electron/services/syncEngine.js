const os = require("node:os");
const path = require("node:path");
const EventEmitter = require("node:events");
const { PairingManager } = require("./pairing");
const { PrivateModeController } = require("./privateMode");
const { DiscoveryService } = require("./discovery");
const { RemoteInputController } = require("./remoteInput");
const { ScrcpyManager } = require("./scrcpyManager");
const { FileTransferServer } = require("./fileTransfer");
const { SyncWebSocketServer } = require("./wsServer");

class SyncDesktopEngine extends EventEmitter {
  constructor(options = {}) {
    super();
    const dataDir = options.dataDir || path.join(os.homedir(), ".syncdesk");
    this.pairingManager = new PairingManager(
      options.pairingStoragePath ?? path.join(dataDir, "paired-devices.json")
    );
    this.privateMode = new PrivateModeController();
    this.remoteInput = options.remoteInput || new RemoteInputController();
    this.scrcpyManager = options.scrcpyManager || new ScrcpyManager();
    this.fileTransfer = new FileTransferServer({
      pairingManager: this.pairingManager,
      privateMode: this.privateMode,
      downloadDir: options.downloadDir,
      fallbackDownloadDir: path.join(dataDir, "downloads")
    });
    this.wsServer = new SyncWebSocketServer({
      pairingManager: this.pairingManager,
      privateMode: this.privateMode,
      remoteInput: this.remoteInput
    });
    this.discovery = null;
    this.enableMdns = options.enableMdns ?? true;
    this.wireEvents();
  }

  wireEvents() {
    this.wsServer.on("pairing-request", (req) => this.emit("pairing-request", req));
    this.wsServer.on("pairing-rejected", (req) => this.emit("pairing-rejected", req));
    this.wsServer.on("connection-changed", (conn) => this.emit("connection-changed", conn));
    this.wsServer.on("private-mode-changed", (pm) => {
      if (!this.privateMode.canMirror()) {
        this.scrcpyManager.stopMirroring();
      }
      this.emit("private-mode-changed", pm);
    });
    this.scrcpyManager.on("status", (st) => this.emit("mirror-status", st));
    this.fileTransfer.on("transfer-updated", (tr) => this.emit("transfer-updated", tr));
    this.fileTransfer.on("queue-updated", (q) => {
      this.wsServer.broadcastJson({ type: "files:queue", files: q });
      this.emit("queue-updated", q);
    });
  }

  async start({ wsPort = 0, filePort = 0 } = {}) {
    try {
      const actualWsPort = await this.wsServer.start(wsPort);
      const actualFilePort = await this.fileTransfer.start(filePort);
      this.discovery = new DiscoveryService({
        wsPort: actualWsPort,
        filePort: actualFilePort
      });
      if (this.enableMdns) {
        this.discovery.start();
      }
      return { wsPort: actualWsPort, filePort: actualFilePort };
    } catch (err) {
      await this.stop().catch(() => {});
      throw err;
    }
  }

  async stop() {
    this.scrcpyManager.stopMirroring();
    if (this.discovery) this.discovery.stop();
    await this.wsServer.stop();
    await this.fileTransfer.stop();
  }

  updatePrivateMode(partial) {
    const updated = this.privateMode.update(partial);
    if (!this.privateMode.canMirror()) {
      this.scrcpyManager.stopMirroring();
    }
    this.wsServer.broadcastPrivateMode();
    this.emit("private-mode-changed", updated);
    return updated;
  }

  startMirroring(options = {}) {
    // Private Mode gate: explicitly turn on mirroring only when user triggers it
    if (!this.privateMode.canMirror()) {
      this.updatePrivateMode({ mirroringEnabled: true, paused: false });
    }
    return this.scrcpyManager.startMirroring(options);
  }
}

module.exports = { SyncDesktopEngine };
