const path = require("node:path");
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const { SyncDesktopEngine } = require("./services/syncEngine");

let mainWindow = null;
let engine = null;
let selectedQrHost = null;

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: "#080808",
    title: "SyncDesk — One Connection. Two Devices. Total Control.",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devUrl = process.env.SYNCDESK_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

function sendToUi(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  engine = new SyncDesktopEngine({
    dataDir: path.join(app.getPath("userData"), "syncdesk-data")
  });

  let ports;
  try {
    ports = await engine.start({ wsPort: 4545, filePort: 4546 });
  } catch {
    ports = await engine.start({ wsPort: 0, filePort: 0 });
  }
  engine.on("pairing-request", (req) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      mainWindow.flashFrame(true);
    }
    sendToUi("syncdesk:pairing-request", req);
  });
  engine.on("pairing-rejected", (req) => sendToUi("syncdesk:pairing-rejected", req));
  engine.on("connection-changed", (conn) => sendToUi("syncdesk:connection-changed", conn));
  engine.on("private-mode-changed", (pm) => sendToUi("syncdesk:private-mode", pm));
  engine.on("mirror-status", (st) => sendToUi("syncdesk:mirror-status", st));
  engine.scrcpyManager.on("error", (err) =>
    sendToUi("syncdesk:mirror-error", err?.message || "scrcpy failed to start.")
  );
  engine.on("transfer-updated", (tr) => sendToUi("syncdesk:transfer-updated", tr));
  engine.on("queue-updated", (q) => sendToUi("syncdesk:queue-updated", q));

  ipcMain.handle("syncdesk:get-state", async () => {
    const qr = await engine.discovery.generateQrPayload(
      engine.pairingManager.activePin,
      selectedQrHost
    );
    const tools = await engine.scrcpyManager.checkTools();
    const adbDevices = await engine.scrcpyManager.listDevices();
    return {
      ports,
      qr,
      tools,
      adbDevices,
      connection: engine.wsServer.activeClient
        ? {
            deviceId: engine.wsServer.activeClient.deviceId,
            deviceName: engine.wsServer.activeClient.deviceName,
            connectedAt: engine.wsServer.activeClient.connectedAt
          }
        : null,
      pendingPairing: [...engine.pairingManager.pendingRequests.values()][0] || null,
      privateMode: engine.privateMode.getState(),
      pairedDevices: engine.pairingManager.listPairedDevices(),
      transfers: engine.fileTransfer.listTransfers(),
      outgoingFiles: engine.fileTransfer.listOutgoingFiles(),
      downloadDir: engine.fileTransfer.downloadDir,
      mirrorStatus: engine.scrcpyManager.status,
      remoteInputAvailable: engine.remoteInput.available
    };
  });

  ipcMain.handle("syncdesk:refresh-qr", async (_e, preferredHost) => {
    if (preferredHost !== undefined) {
      selectedQrHost = preferredHost || null;
    }
    const newPin = engine.pairingManager.rotatePin();
    return engine.discovery.generateQrPayload(newPin, selectedQrHost);
  });

  ipcMain.handle("syncdesk:respond-pairing", (_e, { requestId, accepted }) => {
    return engine.wsServer.respondDesktopPairing(requestId, accepted);
  });

  ipcMain.handle("syncdesk:disconnect", () => {
    engine.scrcpyManager.stopMirroring();
    return engine.wsServer.disconnectActive();
  });

  ipcMain.handle("syncdesk:revoke-device", (_e, deviceId) => {
    if (engine.wsServer.activeClient?.deviceId === deviceId) {
      engine.wsServer.disconnectActive();
    }
    return engine.pairingManager.revokeDevice(deviceId);
  });

  ipcMain.handle("syncdesk:update-private-mode", (_e, partial) => {
    return engine.updatePrivateMode(partial);
  });

  ipcMain.handle("syncdesk:start-mirror", (_e, opts) => {
    return engine.startMirroring(opts);
  });

  ipcMain.handle("syncdesk:stop-mirror", () => {
    return engine.scrcpyManager.stopMirroring();
  });

  ipcMain.handle("syncdesk:recheck-tools", () => engine.scrcpyManager.checkTools());
  ipcMain.handle("syncdesk:adb-devices", () => engine.scrcpyManager.listDevices());
  ipcMain.handle("syncdesk:adb-mdns", () => engine.scrcpyManager.discoverMdnsServices());
  ipcMain.handle("syncdesk:adb-tcpip", () => engine.scrcpyManager.enableTcpIp(5555));
  ipcMain.handle("syncdesk:adb-reverse", async () => {
    const res = await engine.scrcpyManager.setupReverseBridge();
    if (res.ok) selectedQrHost = "localhost";
    return res;
  });
  ipcMain.handle("syncdesk:adb-pair", (_e, { hostPort, code }) =>
    engine.scrcpyManager.pairWireless(hostPort, code)
  );
  ipcMain.handle("syncdesk:adb-connect", (_e, hostPort) =>
    engine.scrcpyManager.connectWireless(hostPort)
  );
  ipcMain.handle("syncdesk:open-downloads", () =>
    shell.openPath(engine.fileTransfer.downloadDir)
  );

  ipcMain.handle("syncdesk:pick-and-share-file", async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile", "multiSelections"],
      title: "Select files to share with Android smartphone"
    });
    if (res.canceled || res.filePaths.length === 0) return [];
    return res.filePaths.map((p) => engine.fileTransfer.queueOutgoingFile(p));
  });

  ipcMain.handle("syncdesk:share-file-paths", (_e, paths) => {
    if (!Array.isArray(paths)) return [];
    return paths
      .filter((p) => typeof p === "string" && p.length > 0)
      .map((p) => {
        try {
          return engine.fileTransfer.queueOutgoingFile(p);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  });

  ipcMain.handle("syncdesk:remove-outgoing-file", (_e, fileId) => {
    return engine.fileTransfer.removeOutgoingFile(fileId);
  });

  ipcMain.handle("syncdesk:open-file", (_e, targetPath) => {
    if (typeof targetPath === "string" && targetPath.length > 0) {
      return shell.openPath(targetPath);
    }
    return "";
  });

  ipcMain.handle("syncdesk:cancel-transfer", (_e, transferId) => {
    return engine.fileTransfer.cancelTransfer(transferId);
  });

  createWindow();
});

app.on("window-all-closed", async () => {
  if (engine) await engine.stop();
  if (process.platform !== "darwin") app.quit();
});
