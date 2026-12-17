import { useState } from "react";

export default function HeroMockup() {
  const [privateMode, setPrivateMode] = useState(false);

  return (
    <div className="mockup-shell" aria-label="SyncDesk Mobile and Laptop live interface mockup">
      <div className="mockup-bar">
        <div className="mockup-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <span>SyncDesk Desktop &bull; Local Wi-Fi</span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          aria-pressed={privateMode}
          onClick={() => setPrivateMode((prev) => !prev)}
        >
          {privateMode ? "Private Mode: ON" : "Private Mode: OFF"}
        </button>
      </div>

      <div className="mockup-stage">
        <div className="laptop-panel">
          <h3>Windows Laptop Workspace</h3>
          <p>
            {privateMode
              ? "Screen mirroring is paused while wireless keyboard, mouse, and file transfer remain ready."
              : "Android portrait display mirrored with original aspect ratio and low-latency control."}
          </p>
          <div className="mini-stats">
            <div className="mini-stat">&#10003; Two-Way Permission Approved</div>
            <div className="mini-stat">&#9889; Local Network Direct Link</div>
            <div className="mini-stat">
              {privateMode ? "🔒 Screen View Hidden (Private Mode)" : "📱 Live Mobile Window Active"}
            </div>
          </div>
        </div>

        <div className="phone-bezel">
          <div className="phone-pill" aria-hidden="true" />
          <div className="phone-body">
            <p className="phone-clock">{privateMode ? "🔒" : "22:30"}</p>
            <p className="phone-sub">
              {privateMode ? "Mirroring Paused" : "Android Connected"}
            </p>
            <div className="phone-chip">Touchpad &amp; Keyboard</div>
            <div className="phone-chip">Media &amp; Slides</div>
            <div className="phone-chip">Two-Way File Share</div>
          </div>
          <div className="phone-pill" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
