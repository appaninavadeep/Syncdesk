import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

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
  const initialParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const paramHost = initialParams?.get("host")?.trim();
  const paramWs = initialParams?.get("ws")?.trim();
  const paramFile = initialParams?.get("file")?.trim();
  const paramAuto = initialParams?.get("auto") === "1";

  const defaultHost =
    paramHost ||
    (typeof window !== "undefined" &&
    window.location.hostname &&
    !window.location.hostname.endsWith(".vercel.app")
      ? window.location.hostname
      : "");

  const isHttps =
    typeof window !== "undefined" && window.location.protocol === "https:";

  const [tab, setTab] = useState("connect"); // connect | remote | files | privacy
  const [host, setHost] = useState(defaultHost);
  const [wsPort, setWsPort] = useState(paramWs || "4545");
  const [filePort, setFilePort] = useState(paramFile || "4546");
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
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
  const scanCanvasRef = useRef(null);
  const photoInputRef = useRef(null);
  const lastTouchRef = useRef(null);
  const activeUploadRef = useRef(null);
  const connectTimerRef = useRef(null);
  const deviceIdRef = useRef(getOrCreateDeviceId());

  const getFileBaseUrl = (targetHost = host, targetPort = filePort) => {
    if (
      typeof window !== "undefined" &&
      window.location.port === "5173" &&
      targetHost === window.location.hostname
    ) {
      return `${window.location.origin}/syncdesk-files`;
    }
    return `http://${targetHost}:${targetPort}`;
  };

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
    if (paramAuto && paramHost && !isHttps) {
      connectToLaptop(paramHost, paramWs || "4545", paramFile || "4546");
    }
    return () => {
      stopCamera();
      if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openSocketCandidate = (urls, idx, cleanHost, targetWsPort) => {
    if (idx >= urls.length) {
      setConnecting(false);
      setConnected(false);
      setStatusText(
        `Could not reach ${cleanHost}:${targetWsPort}. Ensure SyncDesk Desktop is open on your laptop and both devices are on the same Wi-Fi.`
      );
      return;
    }

    const wsUrl = urls[idx];
    setStatusText(`Connecting via ${wsUrl}...`);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    let opened = false;
    if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
    connectTimerRef.current = window.setTimeout(() => {
      if (!opened && wsRef.current === ws) {
        ws.close();
        openSocketCandidate(urls, idx + 1, cleanHost, targetWsPort);
      }
    }, 3500);

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      opened = true;
      if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
      setConnecting(false);
      const token = getSavedToken(cleanHost);
      if (token) {
        setStatusText("Verifying saved laptop pairing...");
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
        setStatusText("Request sent — click ACCEPT on both devices!");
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
        setStatusText("Approval required — click ACCEPT on your laptop & phone");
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
        setTab("remote");
      } else if (msg.type === "auth:failed") {
        clearToken(cleanHost);
        setConnected(false);
        setStatusText("Saved pairing expired or revoked — tap Connect again to re-pair.");
      } else if (msg.type === "private:state" && msg.privateMode) {
        setPrivateMode(msg.privateMode);
      } else if (msg.type === "pong" && msg.ts) {
        setLatencyMs(Math.max(1, Date.now() - msg.ts));
      } else if (msg.type === "control:blocked") {
        setStatusText(msg.reason || "Remote control is paused in SyncDesk Private Mode.");
      } else if (msg.type === "error") {
        setStatusText(msg.error || "SyncDesk returned an error.");
      } else if (msg.type === "session:disconnect") {
        setConnected(false);
        setStatusText("Session disconnected.");
      }
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
      if (!opened) {
        openSocketCandidate(urls, idx + 1, cleanHost, targetWsPort);
      } else {
        setConnected(false);
        setConnecting(false);
      }
    };

    ws.onerror = () => {
      // Handled cleanly by onclose / timeout fallback
    };
  };

  const connectToLaptop = (targetHost = host, targetWsPort = wsPort, targetFilePort = filePort) => {
    const cleanHost = String(targetHost || "").trim();
    if (!cleanHost) {
      setStatusText("Enter your Windows laptop IP address first.");
      return;
    }

    if (isHttps) {
      setHost(cleanHost);
      setWsPort(String(targetWsPort));
      setFilePort(String(targetFilePort));
      setStatusText(
        `Browser security blocks local ws:// from HTTPS. Tap "Switch to Local Wi-Fi Mode" below to connect to ${cleanHost}.`
      );
      return;
    }

    if (wsRef.current) {
      const prev = wsRef.current;
      wsRef.current = null;
      prev.close();
    }
    setHost(cleanHost);
    setWsPort(String(targetWsPort));
    setFilePort(String(targetFilePort));
    setConnecting(true);

    const candidates = [];
    if (
      typeof window !== "undefined" &&
      window.location.port === "5173" &&
      cleanHost === window.location.hostname
    ) {
      candidates.push(`ws://${window.location.host}/syncdesk-ws`);
    }
    candidates.push(`ws://${cleanHost}:${targetWsPort}`);

    openSocketCandidate(candidates, 0, cleanHost, targetWsPort);
  };

  const handleQrPayload = (raw) => {
    const text = String(raw || "").trim();
    try {
      const parsed = JSON.parse(text);
      if (parsed.host) {
        stopCamera();
        setScannerNote(`Scanned laptop: ${parsed.deviceName || parsed.host}`);
        const wsP = String(parsed.wsPort || 4545);
        const fileP = String(parsed.filePort || 4546);
        if (isHttps) {
          window.location.href = `http://${parsed.host}:5173/mobile?host=${encodeURIComponent(parsed.host)}&ws=${wsP}&file=${fileP}&auto=1`;
          return true;
        }
        connectToLaptop(parsed.host, wsP, fileP);
        return true;
      }
    } catch {
      // Check URL format (Google Scanner / Smart Connect QR)
    }

    try {
      const url = new URL(text);
      const qHost = url.searchParams.get("host") || url.hostname;
      if (qHost) {
        stopCamera();
        const qWs = url.searchParams.get("ws") || "4545";
        const qFile = url.searchParams.get("file") || "4546";
        setScannerNote(`Scanned laptop: ${qHost}`);
        if (isHttps && url.protocol === "http:") {
          window.location.href = text;
          return true;
        }
        connectToLaptop(qHost, qWs, qFile);
        return true;
      }
    } catch {
      // Not a valid URL
    }

    setScannerNote("QR did not contain a SyncDesk pairing link or JSON.");
    return false;
  };

  const decodeSourceWithJsQr = (source, srcW, srcH, maxDim = 1024, isPhoto = false) => {
    if (!srcW || !srcH) return null;
    if (!scanCanvasRef.current) {
      scanCanvasRef.current = document.createElement("canvas");
    }
    const canvas = scanCanvasRef.current;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    // Try full image and a 65% center crop (plus high-contrast pass for laptop screen glare photos)
    const attempts = [
      { sx: 0, sy: 0, sw: srcW, sh: srcH, filter: "none" },
      {
        sx: Math.round(srcW * 0.175),
        sy: Math.round(srcH * 0.175),
        sw: Math.round(srcW * 0.65),
        sh: Math.round(srcH * 0.65),
        filter: "none"
      }
    ];
    if (isPhoto) {
      attempts.push({
        sx: Math.round(srcW * 0.15),
        sy: Math.round(srcH * 0.15),
        sw: Math.round(srcW * 0.7),
        sh: Math.round(srcH * 0.7),
        filter: "grayscale(1) contrast(1.85)"
      });
    }

    for (const crop of attempts) {
      const scale = Math.min(1, maxDim / Math.max(crop.sw, crop.sh));
      const dstW = Math.max(1, Math.round(crop.sw * scale));
      const dstH = Math.max(1, Math.round(crop.sh * scale));
      canvas.width = dstW;
      canvas.height = dstH;
      if ("filter" in ctx) ctx.filter = crop.filter;
      ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, dstW, dstH);
      if ("filter" in ctx) ctx.filter = "none";
      const imageData = ctx.getImageData(0, 0, dstW, dstH);
      const decoded = jsQR(imageData.data, dstW, dstH, { inversionAttempts: "attemptBoth" });
      if (decoded?.data) return decoded.data;
    }
    return null;
  };

  const startLiveScanner = async () => {
    setScannerNote("");
    if (!navigator.mediaDevices?.getUserMedia) {
      // Chrome blocks live getUserMedia on plain http://<LAN-IP>; open native camera photo capture directly
      setScannerNote(
        "Live camera stream is restricted on HTTP Wi-Fi — opening your phone camera to snap the QR instead..."
      );
      photoInputRef.current?.click();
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
        const detector =
          "BarcodeDetector" in window
            ? new window.BarcodeDetector({ formats: ["qr_code"] })
            : null;

        const scanLoop = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const vid = videoRef.current;
            if (vid.readyState >= 2 && vid.videoWidth > 0) {
              const jsQrText = decodeSourceWithJsQr(vid, vid.videoWidth, vid.videoHeight, 640, false);
              if (jsQrText && handleQrPayload(jsQrText)) return;
              if (detector) {
                const codes = await detector.detect(vid);
                if (codes.length > 0 && codes[0].rawValue && handleQrPayload(codes[0].rawValue)) {
                  return;
                }
              }
            }
          } catch {
            // Keep scanning
          }
          if (streamRef.current) window.setTimeout(() => window.requestAnimationFrame(scanLoop), 180);
        };
        window.requestAnimationFrame(scanLoop);
      }, 80);
    } catch {
      setScannerNote("Live camera permission blocked — opening native camera photo capture instead...");
      photoInputRef.current?.click();
    }
  };

  const handleCaptureQrPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScannerNote("Decoding QR from photo...");

    try {
      let decoded = null;
      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(file);
        decoded = decodeSourceWithJsQr(bitmap, bitmap.width, bitmap.height, 1024, true);
        if (!decoded && "BarcodeDetector" in window) {
          const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          const codes = await detector.detect(bitmap);
          decoded = codes[0]?.rawValue || null;
        }
        bitmap.close?.();
      } else {
        const imgUrl = URL.createObjectURL(file);
        try {
          const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = imgUrl;
          });
          decoded = decodeSourceWithJsQr(img, img.naturalWidth, img.naturalHeight, 1024, true);
        } finally {
          URL.revokeObjectURL(imgUrl);
        }
      }

      if (decoded) {
        handleQrPayload(decoded);
      } else {
        setScannerNote(
          "No SyncDesk QR detected in that photo. Move closer so the black-and-white QR fills the frame, or tap Connect to Laptop directly."
        );
      }
    } catch {
      setScannerNote("Could not decode QR photo. Try closer framing or Connect to Laptop directly.");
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
    xhr.open("POST", `${getFileBaseUrl()}/files/upload`);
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
      const res = await fetch(`${getFileBaseUrl()}/files/list`, {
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
      const res = await fetch(`${getFileBaseUrl()}/files/download/${file.id}`, {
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
                ref={photoInputRef}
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
            <label htmlFor="m-host">Windows Laptop IP (shown in SyncDesk Desktop QR box)</label>
            <input
              id="m-host"
              value={host}
              placeholder="e.g. 10.214.220.187"
              onChange={(e) => setHost(e.target.value)}
            />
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

          <button
            type="button"
            className="btn btn-primary"
            disabled={connecting}
            onClick={() => connectToLaptop()}
          >
            {connecting ? "Connecting to Laptop..." : "Connect to Laptop"}
          </button>

          <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
            Status: <strong>{statusText}</strong>
          </p>
          {isHttps && (
            <a
              href={`http://${host || "192.168.1.146"}:5173/mobile?host=${encodeURIComponent(
                host || "192.168.1.146"
              )}&ws=${encodeURIComponent(wsPort)}&file=${encodeURIComponent(filePort)}&auto=1`}
              className="btn btn-secondary"
            >
              Switch to Local Wi-Fi Mode (http://{host || "192.168.1.146"}:5173/mobile)
            </a>
          )}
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
                onKeyDown={(e) => {
                  if (e.key === "Enter" && keyboardDraft) {
                    e.preventDefault();
                    sendJson({ type: "remote:text", text: keyboardDraft });
                    setKeyboardDraft("");
                  }
                }}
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
