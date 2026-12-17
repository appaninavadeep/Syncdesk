import { useRef, useState } from "react";

const TABS = [
  {
    id: "mirror",
    label: "Mobile Mirroring",
    title: "True Aspect-Ratio Mobile Window on Windows",
    description:
      "Operate Android apps from your Windows laptop with mouse clicks, wheel scrolling, keyboard typing, rotation support, zoom, and optional screen-off continuity.",
    bullets: [
      "Preserves original smartphone aspect ratio without stretching or cropping",
      "Supports portrait and landscape orientation changes",
      "Manual start & pause via SyncDesk Private Mode"
    ],
    previewHeader: "Desktop Mirror Window",
    previewItems: ["Resolution: Native Scaled", "Zoom: 100%", "Screen-Off Mode: Supported via ADB"]
  },
  {
    id: "remote",
    label: "Laptop Remote",
    title: "Smartphone-to-Laptop Wireless Controller",
    description:
      "Turn your Android phone into an ergonomic laptop touchpad, keyboard, presentation slide remote, media controller, and instant screen lock.",
    bullets: [
      "Responsive relative touchpad + left/right click + scroll",
      "Full keyboard input and common Windows shortcuts",
      "Works even when Screen Mirroring is switched off"
    ],
    previewHeader: "Android Remote Deck",
    previewItems: ["Touchpad Delta Stream", "Media: Play / Pause / Vol", "Security: Quick Lock PC"]
  },
  {
    id: "files",
    label: "File Sharing",
    title: "Two-Way Local Network Transfers",
    description:
      "Move photos, videos, and documents between phone and laptop over local Wi-Fi with transparent file sizes, live progress bars, and cancellation.",
    bullets: [
      "Mobile → Laptop and Laptop → Mobile transfers",
      "Real-time progress percentage and byte counters",
      "Cancel active transfers cleanly at any time"
    ],
    previewHeader: "Transfer Queue",
    previewItems: ["presentation.pdf (4.2 MB) — 100%", "demo-clip.mp4 (28.5 MB) — 64%", "Cancel anytime"]
  }
];

const VIEW_MODES = [
  { id: "preview", label: "3D Preview" },
  { id: "laptop", label: "Laptop" },
  { id: "mobile", label: "Mobile" },
  { id: "performance", label: "Performance" }
];

export default function ProductPreview() {
  const [activeId, setActiveId] = useState("mirror");
  const [viewMode, setViewMode] = useState("preview");
  const tabRefs = useRef([]);
  const current = TABS.find((tab) => tab.id === activeId) ?? TABS[0];

  const handleTabKeyDown = (e, idx) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    else return;

    e.preventDefault();
    setActiveId(TABS[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="studio-preview-wrap">
      <div className="studio-toolbar">
        <div className="tab-list" role="tablist" aria-label="SyncDesk product previews">
          {TABS.map((tab, idx) => (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              tabIndex={activeId === tab.id ? 0 : -1}
              aria-selected={activeId === tab.id}
              aria-controls={`panel-${tab.id}`}
              className="tab-btn"
              onClick={() => setActiveId(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="view-mode-bar" role="group" aria-label="Studio viewport switcher">
          {VIEW_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              aria-pressed={viewMode === mode.id}
              className={`mode-chip ${viewMode === mode.id ? "is-active" : ""}`}
              onClick={() => setViewMode(mode.id)}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div
        id={`panel-${current.id}`}
        role="tabpanel"
        aria-labelledby={`tab-${current.id}`}
        className={`preview-panel mode-${viewMode}`}
      >
        <div>
          <h3>{current.title}</h3>
          <p className="muted">{current.description}</p>
          <ul className="checklist">
            {current.bullets.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>

        <div className={`studio-frame studio-${viewMode}`}>
          {viewMode === "performance" ? (
            <div className="card perf-card">
              <span className="tag">Architecture &amp; Performance</span>
              <div className="mini-stats">
                <div className="mini-stat">Local Wi-Fi / USB Transport (Zero Cloud Hop)</div>
                <div className="mini-stat">60 FPS Hardware-Accelerated CSS 3D &amp; Canvas</div>
                <div className="mini-stat">Reduced-Motion Accessible Fallback Included</div>
                <div className="mini-stat">scrcpy Target Latency: 35–70 ms (USB/5 GHz Wi-Fi)</div>
              </div>
            </div>
          ) : (
            <div className="device-frame-inner">
              <span className="tag">{current.previewHeader} &bull; {viewMode.toUpperCase()}</span>
              <div className="mini-stats">
                {current.previewItems.map((item) => (
                  <div className="mini-stat" key={item}>
                    {item}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
