import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import MobileKeyboard60 from "./MobileKeyboard60";

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function getFileIcon(name = "") {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (["jpg", "jpeg", "png", "gif", "webp", "heic"].includes(ext)) return "🖼️";
  if (["mp4", "mkv", "mov", "avi", "webm"].includes(ext)) return "🎬";
  if (["mp3", "wav", "flac", "aac", "m4a"].includes(ext)) return "🎵";
  if (["pdf", "doc", "docx", "txt", "xlsx", "pptx"].includes(ext)) return "📄";
  if (["zip", "rar", "7z", "apk", "exe"].includes(ext)) return "📦";
  return "📁";
}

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
  const [remoteView, setRemoteView] = useState("both"); // both | keyboard | touchpad
  const [cursorSpeed, setCursorSpeed] = useState(2.4);
  const [transfers, setTransfers] = useState([]);
  const [desktopFiles, setDesktopFiles] = useState([]);
  const [fileFilter, setFileFilter] = useState("all"); // all | media | docs
  const [filesLoading, setFilesLoading] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerNote, setScannerNote] = useState("");

  const wsRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanCanvasRef = useRef(null);
  const photoInputRef = useRef(null);
  const lastTouchRef = useRef(null);
  const touchAccumRef = useRef({ x: 0, y: 0 });
  const activePointersRef = useRef(new Set());
  const tapTrackRef = useRef(null);
  const activeUploadsRef = useRef(new Map());
  const connectTimerRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const isConnectingRef = useRef(false);
  const manualDisconnectRef = useRef(false);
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
      return true;
    }
    if (
      !manualDisconnectRef.current &&
      !isConnectingRef.current &&
      host &&
      getSavedToken(host) &&
      !isHttps
    ) {
      connectToLaptop(host, wsPort, filePort, true);
    }
    return false;
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  useEffect(() => {
    manualDisconnectRef.current = false;
    if (paramAuto && paramHost && !isHttps) {
      connectToLaptop(paramHost, paramWs || "4545", paramFile || "4546");
    }

    const handleResume = () => {
      if (
        document.visibilityState === "visible" &&
        !manualDisconnectRef.current &&
        !isHttps &&
        host &&
        getSavedToken(host) &&
        (!wsRef.current || wsRef.current.readyState !== 1)
      ) {
        reconnectAttemptRef.current = 0;
        connectToLaptop(host, wsPort, filePort, true);
      }
    };
    window.addEventListener("online", handleResume);
    document.addEventListener("visibilitychange", handleResume);

    return () => {
      manualDisconnectRef.current = true;
      window.removeEventListener("online", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
      stopCamera();
      if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scheduleReconnect = (cleanHost, targetWsPort, targetFilePort) => {
    if (manualDisconnectRef.current || !getSavedToken(cleanHost) || isHttps) return;
    if (reconnectAttemptRef.current >= 12) {
      setStatusText("Connection paused — tap Reconnect to resume.");
      return;
    }
    const delayMs = Math.min(6000, 1200 + reconnectAttemptRef.current * 800);
    reconnectAttemptRef.current += 1;
    setStatusText(`Reconnecting to ${cleanHost}...`);
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = window.setTimeout(() => {
      connectToLaptop(cleanHost, targetWsPort, targetFilePort, true);
    }, delayMs);
  };

  const openSocketCandidate = (urls, idx, cleanHost, targetWsPort, targetFilePort, silentReconnect) => {
    if (idx >= urls.length) {
      isConnectingRef.current = false;
      setConnecting(false);
      setConnected(false);
      if (!manualDisconnectRef.current && getSavedToken(cleanHost)) {
        scheduleReconnect(cleanHost, targetWsPort, targetFilePort);
      } else {
        setStatusText(
          `Could not reach ${cleanHost}:${targetWsPort}. Ensure SyncDesk Desktop is open on your laptop and both devices are on the same Wi-Fi.`
        );
      }
      return;
    }

    const wsUrl = urls[idx];
    if (!silentReconnect) setStatusText(`Connecting via ${wsUrl}...`);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    let opened = false;
    if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
    connectTimerRef.current = window.setTimeout(() => {
      if (!opened && wsRef.current === ws) {
        ws.close();
        openSocketCandidate(urls, idx + 1, cleanHost, targetWsPort, targetFilePort, silentReconnect);
      }
    }, 3500);

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      opened = true;
      isConnectingRef.current = false;
      reconnectAttemptRef.current = 0;
      if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      setConnecting(false);
      const token = getSavedToken(cleanHost);
      if (token) {
        if (!silentReconnect) setStatusText("Verifying saved laptop pairing...");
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
        manualDisconnectRef.current = false;
        setPairingPrompt(null);
        setConnected(true);
        setStatusText(`Connected to ${cleanHost}`);
        if (msg.privateMode) setPrivateMode(msg.privateMode);
        sendJson({ type: "ping", ts: Date.now() });
        setTab("remote");
      } else if (msg.type === "pair:rejected") {
        manualDisconnectRef.current = true;
        setPairingPrompt(null);
        setConnected(false);
        setStatusText("Connection rejected on Windows laptop.");
      } else if (msg.type === "auth:ok") {
        manualDisconnectRef.current = false;
        setConnected(true);
        setStatusText(`Connected to ${cleanHost}`);
        if (msg.privateMode) setPrivateMode(msg.privateMode);
        sendJson({ type: "ping", ts: Date.now() });
        if (!silentReconnect) setTab("remote");
      } else if (msg.type === "auth:failed") {
        clearToken(cleanHost);
        setConnected(false);
        // Re-initiate clean two-way pairing instead of stranding mobile with an error
        setStatusText("Saved pairing reset — requesting fresh approval...");
        connectToLaptop(cleanHost, targetWsPort, targetFilePort, false);
      } else if (msg.type === "private:state" && msg.privateMode) {
        setPrivateMode(msg.privateMode);
      } else if (msg.type === "files:queue" && Array.isArray(msg.files)) {
        setDesktopFiles(msg.files);
      } else if (msg.type === "pong" && msg.ts) {
        setLatencyMs(Math.max(1, Date.now() - msg.ts));
      } else if (msg.type === "control:blocked") {
        setStatusText(msg.reason || "Remote control is paused in SyncDesk Private Mode.");
      } else if (msg.type === "error") {
        setStatusText(msg.error || "SyncDesk returned an error.");
      } else if (msg.type === "session:disconnect") {
        manualDisconnectRef.current = true;
        setConnected(false);
        setStatusText("Session disconnected.");
      }
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
      if (!opened) {
        openSocketCandidate(urls, idx + 1, cleanHost, targetWsPort, targetFilePort, silentReconnect);
      } else {
        isConnectingRef.current = false;
        setConnected(false);
        setConnecting(false);
        if (!manualDisconnectRef.current && getSavedToken(cleanHost)) {
          scheduleReconnect(cleanHost, targetWsPort, targetFilePort);
        }
      }
    };

    ws.onerror = () => {
      // Handled cleanly by onclose / timeout fallback
    };
  };

  const connectToLaptop = (
    targetHost = host,
    targetWsPort = wsPort,
    targetFilePort = filePort,
    silentReconnect = false
  ) => {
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

    if (!silentReconnect) {
      manualDisconnectRef.current = false;
      reconnectAttemptRef.current = 0;
    }
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);

    if (wsRef.current) {
      const prev = wsRef.current;
      wsRef.current = null;
      prev.close();
    }
    isConnectingRef.current = true;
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

    openSocketCandidate(candidates, 0, cleanHost, targetWsPort, targetFilePort, silentReconnect);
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
      // Check plain IPv4 QR fallback
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(text)) {
        stopCamera();
        setScannerNote(`Scanned laptop IP: ${text}`);
        connectToLaptop(text, wsPort, filePort);
        return true;
      }
    }

    setScannerNote("QR did not contain a SyncDesk pairing link or JSON.");
    return false;
  };

  const decodeSourceWithJsQr = (source, srcW, srcH, maxDim = 1280, isPhoto = false) => {
    if (!srcW || !srcH) return null;
    if (!scanCanvasRef.current) {
      scanCanvasRef.current = document.createElement("canvas");
    }
    const canvas = scanCanvasRef.current;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    // Try full image, center 65% crop, left-half crop (when laptop screen shows QR + text side-by-side), and contrast pass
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
      attempts.push(
        {
          sx: 0,
          sy: Math.round(srcH * 0.1),
          sw: Math.round(srcW * 0.65),
          sh: Math.round(srcH * 0.8),
          filter: "none"
        },
        {
          sx: Math.round(srcW * 0.12),
          sy: Math.round(srcH * 0.12),
          sw: Math.round(srcW * 0.76),
          sh: Math.round(srcH * 0.76),
          filter: "grayscale(1) contrast(2)"
        }
      );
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

  useEffect(() => {
    if (!scannerOpen || !streamRef.current) return undefined;
    let cancelled = false;
    let timerId = null;
    let rafId = null;

    const vid = videoRef.current;
    if (vid) {
      vid.srcObject = streamRef.current;
      vid.play().catch(() => {});
    }

    const detector =
      "BarcodeDetector" in window
        ? new window.BarcodeDetector({ formats: ["qr_code"] })
        : null;

    const scanLoop = async () => {
      if (cancelled || !streamRef.current || !videoRef.current) return;
      const el = videoRef.current;
      try {
        if (el.readyState >= 2 && el.videoWidth > 0) {
          if (detector) {
            const codes = await detector.detect(el);
            if (codes.length > 0 && codes[0].rawValue && handleQrPayload(codes[0].rawValue)) {
              return;
            }
          }
          const jsQrText = decodeSourceWithJsQr(el, el.videoWidth, el.videoHeight, 640, false);
          if (jsQrText && handleQrPayload(jsQrText)) return;
        }
      } catch {
        // Keep scanning frames
      }
      if (!cancelled && streamRef.current) {
        timerId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(scanLoop);
        }, 160);
      }
    };

    rafId = window.requestAnimationFrame(scanLoop);
    return () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerOpen]);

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
        video: { facingMode: { ideal: "environment" } }
      });
      streamRef.current = stream;
      setScannerOpen(true);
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
        if ("BarcodeDetector" in window) {
          const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          const codes = await detector.detect(bitmap).catch(() => []);
          decoded = codes[0]?.rawValue || null;
        }
        if (!decoded) {
          decoded = decodeSourceWithJsQr(bitmap, bitmap.width, bitmap.height, 1280, true);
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
          decoded = decodeSourceWithJsQr(img, img.naturalWidth, img.naturalHeight, 1280, true);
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

  const uploadFiles = (fileList) => {
    const picked = [...(fileList || [])];
    if (picked.length === 0) return;
    const token = getSavedToken(host);
    if (!token) {
      setStatusText("Pair and approve the laptop connection first.");
      return;
    }

    for (const file of picked) {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`;
      setTransfers((prev) => [
        { id, fileName: file.name, total: file.size, sent: 0, status: "in_progress" },
        ...prev
      ]);

      const xhr = new XMLHttpRequest();
      activeUploadsRef.current.set(id, xhr);
      xhr.open("POST", `${getFileBaseUrl()}/files/upload`);
      xhr.setRequestHeader("x-syncdesk-device-id", deviceIdRef.current);
      xhr.setRequestHeader("x-syncdesk-token", token);
      xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          setTransfers((prev) =>
            prev.map((t) => (t.id === id ? { ...t, sent: ev.loaded, total: ev.total } : t))
          );
        }
      };

      xhr.onload = () => {
        const ok = xhr.status >= 200 && xhr.status < 300;
        if (!ok) {
          try {
            const errJson = JSON.parse(xhr.responseText || "{}");
            if (errJson.error) setStatusText(errJson.error);
          } catch {
            // Keep default failed badge
          }
        }
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === id
              ? { ...t, sent: ok ? t.total : t.sent, status: ok ? "completed" : "failed" }
              : t
          )
        );
        activeUploadsRef.current.delete(id);
      };

      xhr.onerror = () => {
        setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status: "failed" } : t)));
        activeUploadsRef.current.delete(id);
      };

      xhr.onabort = () => {
        setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status: "cancelled" } : t)));
        activeUploadsRef.current.delete(id);
      };

      xhr.send(file);
    }
  };

  const handleUploadFile = (e) => {
    uploadFiles(e.target.files);
    e.target.value = "";
  };

  const refreshDesktopQueue = async () => {
    const token = getSavedToken(host);
    if (!token) {
      return;
    }
    setFilesLoading(true);
    try {
      const res = await fetch(`${getFileBaseUrl()}/files/list`, {
        headers: {
          "x-syncdesk-device-id": deviceIdRef.current,
          "x-syncdesk-token": token
        }
      });
      if (res.status === 401) {
        clearToken(host);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDesktopFiles(data.files || []);
    } catch (err) {
      setStatusText(`Could not list laptop files: ${err.message}`);
    } finally {
      setFilesLoading(false);
    }
  };

  useEffect(() => {
    if (!connected) return undefined;
    const pingId = window.setInterval(() => {
      sendJson({ type: "ping", ts: Date.now() });
    }, 12000);
    return () => window.clearInterval(pingId);
  }, [connected]);

  useEffect(() => {
    if (!connected || tab !== "files") return undefined;
    refreshDesktopQueue();
    const id = window.setInterval(refreshDesktopQueue, 4000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, tab]);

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
          {connected ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                manualDisconnectRef.current = true;
                if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
                sendJson({ type: "session:disconnect" });
                wsRef.current?.close();
                setConnected(false);
                setStatusText("Disconnected.");
              }}
            >
              Disconnect
            </button>
          ) : (
            host &&
            getSavedToken(host) && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => connectToLaptop(host, wsPort, filePort, false)}
              >
                Reconnect
              </button>
            )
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
                autoPlay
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
        <section className="card" style={{ display: "grid", gap: "0.95rem" }}>
          <div className="mobile-section-head">
            <h2 style={{ margin: 0 }}>Wireless 60% Keyboard &amp; Touchpad</h2>
            <div className="remote-view-switch" role="group" aria-label="Remote layout view">
              {[
                ["both", "All"],
                ["keyboard", "Keyboard"],
                ["touchpad", "Touchpad"]
              ].map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  className={`tab-btn btn-sm ${remoteView === id ? "is-active" : ""}`}
                  aria-selected={remoteView === id}
                  onClick={() => setRemoteView(id)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {(remoteView === "both" || remoteView === "keyboard") && (
            <MobileKeyboard60 onSend={sendJson} />
          )}

          {(remoteView === "both" || remoteView === "touchpad") && (
            <>
              <div className="mobile-section-head">
                <span className="muted" style={{ fontSize: "0.82rem" }}>
                  Cursor Speed: <strong>{cursorSpeed}x</strong>
                </span>
                <div className="remote-view-switch" role="group" aria-label="Cursor speed">
                  {[
                    [1.8, "1.8x"],
                    [2.4, "2.4x"],
                    [3.2, "3.2x"]
                  ].map(([spd, lbl]) => (
                    <button
                      key={spd}
                      type="button"
                      className={`tab-btn btn-sm ${cursorSpeed === spd ? "is-active" : ""}`}
                      aria-selected={cursorSpeed === spd}
                      onClick={() => setCursorSpeed(spd)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className="touchpad-surface"
                onPointerDown={(e) => {
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore unsupported capture
                  }
                  activePointersRef.current.add(e.pointerId);
                  if (activePointersRef.current.size === 1) {
                    lastTouchRef.current = { x: e.clientX, y: e.clientY };
                    touchAccumRef.current = { x: 0, y: 0 };
                    tapTrackRef.current = {
                      x: e.clientX,
                      y: e.clientY,
                      time: Date.now(),
                      moved: false,
                      maxPointers: 1
                    };
                  } else if (tapTrackRef.current) {
                    tapTrackRef.current.maxPointers = Math.max(
                      tapTrackRef.current.maxPointers,
                      activePointersRef.current.size
                    );
                  }
                }}
                onPointerMove={(e) => {
                  if (!lastTouchRef.current || (e.buttons === 0 && e.pointerType === "mouse")) return;
                  if (
                    tapTrackRef.current &&
                    Math.hypot(e.clientX - tapTrackRef.current.x, e.clientY - tapTrackRef.current.y) > 8
                  ) {
                    tapTrackRef.current.moved = true;
                  }
                  if (activePointersRef.current.size > 1) return;
                  touchAccumRef.current.x += (e.clientX - lastTouchRef.current.x) * cursorSpeed;
                  touchAccumRef.current.y += (e.clientY - lastTouchRef.current.y) * cursorSpeed;
                  lastTouchRef.current = { x: e.clientX, y: e.clientY };
                  const dx = Math.trunc(touchAccumRef.current.x);
                  const dy = Math.trunc(touchAccumRef.current.y);
                  if (dx !== 0 || dy !== 0) {
                    touchAccumRef.current.x -= dx;
                    touchAccumRef.current.y -= dy;
                    sendJson({ type: "remote:mouse_move", dx, dy });
                  }
                }}
                onPointerUp={(e) => {
                  try {
                    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                  } catch {
                    // Ignore
                  }
                  activePointersRef.current.delete(e.pointerId);
                  if (activePointersRef.current.size === 0) {
                    const tap = tapTrackRef.current;
                    if (tap && !tap.moved && Date.now() - tap.time < 280) {
                      sendJson({
                        type: "remote:mouse_click",
                        button: tap.maxPointers >= 2 ? "right" : "left"
                      });
                    }
                    lastTouchRef.current = null;
                    touchAccumRef.current = { x: 0, y: 0 };
                    tapTrackRef.current = null;
                  }
                }}
                onPointerCancel={(e) => {
                  activePointersRef.current.delete(e.pointerId);
                  if (activePointersRef.current.size === 0) {
                    lastTouchRef.current = null;
                    touchAccumRef.current = { x: 0, y: 0 };
                    tapTrackRef.current = null;
                  }
                }}
              >
                Slide to move &bull; Tap = Left Click &bull; 2-Finger Tap = Right Click ({cursorSpeed}x)
              </div>

              <div className="cta-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => sendJson({ type: "remote:mouse_click", button: "left" })}
                >
                  Left Click
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => sendJson({ type: "remote:mouse_click", button: "right" })}
                >
                  Right Click
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => sendJson({ type: "remote:scroll", deltaY: 2 })}
                >
                  Scroll &uarr;
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => sendJson({ type: "remote:scroll", deltaY: -2 })}
                >
                  Scroll &darr;
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => sendJson({ type: "remote:key", key: "VOLUME_DOWN" })}
                >
                  Vol -
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => sendJson({ type: "remote:key", key: "VOLUME_UP" })}
                >
                  Vol +
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => sendJson({ type: "remote:key", key: "MEDIA_PLAY_PAUSE" })}
                >
                  Play / Pause
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => sendJson({ type: "remote:lock" })}
                >
                  Lock PC
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {tab === "files" && (
        <div className="files-stack">
          {/* Sender Card: Mobile -> Windows Laptop */}
          <section className="card files-panel">
            <div className="mobile-section-head">
              <div>
                <p className="eyebrow" style={{ marginBottom: "0.2rem" }}>
                  SEND TO WINDOWS LAPTOP
                </p>
                <h2 style={{ margin: 0 }}>Mobile &rarr; Laptop Sender</h2>
              </div>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Saved to <code>Downloads\SyncDesk</code>
              </span>
            </div>

            <label className="file-drop-zone">
              <span className="file-drop-icon" aria-hidden="true">
                &#128228;
              </span>
              <strong>Tap to Pick Files, Photos, Videos, or Docs</strong>
              <span className="muted" style={{ fontSize: "0.84rem" }}>
                Select 1 or multiple files at once for instant Wi-Fi transfer
              </span>
              <input type="file" multiple hidden onChange={handleUploadFile} />
            </label>

            <div className="cta-row">
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                &#128444;&#65039; Photos &amp; Videos
                <input type="file" accept="image/*,video/*" multiple hidden onChange={handleUploadFile} />
              </label>
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                &#128196; Documents &amp; APK
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.xlsx,.pptx,.zip,.apk"
                  multiple
                  hidden
                  onChange={handleUploadFile}
                />
              </label>
              {transfers.some((t) => t.status !== "in_progress") && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setTransfers((prev) => prev.filter((t) => t.status === "in_progress"))
                  }
                >
                  Clear History
                </button>
              )}
            </div>

            {transfers.length > 0 && (
              <div className="transfer-list">
                {transfers.map((tr) => {
                  const pct = tr.total ? Math.round((tr.sent / tr.total) * 100) : 0;
                  return (
                    <div key={tr.id} className="transfer-item">
                      <div className="transfer-row-top">
                        <span>
                          {getFileIcon(tr.fileName)} <strong>{tr.fileName}</strong>{" "}
                          <span className="muted">({formatBytes(tr.total)})</span>
                        </span>
                        <span className={`transfer-badge is-${tr.status}`}>
                          {tr.status === "in_progress"
                            ? `${pct}%`
                            : tr.status === "completed"
                              ? "Sent ✓"
                              : tr.status}
                        </span>
                      </div>
                      <div className="transfer-bar-track">
                        <div className="transfer-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      {tr.status === "in_progress" && activeUploadsRef.current.has(tr.id) && (
                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => activeUploadsRef.current.get(tr.id)?.abort()}
                          >
                            Cancel Transfer
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Receiver Card: Windows Laptop -> Mobile */}
          <section className="card files-panel">
            <div className="mobile-section-head">
              <div>
                <p className="eyebrow" style={{ marginBottom: "0.2rem" }}>
                  RECEIVE FROM WINDOWS LAPTOP
                </p>
                <h2 style={{ margin: 0 }}>Phone Receiver Inbox ({desktopFiles.length})</h2>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={refreshDesktopQueue}
              >
                {filesLoading ? "Checking..." : "Refresh Inbox"}
              </button>
            </div>

            <div className="cta-row">
              {[
                ["all", "All"],
                ["media", "Photos & Video"],
                ["docs", "Docs & Other"]
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`tab-btn btn-sm ${fileFilter === id ? "is-active" : ""}`}
                  aria-selected={fileFilter === id}
                  onClick={() => setFileFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {desktopFiles.length === 0 ? (
              <div className="inbox-empty">
                <p className="muted" style={{ margin: 0 }}>
                  No files queued from your Windows laptop yet. Click{" "}
                  <strong>Send Files to Phone</strong> in SyncDesk Desktop (or drag &amp; drop a
                  file there) — it appears here automatically.
                </p>
              </div>
            ) : (
              <div className="transfer-list">
                {desktopFiles
                  .filter((f) => {
                    if (fileFilter === "all") return true;
                    const ext = f.fileName.split(".").pop()?.toLowerCase() || "";
                    const isMedia = ["jpg", "jpeg", "png", "gif", "webp", "mp4", "mkv", "mov"].includes(ext);
                    return fileFilter === "media" ? isMedia : !isMedia;
                  })
                  .map((f) => (
                    <div key={f.id} className="inbox-item">
                      <div>
                        <div>
                          {getFileIcon(f.fileName)} <strong>{f.fileName}</strong>
                        </div>
                        <span className="muted" style={{ fontSize: "0.82rem" }}>
                          {formatBytes(f.size)} &bull; Ready to save
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => downloadLaptopFile(f)}
                      >
                        Save File
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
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
