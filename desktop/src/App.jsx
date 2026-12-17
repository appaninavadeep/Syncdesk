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
  const [statusMessage, setStatusMessage] = useState("");

  async function refresh() {
    if (!window.syncdesk) return;
    const next = await window.syncdesk.getState();
    setState(next);
  }

  useEffect(() => {
    refresh();
    if (!window.syncdesk) return undefined;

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
        setStatusMessage(`Mirroring error: ${msg}`);
        refresh();
      }),
      window.syncdesk.onTransferUpdated(() => refresh()),
      window.syncdesk.onQueueUpdated(() => refresh())
    ];
    return () => unsubs.forEach((fn) => fn());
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
          <h2>1. Nearby Discovery &amp; QR Pairing</h2>
          <p className="muted">
            Broadcasting mDNS <code>_syncdesk._tcp</code> on WS :{state.ports.wsPort} &amp; Files :
            {state.ports.filePort}
          </p>
          <div className="qr-box">
            <img src={state.qr.dataUrl} alt="SyncDesk Android App QR pairing code" />
            <div>
              <p>
                <strong>1. Android App Pairing QR</strong>
              </p>
              <p>
                <strong>Host IP:</strong> {state.qr.payload.host}
              </p>
              <p>
                <strong>PIN:</strong> {state.qr.payload.pin}
              </p>
              <p className="muted">Scan inside the SyncDesk Android app (not a regular browser camera).</p>
            </div>
          </div>
          {state.qr.webQrDataUrl && (
            <div className="qr-box" style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
              <img src={state.qr.webQrDataUrl} alt="SyncDesk Mobile Web UI QR code" />
              <div>
                <p>
                  <strong>2. Phone Browser UI Preview QR</strong>
                </p>
                <p>
                  <code>{state.qr.webPreviewUrl}</code>
                </p>
                <p className="muted">Scan with your normal phone camera on the same Wi-Fi to inspect the web UI.</p>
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
              {state.tools.scrcpyInstalled ? "Installed" : "Not Found"}
            </p>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                await window.syncdesk.recheckTools();
                refresh();
              }}
            >
              Recheck Tools
            </button>
          </div>
          {(!state.tools.adbInstalled || !state.tools.scrcpyInstalled) && (
            <p className="muted" style={{ marginTop: "0.5rem", fontSize: "0.85rem" }}>
              To enable mirroring, extract <code>scrcpy</code> (which includes <code>adb.exe</code>)
              into <code>desktop\tools\scrcpy\</code> or add it to Windows PATH, then click Recheck Tools.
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
              disabled={!state.tools.scrcpyInstalled || state.mirrorStatus.running}
              onClick={() =>
                window.syncdesk.startMirror({ zoomLevel, orientation, turnScreenOff })
              }
            >
              {state.mirrorStatus.running ? "Mirroring Running" : "Start Mirroring"}
            </button>
            {state.mirrorStatus.running && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => window.syncdesk.stopMirror()}
              >
                Stop Mirroring
              </button>
            )}
          </div>

          <div className="field-inline">
            <input
              placeholder="Wireless ADB Pair IP:PORT"
              value={wirelessPairAddr}
              onChange={(e) => setWirelessPairAddr(e.target.value)}
            />
            <input
              placeholder="6-digit code"
              value={wirelessPairCode}
              onChange={(e) => setWirelessPairCode(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              onClick={async () => {
                if (!wirelessPairAddr.trim() || !wirelessPairCode.trim()) {
                  setStatusMessage("Enter both Wireless ADB IP:PORT and 6-digit pairing code.");
                  return;
                }
                const res = await window.syncdesk.pairAdbWireless(
                  wirelessPairAddr.trim(),
                  wirelessPairCode.trim()
                );
                setStatusMessage(res.ok ? res.stdout : res.stderr || "ADB pair failed");
              }}
            >
              Pair
            </button>
          </div>

          <div className="field-inline">
            <input
              placeholder="Wireless ADB Connect IP:PORT"
              value={wirelessConnAddr}
              onChange={(e) => setWirelessConnAddr(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              onClick={async () => {
                if (!wirelessConnAddr.trim()) {
                  setStatusMessage("Enter Wireless ADB Connect IP:PORT first.");
                  return;
                }
                const res = await window.syncdesk.connectAdbWireless(wirelessConnAddr.trim());
                setStatusMessage(res.ok ? res.stdout : res.stderr || "ADB connect failed");
                refresh();
              }}
            >
              Connect
            </button>
          </div>
        </section>

        {/* Two-Way File Sharing */}
        <section className="card">
          <h2>4. Two-Way File Sharing</h2>
          <p className="muted">Queue files for your phone or monitor incoming transfers.</p>
          <div className="row" style={{ marginTop: "0.75rem" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.syncdesk.pickAndShareFile()}
            >
              Send File to Phone
            </button>
          </div>

          {state.outgoingFiles.map((file) => (
            <div className="list-item" key={file.id}>
              <span>
                Out: <strong>{file.fileName}</strong> ({formatBytes(file.size)})
              </span>
            </div>
          ))}

          {state.transfers.map((tr) => {
            const pct = tr.totalBytes ? Math.round((tr.transferredBytes / tr.totalBytes) * 100) : 0;
            return (
              <div className="list-item" key={tr.id}>
                <span>
                  {tr.fileName} ({formatBytes(tr.transferredBytes)} / {formatBytes(tr.totalBytes)}) —{" "}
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
