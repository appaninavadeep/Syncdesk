import { useRef } from "react";
import { NAV_LINKS } from "../data/siteContent";
import MoltenInkBackdrop from "./MoltenInkBackdrop";

const WORDMARK_LETTERS = "SYNCDESK".split("");

export default function AnimatedFooter() {
  const footerRef = useRef(null);

  const handleFooterMove = (e) => {
    const el = footerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--fx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--fy", `${e.clientY - rect.top}px`);
  };

  return (
    <footer
      ref={footerRef}
      className="agency-footer"
      onPointerMove={handleFooterMove}
    >
      <MoltenInkBackdrop variant="footer" />
      <div className="container footer-top-grid">
        <div className="footer-brand-col">
          <div className="brand-inline">
            <span className="brand-icon" aria-hidden="true">
              SD
            </span>
            <strong>SYNCDESK</strong>
          </div>
          <p className="muted">
            One Connection. Two Devices. Total Control. Local-first two-way connectivity between
            your Windows laptop and Android smartphone.
          </p>
          <a href="#home" className="btn btn-secondary fabric-btn footer-top-btn">
            Back to Top &uarr;
          </a>
        </div>

        <div className="footer-col">
          <h3>Navigation</h3>
          <ul className="footer-col-list">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <a href={item.href}>{item.label}</a>
              </li>
            ))}
          </ul>
        </div>

        <div className="footer-col">
          <h3>Architecture</h3>
          <ul className="footer-col-list muted">
            <li>Local Wi-Fi mDNS &amp; QR Pairing</li>
            <li>Two-Way Device Permissions</li>
            <li>SyncDesk Private Mode</li>
            <li>scrcpy / ADB Screen Mirroring</li>
          </ul>
        </div>
      </div>

      {/* Probfly-inspired giant interactive agency footer wordmark */}
      <div className="footer-wordmark-wrap" aria-hidden="true">
        <div className="footer-wordmark">
          {WORDMARK_LETTERS.map((char, idx) => (
            <span
              key={`${char}-${idx}`}
              className="footer-letter"
              style={{ transitionDelay: `${idx * 24}ms` }}
            >
              {char}
            </span>
          ))}
        </div>
      </div>

      <div className="container footer-bottom-bar">
        <p className="muted">SyncDesk &bull; Local-first connectivity platform</p>
        <p className="muted">Built step-by-step &bull; React + Vite + Node + Kotlin</p>
      </div>
    </footer>
  );
}
