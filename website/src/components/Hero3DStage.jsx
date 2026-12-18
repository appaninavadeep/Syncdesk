import { useEffect, useRef, useState } from "react";

export default function Hero3DStage({ theme = "default" }) {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5, active: false });
  const themeRef = useRef(theme);
  const [tilt, setTilt] = useState({ rx: 4, ry: -6 });
  const [privateMode, setPrivateMode] = useState(false);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let width = 0;
    let height = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, rect.width);
      height = Math.max(360, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    const cols = 42;
    const rows = 26;

    function drawFrame(timeMs) {
      const t = reducedMotion ? 0 : timeMs * 0.0014;
      ctx.clearRect(0, 0, width, height);

      const activeTheme = themeRef.current;
      const bgGlow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        20,
        width * 0.5,
        height * 0.55,
        width * 0.72
      );
      if (activeTheme === "white") {
        bgGlow.addColorStop(0, "rgba(68, 93, 242, 0.14)");
        bgGlow.addColorStop(0.5, "rgba(15, 23, 42, 0.05)");
        bgGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
      } else if (activeTheme === "black") {
        bgGlow.addColorStop(0, "rgba(255, 255, 255, 0.12)");
        bgGlow.addColorStop(0.5, "rgba(160, 160, 160, 0.05)");
        bgGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      } else {
        bgGlow.addColorStop(0, "rgba(83, 109, 255, 0.24)");
        bgGlow.addColorStop(0.5, "rgba(155, 108, 255, 0.12)");
        bgGlow.addColorStop(1, "rgba(8, 8, 8, 0)");
      }
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, width, height);

      const fov = 390;
      const px = pointerRef.current.x;
      const py = pointerRef.current.y;

      for (let r = 0; r < rows; r++) {
        const zNorm = r / (rows - 1);
        const z = 420 - zNorm * 310;

        for (let c = 0; c < cols; c++) {
          const xNorm = c / (cols - 1) - 0.5;
          const worldX = xNorm * 780;

          const wave1 = Math.sin(c * 0.26 + t * 1.35) * Math.cos(r * 0.34 - t * 0.9);
          const wave2 = Math.sin((c + r) * 0.22 - t * 1.1) * 0.55;

          const dx = c / (cols - 1) - px;
          const dy = zNorm - py;
          const dist = Math.hypot(dx, dy);
          const ripple =
            pointerRef.current.active && dist < 0.32
              ? Math.cos((dist / 0.32) * Math.PI * 0.5) * 44 * Math.sin(t * 4 - dist * 16)
              : 0;

          const elevation = (wave1 + wave2) * 34 + ripple;
          const worldY = 95 - elevation + zNorm * 55;

          const scale = fov / (fov + z);
          const screenX = width * 0.5 + worldX * scale;
          const screenY = height * 0.52 + worldY * scale;

          if (screenX < -10 || screenX > width + 10 || screenY < -10 || screenY > height + 10) {
            continue;
          }

          const radius = Math.max(0.9, 2.7 * scale + (elevation > 12 ? 0.6 : 0));
          const alpha = Math.min(0.95, 0.18 + zNorm * 0.62 + Math.max(0, elevation) * 0.008);

          if (activeTheme === "white") {
            ctx.fillStyle = elevation > 22 ? `rgba(68, 93, 242, ${alpha})` : `rgba(17, 24, 39, ${alpha * 0.75})`;
          } else if (activeTheme === "black") {
            ctx.fillStyle = elevation > 22 ? `rgba(255, 255, 255, ${alpha})` : `rgba(163, 163, 163, ${alpha * 0.85})`;
          } else if (elevation > 22) {
            ctx.fillStyle = `rgba(183, 194, 255, ${alpha})`;
          } else if (c % 2 === 0) {
            ctx.fillStyle = `rgba(83, 109, 255, ${alpha})`;
          } else {
            ctx.fillStyle = `rgba(155, 108, 255, ${alpha})`;
          }

          ctx.beginPath();
          ctx.arc(screenX, screenY, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    }

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handlePointerMove = (e) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    pointerRef.current = { x, y, active: true };

    const ry = (x - 0.5) * 18;
    const rx = (0.5 - y) * 14;
    setTilt({ rx, ry });
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
    setTilt({ rx: 4, ry: -6 });
  };

  return (
    <div
      ref={stageRef}
      className="hero-3d-stage"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label="Interactive 3D SyncDesk terrain and connected devices showcase"
    >
      <canvas ref={canvasRef} className="hero-3d-canvas" aria-hidden="true" />
      <div className="hud-stage-chrome" aria-hidden="true" />
      <span className="hud-corner tl" aria-hidden="true" />
      <span className="hud-corner tr" aria-hidden="true" />
      <span className="hud-corner bl" aria-hidden="true" />
      <span className="hud-corner br" aria-hidden="true" />

      <ul className="hud-index-rail" aria-hidden="true">
        <li>01 // mDNS</li>
        <li>02 // 2FA</li>
        <li>03 // ADB</li>
        <li>04 // FILES</li>
      </ul>

      <div className="hero-3d-wordmark" aria-hidden="true">
        <span className="wordmark-left">SYNC</span>
        <span className="wordmark-right">DESK</span>
      </div>

      <div
        className="hero-3d-rig"
        style={{
          transform: `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`
        }}
      >
        <div className="rig-laptop">
          <div className="rig-laptop-bar">
            <div className="mockup-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <span>SyncDesk Windows</span>
            <button
              type="button"
              className="btn-pill-mini"
              aria-pressed={privateMode}
              onClick={() => setPrivateMode((prev) => !prev)}
            >
              {privateMode ? "Private: ON" : "Private: OFF"}
            </button>
          </div>
          <div className="rig-laptop-body">
            <div className="rig-stat">&#10003; Two-Way Approved</div>
            <div className="rig-stat">&#9889; Local Wi-Fi Link</div>
            <div className="rig-stat">
              {privateMode ? "🔒 Screen Mirror Paused" : "📱 Mirroring 60 FPS"}
            </div>
          </div>
        </div>

        <div className="rig-link-beam" aria-hidden="true">
          <span className="beam-pulse" />
        </div>

        <div className={`rig-phone ${privateMode ? "is-private" : ""}`}>
          <div className="phone-pill" aria-hidden="true" />
          <div className="rig-phone-screen">
            <p className="phone-clock">{privateMode ? "🔒" : "01:00"}</p>
            <p className="phone-sub">{privateMode ? "Private Mode" : "Android Connected"}</p>
            <div className="phone-chip">Touchpad Active</div>
            <div className="phone-chip">Two-Way Files</div>
          </div>
          <div className="phone-pill" aria-hidden="true" />
        </div>
      </div>

      <div className="hero-3d-caption">
        <span>Move cursor to ripple 3D terrain &amp; tilt devices</span>
      </div>
    </div>
  );
}
