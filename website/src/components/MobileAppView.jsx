import { useEffect, useRef, useState } from "react";

function getOrCreateDeviceId() {
  try {
    const existing = window.localStorage.getItem("syncdesk-mobile-id");
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `mobile-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    window.localStorage.setItem("syncdesk-mobile-id", generated);
    return generated;
  } catch {
    return `mobile-${Date.now()}`;
  }
}

export default function MobileAppView({ onExitMobile }) {
  const defaultHost =
    typeof window !== "undefined" &&
    window.location.hostname &&
    !window.location.hostname.endsWith(".vercel.app")
      ? window.location.hostname
      : "192.168.1.146";

  const isHttps =
    typeof window !== "undefined" && window.location.protocol === "https:";

  const [tab, setTab] = useState("connect"); // connect | remote | files | privacy
  const [host, setHost] = useState(defaultHost);
  const [wsPort, setWsPort] = useState("4545");
  const [filePort, setFilePort] = useState("4546");
  const [connected, setConnected] = useState(false);
  const [statusText, setStatusText] = useState("Not connected to Windows Desktop");
  const [latencyMs, setLatencyMs] = useState(null);
  const [pairingPrompt, setPairingPrompt] = useState(null);
  const [privateMode, setPrivateMode] = useState({
    mirroringEnabled: false,
    remoteControlEnabled: true,
    fileSharingEnabled: true,
    paused: false
  });
  const [keyboardDraft, setKeyboardDraft] = useState("");
  const [transfers, setTransfers] = useState([]);
  const [desktopFiles, setDesktopFiles] = useState([]);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerNote, setScannerNote] = useState("");

  const wsRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const lastTouchRef = useRef(null);
  const activeUploadRef = useRef(null);
  const deviceIdRef = useRef(getOrCreateDeviceId());

  const getSavedToken = (targetHost) => {
    try {
      return window.localStorage.getItem(`syncdesk-token-${targetHost}`);
    } catch {
      return null;
    }
  };

  const saveToken = (targetHost, token) => {
    try {
      window.localStorage.setItem(`syncdesk-token-${targetHost}`, token);
    } catch {
      // Ignore storage errors
    }
  };

  const clearToken = (targetHost) => {
    try {
      window.localStorage.removeItem(`syncdesk-token-${targetHost}`);
    } catch {
      // Ignore
    }
  };

  const sendJson = (obj) => {
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(JSON.stringify(obj));
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      wsRef.current?.close();
    };
  }, []);

  const connectToLaptop = (targetHost = host, targetWsPort = wsPort, targetFilePort = filePort) => {
    const cleanHost = String(targetHost || "").trim();
    if (!cleanHost) {
      setStatusText("Enter your Windows laptop IP address first.");
      return;
    }

    if (isHttps) {
      setStatusText(
        `Browser blocks ws:// from HTTPS. Open http://${cleanHost}:5173/mobile (or http://localhost:5173/mobile over USB) to connect locally.`
      );
      return;
    }

    wsRef.current?.close();
    setHost(cleanHost);
    setWsPort(String(targetWsPort));
    setFilePort(String(targetFilePort));
    setStatusText(`Connecting to ${cleanHost}:${targetWsPort}...`);

    const ws = new WebSocket(`ws://${cleanHost}:${targetWsPort}`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      const token = getSavedToken(cleanHost);
      if (token) {
        ws.send(
          JSON.stringify({
            type: "auth:hello",
            deviceId: deviceIdRef.current,
            deviceName: "Mobile Web Companion",
            token
          })
        );
      } else {
        const code = String(Math.floor(100000 + Math.random() * 900000));
        ws.send(
          JSON.stringify({
            type: "pair:request",
            deviceId: deviceIdRef.current,
            deviceName: "Mobile Web Companion",
            verificationCode: code
          })
        );
      }
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === "pair:pending") {
        setStatusText("Approval required on both devices");
        setPairingPrompt({
          requestId: msg.requestId,
          verificationCode: msg.verificationCode
        });
      } else if (msg.type === "pair:approved") {
        if (msg.token) saveToken(cleanHost, msg.token);
        setPairingPrompt(null);
        setConnected(true);
        setStatusText(`Connected to ${cleanHost}`);
        if (msg.privateMode) setPrivateMode(msg.privateMode);
        sendJson({ type: "ping", ts: Date.now() });
        setTab("remote");
      } else if (msg.type === "pair:rejected") {
        setPairingPrompt(null);
        setConnected(false);
        setStatusText("Connection rejected on Windows laptop.");
      } else if (msg.type === "auth:ok") {
        setConnected(true);
        setStatusText(`Connected to ${cleanHost}`);
        if (msg.privateMode) setPrivateMode(msg.privateMode);
        sendJson({ type: "ping", ts: Date.now() });
      } else if (msg.type === "auth:failed") {
        clearToken(cleanHost);
        setConnected(false);
        setStatusText("Saved authorization revoked. Re-pair required.");
      } else if (msg.type === "private:state" && msg.privateMode) {
        setPrivateMode(msg.privateMode);
      } else if (msg.type === "pong" && msg.ts) {
        setLatencyMs(Math.max(1, Date.now() - msg.ts));
      } else if (msg.type === "session:disconnect") {
        setConnected(false);
        setStatusText("Session disconnected.");
      }
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      setConnected(false);
    };

    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      setConnected(false);
      setStatusText(
        `Could not reach ${cleanHost}:${targetWsPort}. Ensure SyncDesk Desktop is open and Windows Wi-Fi is Private.`
      );
    };
  };

  const handleQrPayload = (raw) => {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.host) {
        stopCamera();
        setScannerNote(`Scanned laptop: ${parsed.deviceName || parsed.host}`);
        connectToLaptop(
          parsed.host,
          String(parsed.wsPort || 4545),
          String(parsed.filePort || 4546)
        );
        return true;
      }
    } catch {
      // Not SyncDesk JSON
    }
    setScannerNote("QR did not contain a SyncDesk pairing payload.");
    return false;
  };

  const startLiveScanner = async () => {
    setScannerNote("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerNote(
        "Live camera stream requires localhost or HTTPS. Use 'Capture QR Photo' or Manual Connect below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }
      });
      streamRef.current = stream;
      setScannerOpen(true);

      window.setTimeout(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        if ("BarcodeDetector" in window) {
          const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          const scanLoop = async () => {
            if (!streamRef.current || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                if (handleQrPayload(codes[0].rawValue)) return;
              }
            } catch {
              // Keep scanning
            }
            if (streamRef.current) window.requestAnimationFrame(scanLoop);
          };
          window.requestAnimationFrame(scanLoop);
        } else {
          setScannerNote("BarcodeDetector unavailable in this browser. Use Manual IP connect below.");
        }
      }, 80);
    } catch {
      setScannerNote(
        "Camera permission blocked on HTTP Wi-Fi. Use 'Capture QR Photo' or Manual IP connect below."
      );
    }
  };

  const handleCaptureQrPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!("BarcodeDetector" in window)) {
      setScannerNote("QR photo decode requires Chrome on Android; use Manual IP connect below.");
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      const codes = await detector.detect(bitmap);
      if (codes.length > 0 && codes[0].rawValue) {
        handleQrPayload(codes[0].rawValue);
      } else {
        setScannerNote("No SyncDesk QR found in photo. Try closer framing or Manual IP.");
      }
    } catch {
      setScannerNote("Could not decode QR photo.");
    }
  };

  const handlePairingResponse = (accepted) => {
    if (!pairingPrompt) return;
    sendJson({
      type: "pair:mobile_decision",
      requestId: pairingPrompt.requestId,
      accepted
    });
    setPairingPrompt(null);
    if (!accepted) {
      setStatusText("Pairing rejected on mobile.");
      wsRef.current?.close();
    }
  };

  const handleUploadFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const token = getSavedToken(host);
    if (!token) {
      setStatusText("Pair and approve the laptop connection first.");
      return;
    }

    const id = `${Date.now()}`;
    setTransfers((prev) => [
      { id, fileName: file.name, total: file.size, sent: 0, status: "in_progress" },
      ...prev
    ]);

    const xhr = new XMLHttpRequest();
    activeUploadRef.current = { id, xhr };
    xhr.open("POST", `http://${host}:${filePort}/files/upload`);
    xhr.setRequestHeader("x-syncdesk-device-id", deviceIdRef.current);
    xhr.setRequestHeader("x-syncdesk-token", token);
    xhr.setRequestHeader("x-file-name", file.name);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setTransfers((prev) =>
          prev.map((t) => (t.id === id ? { ...t, sent: ev.loaded, total: ev.total } : t))
        );
      }
    };

    xhr.onload = () => {
      const ok = xhr.status >= 200 && xhr.status < 300;
      setTransfers((prev) =>
        prev.map((t) => (t.id === id ? { ...t, status: ok ? "completed" : "failed" } : t))
      );
      activeUploadRef.current = null;
    };

    xhr.onerror = () => {
      setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status: "failed" } : t)));
      activeUploadRef.current = null;
    };

    xhr.onabort = () => {
      setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status: "cancelled" } : t)));
      activeUploadRef.current = null;
    };

    xhr.send(file);
  };

  const refreshDesktopQueue = async () => {
    const token = getSavedToken(host);
    if (!token) {
      setStatusText("Connect and pair first to fetch laptop files.");
      return;
    }
    try {
      const res = await fetch(`http://${host}:${filePort}/files/list`, {
        headers: {
          "x-syncdesk-device-id": deviceIdRef.current,
          "x-syncdesk-token": token
        }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDesktopFiles(data.files || []);
    } catch (err) {
      setStatusText(`Could not list laptop files: ${err.message}`);
    }
  };

  const downloadLaptopFile = async (file) => {
    const token = getSavedToken(host);
    if (!token) {
      setStatusText("Connect and pair first to download laptop files.");
      return;
    }
    try {
      const res = await fetch(`http://${host}:${filePort}/files/download/${file.id}`, {
        headers: {
          "x-syncdesk-device-id": deviceIdRef.current,
          "x-syncdesk-token": token
        }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = file.fileName || "syncdesk-file";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);
    } catch (err) {
      setStatusText(`Download failed: ${err.message}`);
    }
  };

  return (
    <main className="mobile-app-shell container">
      <header className="mobile-app-header">
        <div>
          <p className="eyebrow" style={{ marginBottom: "0.2rem" }}>
            SYNCDESK MOBILE COMPANION
          </p>
          <p className="muted" style={{ fontSize: "0.85rem" }}>
            {connected ? `✓ ${statusText}${latencyMs ? ` (${latencyMs} ms)` : ""}` : statusText}
          </p>
        </div>

        <div className="cta-row">
          {connected && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                sendJson({ type: "session:disconnect" });
                wsRef.current?.close();
                setConnected(false);
              }}
            >
              Disconnect
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onExitMobile}>
            Back to Website
          </button>
        </div>
      </header>

      {isHttps && (
        <div className="card" style={{ marginBottom: "1rem", borderColor: "#ef4444" }}>
          <p style={{ margin: 0 }}>
            <strong>HTTPS Security Notice:</strong> Live laptop WebSocket connections run over local
            HTTP (`ws://`). To connect directly to your Windows laptop, open{" "}
            <a href={`http://${defaultHost}:5173/mobile`} style={{ color: "#9b6cff" }}>
              http://{defaultHost}:5173/mobile
            </a>{" "}
            on Wi-Fi or <strong>http://localhost:5173/mobile</strong> over USB (with{" "}
            <code>adb reverse tcp:5173 tcp:5173</code>).
          </p>
        </div>
      )}

      <div className="mobile-tab-bar" role="tablist" aria-label="Mobile companion tabs">
        {[
          ["connect", "Connect & Scan"],
          ["remote", "Remote"],
          ["files", "Files"],
          ["privacy", "Private Mode"]
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tab-btn ${tab === id ? "is-active" : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "connect" && (
        <section className="card" style={{ display: "grid", gap: "1rem" }}>
          <h2>Scan Desktop QR or Connect via Wi-Fi IP</h2>

          <div className="cta-row">
            <button type="button" className="btn btn-primary" onClick={startLiveScanner}>
              {scannerOpen ? "Scanning..." : "Scan QR with Camera"}
            </button>
            <label className="btn btn-secondary" style={{ cursor: "pointer" }}>
              Capture QR Photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={handleCaptureQrPhoto}
              />
            </label>
          </div>

          {scannerOpen && (
            <div style={{ display: "grid", gap: "0.5rem" }}>
              <video
                ref={videoRef}
                playsInline
                muted
                style={{ width: "100%", maxHeight: "260px", borderRadius: "12px", background: "#000" }}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={stopCamera}>
                Close Camera
              </button>
            </div>
          )}

          {scannerNote && <p className="muted">{scannerNote}</p>}

          <div className="field">
            <label htmlFor="m-host">Windows Laptop IP</label>
            <input id="m-host" value={host} onChange={(e) => setHost(e.target.value)} />
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="m-ws">WebSocket Port</label>
              <input id="m-ws" value={wsPort} onChange={(e) => setWsPort(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="m-file">File Port</label>
              <input id="m-file" value={filePort} onChange={(e) => setFilePort(e.target.value)} />
            </div>
          </div>

          <button type="button" className="btn btn-primary" onClick={() => connectToLaptop()}>
            Connect to Laptop
          </button>
        </section>
      )}

      {tab === "remote" && (
        <section className="card" style={{ display: "grid", gap: "0.9rem" }}>
          <h2>Wireless Touchpad &amp; Laptop Controller</h2>
          <div
            className="touchpad-surface"
            onPointerDown={(e) => {
              lastTouchRef.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              if (!lastTouchRef.current || e.buttons === 0 && e.pointerType === "mouse") return;
              const dx = Math.round((e.clientX - lastTouchRef.current.x) * 1.5);
              const dy = Math.round((e.clientY - lastTouchRef.current.y) * 1.5);
              lastTouchRef.current = { x: e.clientX, y: e.clientY };
              if (dx !== 0 || dy !== 0) {
                sendJson({ type: "remote:mouse_move", dx, dy });
              }
            }}
            onPointerUp={() => {
              lastTouchRef.current = null;
            }}
          >
            Slide finger here for Wireless Mouse / Touchpad
          </div>

          <div className="cta-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:mouse_click", button: "left" })}
            >
              Left Click
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:mouse_click", button: "right" })}
            >
              Right Click
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:scroll", deltaY: 2 })}
            >
              Scroll &uarr;
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:scroll", deltaY: -2 })}
            >
              Scroll &darr;
            </button>
          </div>

          <div className="field">
            <label htmlFor="m-kbd">Wireless Keyboard Input</label>
            <div className="cta-row">
              <input
                id="m-kbd"
                value={keyboardDraft}
                onChange={(e) => setKeyboardDraft(e.target.value)}
                placeholder="Type text to send to Windows..."
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (keyboardDraft) sendJson({ type: "remote:text", text: keyboardDraft });
                  setKeyboardDraft("");
                }}
              >
                Send
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => sendJson({ type: "remote:key", key: "BACKSPACE" })}
              >
                Backspace
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => sendJson({ type: "remote:key", key: "ENTER" })}
              >
                Enter
              </button>
            </div>
          </div>

          <div className="cta-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:key", key: "MEDIA_PREV" })}
            >
              Prev
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:key", key: "MEDIA_PLAY_PAUSE" })}
            >
              Play / Pause
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:key", key: "MEDIA_NEXT" })}
            >
              Next
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:key", key: "VOLUME_DOWN" })}
            >
              Vol -
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:key", key: "VOLUME_UP" })}
            >
              Vol +
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sendJson({ type: "remote:shortcut", keys: ["ALT", "TAB"] })}
            >
              Alt + Tab
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => sendJson({ type: "remote:lock" })}
            >
              Lock Laptop
            </button>
          </div>
        </section>
      )}

      {tab === "files" && (
        <section className="card" style={{ display: "grid", gap: "1rem" }}>
          <h2>Two-Way Local File Sharing</h2>
          <div className="cta-row">
            <label className="btn btn-primary" style={{ cursor: "pointer" }}>
              Send File to Laptop
              <input type="file" hidden onChange={handleUploadFile} />
            </label>
            <button type="button" className="btn btn-secondary" onClick={refreshDesktopQueue}>
              Check Laptop Queue
            </button>
          </div>

          {desktopFiles.map((f) => (
            <div key={f.id} className="mini-stat" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>
                {f.fileName} ({f.size} B)
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => downloadLaptopFile(f)}
              >
                Download
              </button>
            </div>
          ))}

          {transfers.map((tr) => {
            const pct = tr.total ? Math.round((tr.sent / tr.total) * 100) : 0;
            return (
              <div key={tr.id} className="mini-stat" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>
                  {tr.fileName} — {tr.status === "in_progress" ? `${pct}%` : tr.status}
                </span>
                {tr.status === "in_progress" && activeUploadRef.current?.id === tr.id && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => activeUploadRef.current?.xhr.abort()}
                  >
                    Cancel
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      {tab === "privacy" && (
        <section className="card" style={{ display: "grid", gap: "0.85rem" }}>
          <h2>SyncDesk Private Mode</h2>
          {[
            ["mirroringEnabled", "Allow Screen Mirroring"],
            ["remoteControlEnabled", "Allow Remote Control"],
            ["fileSharingEnabled", "Allow File Sharing"],
            ["paused", "Pause All Sharing"]
          ].map(([key, label]) => (
            <label
              key={key}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
            >
              <span>{label}</span>
              <input
                type="checkbox"
                checked={Boolean(privateMode[key])}
                onChange={(e) => {
                  const next = { ...privateMode, [key]: e.target.checked };
                  setPrivateMode(next);
                  sendJson({ type: "private:update", privateMode: next });
                }}
              />
            </label>
          ))}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              clearToken(host);
              wsRef.current?.close();
              setConnected(false);
              setStatusText("Saved authorization cleared.");
            }}
          >
            Forget Saved Laptop
          </button>
        </section>
      )}

      {pairingPrompt && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="card modal-dialog-card">
            <p className="eyebrow">TWO-WAY PERMISSION CHECK</p>
            <h2>Windows laptop detected!</h2>
            <p className="muted">
              Verification code: <strong>{pairingPrompt.verificationCode}</strong>. Accept on both
              devices to connect.
            </p>
            <div className="cta-row" style={{ marginTop: "1rem" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handlePairingResponse(true)}
              >
                ACCEPT
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handlePairingResponse(false)}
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
