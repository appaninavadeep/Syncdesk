import { useEffect, useState } from "react";

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** idx).toFixed(1)} ${units[idx]}`;
}

export default function App() {
  const [state, setState] = useState(null);
  const [pairingPrompt, setPairingPrompt] = useState(null);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [orientation, setOrientation] = useState("auto");
  const [turnScreenOff, setTurnScreenOff] = useState(false);
  const [wirelessPairAddr, setWirelessPairAddr] = useState("");
  const [wirelessPairCode, setWirelessPairCode] = useState("");
  const [wirelessConnAddr, setWirelessConnAddr] = useState("");
  const [adbMdnsList, setAdbMdnsList] = useState([]);
  const [adbBusy, setAdbBusy] = useState(false);
  const [mirrorMessage, setMirrorMessage] = useState("");
  const [fileMessage, setFileMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  async function refresh() {
    if (!window.syncdesk) return;
    const next = await window.syncdesk.getState();
    setState(next);
    if (next.pendingPairing) {
      setPairingPrompt(next.pendingPairing);
    }
  }

  useEffect(() => {
    refresh();
    if (!window.syncdesk) return undefined;

    // Auto-refresh IP / QR / USB ADB device state every 4s so Wi-Fi/Hotspot switches apply live
    const pollId = window.setInterval(() => {
      refresh();
    }, 4000);

    const unsubs = [
      window.syncdesk.onPairingRequest((req) => setPairingPrompt(req)),
      window.syncdesk.onPairingRejected((info) => {
        setPairingPrompt((cur) => (!cur || !info?.requestId || cur.requestId === info.requestId ? null : cur));
        setStatusMessage("Pairing request cancelled or rejected on mobile.");
      }),
      window.syncdesk.onConnectionChanged(() => refresh()),
      window.syncdesk.onPrivateModeChanged(() => refresh()),
      window.syncdesk.onMirrorStatus(() => refresh()),
      window.syncdesk.onMirrorError((msg) => {
        setMirrorMessage(`Mirroring error: ${msg}`);
        setStatusMessage(`Mirroring error: ${msg}`);
        refresh();
      }),
      window.syncdesk.onTransferUpdated(() => refresh()),
      window.syncdesk.onQueueUpdated(() => refresh())
    ];
    return () => {
      window.clearInterval(pollId);
      unsubs.forEach((fn) => fn());
    };
  }, []);

  if (!state) {
    return (
      <main className="app-shell">
        <p className="muted">Starting SyncDesk Desktop Engine...</p>
      </main>
    );
  }

  const pm = state.privateMode;

  async function handlePairingDecision(accepted) {
    if (!pairingPrompt) return;
    await window.syncdesk.respondPairing(pairingPrompt.requestId, accepted);
    setPairingPrompt(null);
    refresh();
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="logo-box">SD</div>
          <div>
            <strong>SYNCDESK DESKTOP</strong>
            <p className="muted">One Connection. Two Devices. Total Control.</p>
          </div>
        </div>

        <div className="row">
          <span className={`pill ${state.connection ? "ok" : "off"}`}>
            {state.connection
              ? `✓ Connected: ${state.connection.deviceName}`
              : "○ Waiting for Android Device"}
          </span>
          {state.connection && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => window.syncdesk.disconnect()}
            >
              Disconnect
            </button>
          )}
        </div>
      </header>

      {statusMessage && <p className="muted" style={{ marginBottom: "1rem" }}>{statusMessage}</p>}

      <div className="grid">
        {/* Discovery & QR Code */}
        <section className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.4rem" }}>
            <h2 style={{ margin: 0 }}>1. Nearby Discovery &amp; QR Pairing</h2>
            <div className="row">
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  const res = await window.syncdesk.setupUsbBridge();
                  await refresh();
                  setStatusMessage(
                    res.ok
                      ? "USB Bridge active! Open http://localhost:5173/mobile on your phone."
                      : res.stderr || "Plug in USB with USB Debugging ON first."
                  );
                }}
              >
                USB Bridge
              </button>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  await window.syncdesk.refreshQr("");
                  await refresh();
                  setStatusMessage("QR code & Wi-Fi IP refreshed.");
                }}
              >
                Refresh QR
              </button>
            </div>
          </div>
          <p className="muted">
            Broadcasting mDNS <code>_syncdesk._tcp</code> on WS :{state.ports.wsPort} &amp; Files :
            {state.ports.filePort}
          </p>
          {state.qr.payload.candidates?.length > 0 && (
            <div className="row" style={{ marginTop: "0.6rem" }}>
              <select
                aria-label="Select network adapter IP"
                value={state.qr.payload.host}
                onChange={async (e) => {
                  await window.syncdesk.refreshQr(e.target.value);
                  await refresh();
                }}
              >
                {state.qr.payload.candidates
                  .filter((c) => c.score > -200)
                  .map((c) => (
                    <option key={c.address} value={c.address}>
                      {c.name}: {c.address}
                    </option>
                  ))}
                <option value="localhost">USB Cable Bridge (localhost)</option>
              </select>
            </div>
          )}
          <div className="qr-box">
            <img src={state.qr.dataUrl} alt="SyncDesk Smart Connect QR code" />
            <div>
              <p>
                <strong>Smart Mobile Connect QR</strong>
              </p>
              <p>
                <strong>Active IP:</strong> {state.qr.payload.host} &bull; <strong>PIN:</strong>{" "}
                {state.qr.payload.pin}
              </p>
              <p style={{ wordBreak: "break-all", fontSize: "0.82rem" }}>
                <code>{state.qr.activeQrUrl || state.qr.webPreviewUrl}</code>
              </p>
              {state.qr.directDesktopUrl && state.qr.activeQrUrl !== state.qr.directDesktopUrl && (
                <p style={{ wordBreak: "break-all", fontSize: "0.78rem", color: "#a0a0a0" }}>
                  Fallback Desktop URL: <code>{state.qr.directDesktopUrl}</code>
                </p>
              )}
              <p className="muted">
                Note: College/public Wi-Fi often blocks phone-to-laptop traffic (Client Isolation). If
                the QR link times out, connect via <strong>Phone Hotspot</strong>,{" "}
                <strong>Windows Mobile Hotspot</strong>, or click <strong>USB Bridge</strong> above.
              </p>
            </div>
          </div>
          {pairingPrompt && (
            <div className="list-item" style={{ border: "1px solid #536dff", marginTop: "0.9rem" }}>
              <span>
                Incoming request: <strong>{pairingPrompt.deviceName}</strong> (Code{" "}
                {pairingPrompt.verificationCode})
              </span>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handlePairingDecision(true)}
                >
                  ACCEPT
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => handlePairingDecision(false)}
                >
                  REJECT
                </button>
              </div>
            </div>
          )}
        </section>

        {/* SyncDesk Private Mode */}
        <section className="card">
          <h2>2. SyncDesk Private Mode</h2>
          <p className="muted">Mirroring never turns on automatically.</p>
          <div className="toggle-list" style={{ marginTop: "0.75rem" }}>
            <label className="toggle-item">
              <span>Mobile Screen Mirroring</span>
              <input
                type="checkbox"
                checked={pm.mirroringEnabled}
                onChange={(e) =>
                  window.syncdesk.updatePrivateMode({ mirroringEnabled: e.target.checked })
                }
              />
            </label>
            <label className="toggle-item">
              <span>Remote Mouse &amp; Keyboard</span>
              <input
                type="checkbox"
                checked={pm.remoteControlEnabled}
                onChange={(e) =>
                  window.syncdesk.updatePrivateMode({ remoteControlEnabled: e.target.checked })
                }
              />
            </label>
            <label className="toggle-item">
              <span>Two-Way File Sharing</span>
              <input
                type="checkbox"
                checked={pm.fileSharingEnabled}
                onChange={(e) =>
                  window.syncdesk.updatePrivateMode({ fileSharingEnabled: e.target.checked })
                }
              />
            </label>
            <label className="toggle-item">
              <span>Pause All Sharing</span>
              <input
                type="checkbox"
                checked={pm.paused}
                onChange={(e) => window.syncdesk.updatePrivateMode({ paused: e.target.checked })}
              />
            </label>
          </div>
        </section>

        {/* Mobile Screen Mirroring */}
        <section className="card">
          <h2>3. Mobile Screen Mirroring (scrcpy / ADB)</h2>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <p className="muted">
              ADB: {state.tools.adbInstalled ? "Installed" : "Not Found"} &bull; scrcpy:{" "}
              {state.tools.scrcpyInstalled ? "Installed" : "Not Found"} &bull; Devices:{" "}
              <strong>{state.adbDevices?.length || 0}</strong>
            </p>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                await window.syncdesk.recheckTools();
                await refresh();
                setMirrorMessage("Checked ADB & USB/Wi-Fi devices.");
              }}
            >
              Scan Devices
            </button>
          </div>

          {state.adbDevices && state.adbDevices.length > 0 ? (
            state.adbDevices.map((dev) => (
              <div className="list-item" key={dev.serial}>
                <span>
                  ADB: <strong>{dev.serial}</strong> ({dev.state})
                </span>
              </div>
            ))
          ) : (
            <p className="muted" style={{ marginTop: "0.5rem", fontSize: "0.84rem" }}>
              No USB or Wireless ADB device attached yet. Plug in a USB cable (USB Debugging ON) or
              pair Wireless Debugging below for screen mirroring.
            </p>
          )}

          {(!state.tools.adbInstalled || !state.tools.scrcpyInstalled) && (
            <p className="muted" style={{ marginTop: "0.5rem", fontSize: "0.85rem" }}>
              To enable mirroring, extract <code>scrcpy</code> (which includes <code>adb.exe</code>)
              into <code>desktop\tools\scrcpy\</code> or add it to Windows PATH, then click Scan Devices.
            </p>
          )}

          <div className="row" style={{ marginTop: "0.75rem" }}>
            <select value={zoomLevel} onChange={(e) => setZoomLevel(Number(e.target.value))}>
              <option value={75}>Zoom 75%</option>
              <option value={100}>Zoom 100% (Recommended)</option>
              <option value={125}>Zoom 125%</option>
            </select>
            <select value={orientation} onChange={(e) => setOrientation(e.target.value)}>
              <option value="auto">Orientation: Auto</option>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>

          <label className="toggle-item" style={{ marginTop: "0.65rem" }}>
            <span>Keep Phone Physical Screen Off</span>
            <input
              type="checkbox"
              checked={turnScreenOff}
              onChange={(e) => setTurnScreenOff(e.target.checked)}
            />
          </label>

          <div className="row" style={{ marginTop: "0.85rem" }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!state.tools.scrcpyInstalled || state.mirrorStatus.running || adbBusy}
              onClick={async () => {
                setMirrorMessage("Starting scrcpy screen mirror...");
                const res = await window.syncdesk.startMirror({
                  zoomLevel,
                  orientation,
                  turnScreenOff
                });
                if (res && res.started === false && res.error) {
                  setMirrorMessage(res.error);
                } else {
                  setMirrorMessage("Mirroring window launched.");
                }
                refresh();
              }}
            >
              {state.mirrorStatus.running ? "Mirroring Running" : "Start Mirroring"}
            </button>
            {state.mirrorStatus.running && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  await window.syncdesk.stopMirror();
                  setMirrorMessage("Mirroring stopped.");
                  refresh();
                }}
              >
                Stop Mirroring
              </button>
            )}
            <button
              type="button"
              className="btn"
              disabled={adbBusy}
              onClick={async () => {
                setAdbBusy(true);
                setMirrorMessage("Scanning local Wi-Fi for Android Wireless Debugging (mDNS)...");
                try {
                  const list = await window.syncdesk.discoverAdbMdns();
                  setAdbMdnsList(list || []);
                  if (!list || list.length === 0) {
                    setMirrorMessage(
                      "No Wireless Debugging service found. On Android open Settings -> Developer options -> Wireless debugging -> Pair device with pairing code (your phone generates the IP:PORT & 6-digit code)."
                    );
                  } else {
                    const pairSvc = list.find((s) => s.type.includes("pairing"));
                    const connSvc = list.find((s) => s.type.includes("connect"));
                    if (pairSvc) setWirelessPairAddr(pairSvc.address);
                    if (connSvc) setWirelessConnAddr(connSvc.address);
                    setMirrorMessage(`Found ${list.length} Wireless ADB service(s).`);
                  }
                } finally {
                  setAdbBusy(false);
                }
              }}
            >
              Find Wireless ADB
            </button>
            <button
              type="button"
              className="btn"
              disabled={adbBusy}
              onClick={async () => {
                setAdbBusy(true);
                setMirrorMessage("Switching USB-connected phone to Wireless ADB (port 5555)...");
                try {
                  const res = await window.syncdesk.enableAdbTcpIp();
                  setMirrorMessage(
                    res.ok
                      ? `${res.stdout || "Enabled TCP/IP 5555"}. Now enter your Phone Wi-Fi IP:5555 in Connect below and unplug USB.`
                      : res.stderr || "Plug in USB with USB Debugging enabled first."
                  );
                } finally {
                  setAdbBusy(false);
                  refresh();
                }
              }}
            >
              USB &rarr; Wi-Fi ADB
            </button>
          </div>

          <p className="muted" style={{ marginTop: "0.65rem", fontSize: "0.8rem" }}>
            Wireless ADB Pairing Note: Android generates the IP:PORT &amp; 6-digit pairing code on
            your phone under <strong>Developer options &rarr; Wireless debugging &rarr; Pair device with pairing code</strong>.
          </p>

          {adbMdnsList.map((svc) => (
            <div className="list-item" key={`${svc.type}-${svc.address}`}>
              <span>
                {svc.type.includes("pairing") ? "Pair:" : "Connect:"} <code>{svc.address}</code>
              </span>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (svc.type.includes("pairing")) setWirelessPairAddr(svc.address);
                  else setWirelessConnAddr(svc.address);
                }}
              >
                Use
              </button>
            </div>
          ))}

          <div className="field-inline">
            <input
              placeholder="Phone Wireless Pair IP:PORT"
              value={wirelessPairAddr}
              onChange={(e) => setWirelessPairAddr(e.target.value)}
            />
            <input
              placeholder="Phone 6-digit code"
              value={wirelessPairCode}
              onChange={(e) => setWirelessPairCode(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              disabled={adbBusy}
              onClick={async () => {
                if (!wirelessPairAddr.trim() || !wirelessPairCode.trim()) {
                  setMirrorMessage(
                    "Enter BOTH the IP:PORT and 6-digit pairing code shown on your Android phone (Wireless debugging -> Pair device with pairing code)."
                  );
                  return;
                }
                setAdbBusy(true);
                setMirrorMessage(`Pairing ADB with ${wirelessPairAddr.trim()}...`);
                try {
                  const res = await window.syncdesk.pairAdbWireless(
                    wirelessPairAddr.trim(),
                    wirelessPairCode.trim()
                  );
                  setMirrorMessage(
                    res.ok ? res.stdout || "ADB Paired! Now click Connect below." : res.stderr || "ADB pair failed"
                  );
                } finally {
                  setAdbBusy(false);
                  refresh();
                }
              }}
            >
              Pair
            </button>
          </div>

          <div className="field-inline">
            <input
              placeholder="Phone Wireless ADB Connect IP:PORT"
              value={wirelessConnAddr}
              onChange={(e) => setWirelessConnAddr(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              disabled={adbBusy}
              onClick={async () => {
                if (!wirelessConnAddr.trim()) {
                  setMirrorMessage(
                    "Enter Phone Wireless Debugging IP:PORT (from Android Wireless debugging screen) or use USB cable."
                  );
                  return;
                }
                setAdbBusy(true);
                setMirrorMessage(`Connecting ADB to ${wirelessConnAddr.trim()}...`);
                try {
                  const res = await window.syncdesk.connectAdbWireless(wirelessConnAddr.trim());
                  setMirrorMessage(res.ok ? res.stdout : res.stderr || "ADB connect failed");
                } finally {
                  setAdbBusy(false);
                  refresh();
                }
              }}
            >
              {adbBusy ? "Working..." : "Connect"}
            </button>
          </div>

          {mirrorMessage && (
            <p className="muted" style={{ marginTop: "0.7rem", color: "#b7c2ff", fontSize: "0.86rem" }}>
              {mirrorMessage}
            </p>
          )}
        </section>

        {/* Two-Way File Sharing */}
        <section
          className="card"
          onDragOver={(e) => e.preventDefault()}
          onDrop={async (e) => {
            e.preventDefault();
            const paths = [...(e.dataTransfer?.files || [])]
              .map((f) => {
                try {
                  return window.syncdesk.getPathForFile?.(f) || f.path;
                } catch {
                  return f.path;
                }
              })
              .filter(Boolean);
            if (paths.length > 0) {
              const added = await window.syncdesk.shareFilePaths(paths);
              if (added?.length) {
                setFileMessage(
                  `Sent ${added.length} file(s) to Phone Inbox — tap Save on your phone Files tab.`
                );
                refresh();
              } else {
                setFileMessage("Only files (not folders) can be dropped to send.");
              }
            }
          }}
        >
          <h2>4. Two-Way File Transfer &amp; Receiver</h2>
          <p className="muted">
            Drag &amp; drop files here or pick files to send. Files received from your phone save to{" "}
            <code>{state.downloadDir || "Downloads/SyncDesk"}</code>.
          </p>
          <div className="row" style={{ marginTop: "0.75rem" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const queued = await window.syncdesk.pickAndShareFile();
                if (Array.isArray(queued) && queued.length > 0) {
                  setFileMessage(
                    `Ready on phone: ${queued.map((q) => q.fileName).join(", ")}`
                  );
                  refresh();
                }
              }}
            >
              Send Files to Phone
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => window.syncdesk.openDownloadsFolder()}
            >
              Open Downloads Folder
            </button>
          </div>
          {fileMessage && (
            <p className="muted" style={{ marginTop: "0.6rem", color: "#86efac", fontSize: "0.85rem" }}>
              {fileMessage}
            </p>
          )}

          {state.outgoingFiles.length > 0 && (
            <p className="muted" style={{ marginTop: "0.75rem", fontSize: "0.8rem" }}>
              <strong>Sent to Phone (Available on Mobile):</strong>
            </p>
          )}
          {state.outgoingFiles.map((file) => (
            <div className="list-item" key={file.id}>
              <span>
                &#128228; <strong>{file.fileName}</strong> ({formatBytes(file.size)})
              </span>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  await window.syncdesk.removeOutgoingFile(file.id);
                  refresh();
                }}
              >
                Remove
              </button>
            </div>
          ))}

          {state.transfers.length > 0 && (
            <p className="muted" style={{ marginTop: "0.75rem", fontSize: "0.8rem" }}>
              <strong>Transfer History &amp; Received Files:</strong>
            </p>
          )}
          {state.transfers.map((tr) => {
            const pct = tr.totalBytes ? Math.round((tr.transferredBytes / tr.totalBytes) * 100) : 0;
            return (
              <div className="list-item" key={tr.id}>
                <span>
                  {tr.direction === "mobile-to-laptop" ? "📥 " : "📤 "}
                  <strong>{tr.fileName}</strong> ({formatBytes(tr.transferredBytes)} /{" "}
                  {formatBytes(tr.totalBytes)}) —{" "}
                  <strong>{tr.status === "in_progress" ? `${pct}%` : tr.status}</strong>
                </span>
                {tr.status === "in_progress" && (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => window.syncdesk.cancelTransfer(tr.id)}
                  >
                    Cancel
                  </button>
                )}
                {tr.status === "completed" && tr.savedPath && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => window.syncdesk.openFilePath(tr.savedPath)}
                  >
                    Open File
                  </button>
                )}
              </div>
            );
          })}
        </section>

        {/* Paired Devices & Remote Input Status */}
        <section className="card">
          <h2>5. Authorized Devices &amp; Laptop Remote</h2>
          <p className="muted">
            Windows Input Bridge (Win32 SendInput):{" "}
            <strong>{state.remoteInputAvailable ? "Ready" : "Unavailable"}</strong>
          </p>
          {state.pairedDevices.length === 0 ? (
            <p className="muted" style={{ marginTop: "0.75rem" }}>
              No previously authorized devices yet.
            </p>
          ) : (
            state.pairedDevices.map((dev) => (
              <div className="list-item" key={dev.deviceId}>
                <span>
                  <strong>{dev.deviceName}</strong>
                </span>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => window.syncdesk.revokeDevice(dev.deviceId)}
                >
                  Revoke
                </button>
              </div>
            ))
          )}
        </section>
      </div>

      {/* Two-Way Approval Modal */}
      {pairingPrompt && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <p className="muted">NEARBY DEVICE DETECTED!</p>
            <h2>{pairingPrompt.deviceName}</h2>
            <p className="muted">
              Android smartphone found nearby. Verification Code:{" "}
              <strong>{pairingPrompt.verificationCode}</strong>
            </p>
            <div className="row" style={{ marginTop: "1rem" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handlePairingDecision(true)}
              >
                ACCEPT
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => handlePairingDecision(false)}
              >
                REJECT
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
