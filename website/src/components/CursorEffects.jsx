import { useEffect, useRef, useState } from "react";

export default function CursorEffects() {
  const glowRef = useRef(null);
  const petRef = useRef(null);
  const [mood, setMood] = useState("idle"); // "idle" | "nav" | "fabric" | "footer" | "action" | "click"

  useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reducedMotion) return undefined;

    const target = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.35 };
    const petPos = { x: target.x, y: target.y };
    let visible = false;
    let currentMood = "idle";
    let hoverMood = "idle";
    let rafId = 0;

    const updateMood = (next) => {
      if (currentMood !== next) {
        currentMood = next;
        setMood(next);
      }
    };

    const setVisibility = (show) => {
      visible = show;
      const opacity = show ? "1" : "0";
      if (glowRef.current) glowRef.current.style.opacity = opacity;
      if (petRef.current) petRef.current.style.opacity = opacity;
    };

    const onPointerMove = (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
      if (!visible) setVisibility(true);

      const fabricBtn = e.target?.closest?.(".btn, .nav-cta-pill, .tab-btn, .mode-chip");
      const footerZone = e.target?.closest?.(".agency-footer");
      const isNavTarget = Boolean(
        e.target?.closest?.(
          "nav a, .nav-link, .brand, .nav-status-pill, .footer-col-list a, a[href^='#']"
        )
      );
      const isActionTarget = Boolean(
        e.target?.closest?.("a, button, input, textarea, [role='tab'], .card")
      );

      if (fabricBtn) {
        const rect = fabricBtn.getBoundingClientRect();
        fabricBtn.style.setProperty("--bx", `${e.clientX - rect.left}px`);
        fabricBtn.style.setProperty("--by", `${e.clientY - rect.top}px`);
        hoverMood = "fabric";
      } else if (isNavTarget) {
        hoverMood = "nav";
      } else if (footerZone) {
        hoverMood = "footer";
      } else if (isActionTarget) {
        hoverMood = "action";
      } else {
        hoverMood = "idle";
      }

      if (currentMood !== "click") {
        updateMood(hoverMood);
      }

      const card = e.target?.closest?.(".card, .preview-panel, .contact-form");
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        card.style.setProperty("--my", `${e.clientY - rect.top}px`);
      }
    };

    const onPointerDown = () => updateMood("click");
    const onPointerUp = () => updateMood(hoverMood);
    const onPointerLeave = () => setVisibility(false);

    const tick = () => {
      const dx = target.x - petPos.x;
      const dy = target.y - petPos.y;
      petPos.x += dx * 0.24;
      petPos.y += dy * 0.24;

      const lean = Math.max(-14, Math.min(14, dx * 0.35));

      if (glowRef.current) {
        glowRef.current.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
      }
      if (petRef.current) {
        petRef.current.style.transform = `translate3d(${petPos.x}px, ${petPos.y}px, 0) rotate(${lean.toFixed(1)}deg)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("mouseleave", onPointerLeave);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="cursor-fx-layer" aria-hidden="true">
      <div ref={glowRef} className="cursor-spotlight" />
      <div ref={petRef} className={`cursor-pet mood-${mood}`}>
        <svg viewBox="0 0 40 40" className="cursor-pet-svg">
          <line x1="20" y1="7" x2="20" y2="2" className="pet-stroke" strokeWidth="2" strokeLinecap="round" />
          <circle cx="20" cy="2.5" r="2.2" className="pet-accent" />
          <circle cx="7" cy="20" r="3" className="pet-ear" />
          <circle cx="33" cy="20" r="3" className="pet-ear" />

          <rect x="7" y="8" width="26" height="24" rx="11" className="pet-shell" />
          <rect x="10.5" y="12.5" width="19" height="14" rx="6.5" className="pet-visor" />

          {mood === "idle" && (
            <>
              <circle cx="16" cy="18.5" r="1.8" className="pet-eye pet-blink" />
              <circle cx="24" cy="18.5" r="1.8" className="pet-eye pet-blink" />
              <path d="M17.5 22.5 Q20 24.3 22.5 22.5" fill="none" className="pet-mouth" strokeWidth="1.6" strokeLinecap="round" />
            </>
          )}

          {mood === "nav" && (
            <>
              <path d="M14 19.5 Q16 16.5 18 19.5" fill="none" className="pet-eye-stroke" strokeWidth="2" strokeLinecap="round" />
              <path d="M22 19.5 Q24 16.5 26 19.5" fill="none" className="pet-eye-stroke" strokeWidth="2" strokeLinecap="round" />
              <path d="M16.5 22 Q20 25.5 23.5 22" fill="none" className="pet-mouth" strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}

          {mood === "fabric" && (
            <>
              <circle cx="16" cy="18.5" r="2.4" className="pet-eye-fabric" />
              <circle cx="24" cy="18.5" r="2.4" className="pet-eye-fabric" />
              <path d="M16.5 22.2 Q20 25 23.5 22.2" fill="none" className="pet-mouth" strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}

          {mood === "footer" && (
            <>
              <path d="M16 16.2 L16 20.8 M13.7 18.5 L18.3 18.5" fill="none" className="pet-eye-stroke" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M24 16.2 L24 20.8 M21.7 18.5 L26.3 18.5" fill="none" className="pet-eye-stroke" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M16.5 22 Q20 25.8 23.5 22" fill="none" className="pet-mouth" strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}

          {mood === "action" && (
            <>
              <circle cx="16" cy="18.5" r="2.3" className="pet-eye-bright" />
              <circle cx="24" cy="18.5" r="2.3" className="pet-eye-bright" />
              <circle cx="20" cy="23" r="1.5" className="pet-mouth-fill" />
            </>
          )}

          {mood === "click" && (
            <>
              <path d="M14.2 17 L17.4 18.8 L14.2 20.5" fill="none" className="pet-eye-stroke" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M25.8 17 L22.6 18.8 L25.8 20.5" fill="none" className="pet-eye-stroke" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M17.5 22.8 Q20 25.2 22.5 22.8" fill="none" className="pet-mouth" strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
