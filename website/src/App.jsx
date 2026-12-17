import { useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import CursorEffects from "./components/CursorEffects";
import Hero3DStage from "./components/Hero3DStage";
import ProductPreview from "./components/ProductPreview";
import FaqAccordion from "./components/FaqAccordion";
import ContactSection from "./components/ContactSection";
import AnimatedFooter from "./components/AnimatedFooter";
import { BENEFITS, FEATURES, STEPS } from "./data/siteContent";

const DEFAULT_RELEASES = [
  {
    platform: "windows",
    version: "1.0.0-dev",
    format: "Electron Source / Setup",
    status: "available-in-repo",
    download_url: "https://github.com/appaninavadeep/Syncdesk"
  },
  {
    platform: "android",
    version: "1.0.0-dev",
    format: "Kotlin Compose Project",
    status: "available-in-repo",
    download_url: "https://github.com/appaninavadeep/Syncdesk"
  }
];

const RELEASES_API =
  import.meta.env.VITE_API_URL ||
  (typeof window !== "undefined" &&
  (window.location.port === "5173" || window.location.protocol === "https:")
    ? ""
    : typeof window !== "undefined" && window.location.hostname
      ? `http://${window.location.hostname}:3001`
      : "http://localhost:3001");

export default function App() {
  const [releases, setReleases] = useState(DEFAULT_RELEASES);
  const [theme, setTheme] = useState(() => {
    try {
      const saved = window.localStorage.getItem("syncdesk-theme");
      return saved === "black" || saved === "white" || saved === "default" ? saved : "default";
    } catch {
      return "default";
    }
  });

  useEffect(() => {
    fetch(`${RELEASES_API}/api/releases`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (payload && Array.isArray(payload.platforms) && payload.platforms.length > 0) {
          setReleases(payload.platforms);
        }
      })
      .catch(() => {
        // Keep repository fallback links when offline
      });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem("syncdesk-theme", theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  return (
    <>
      <CursorEffects />

      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Navbar theme={theme} onChangeTheme={setTheme} />

      <main id="main-content" tabIndex={-1}>
        {/* 1. Hero Section */}
        <section id="home" className="hero container">
          <div className="hero-grid">
            <div>
              <p className="eyebrow">ONE CONNECTION. TWO DEVICES. TOTAL CONTROL.</p>
              <h1>
                Connect, Control and <span className="gradient-text">Work Smarter.</span>
              </h1>
              <p className="hero-desc">
                Your smartphone and laptop, working together like one connected system.
                Connect nearby devices, mirror your mobile screen, control your laptop and
                transfer files effortlessly.
              </p>
              <div className="cta-row">
                <a href="#download" className="btn btn-primary">
                  Download App
                </a>
                <a href="#features" className="btn btn-secondary">
                  Explore Features
                </a>
              </div>
              <div className="hero-meta">
                <span>&#10003; Windows 10/11 &amp; Android 10+</span>
                <span>&#10003; Local Wi-Fi &amp; USB</span>
                <span>&#10003; Two-Way Permissions</span>
              </div>
            </div>

            <Hero3DStage theme={theme} />
          </div>
        </section>

        {/* 2. About SyncDesk */}
        <section id="about" className="section container">
          <div className="section-header">
            <p className="eyebrow">ABOUT SYNCDESK</p>
            <h2>Built for Seamless Two-Way Mobile &harr; Laptop Flow</h2>
            <p className="muted">
              Most tools force you to choose between basic notifications or cloud-heavy remote
              access. SyncDesk is designed as a unified local-network bridge so your Android phone
              and Windows laptop operate as one cohesive workspace—without sacrificing privacy.
            </p>
          </div>
        </section>

        {/* 3. Benefits */}
        <section id="benefits" className="section container">
          <div className="section-header">
            <p className="eyebrow">WHY SYNCDESK</p>
            <h2>Practical Benefits Every Day</h2>
          </div>
          <div className="grid-4">
            {BENEFITS.map((benefit) => (
              <article className="card" key={benefit.title}>
                <h3>{benefit.title}</h3>
                <p className="muted">{benefit.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 4. Main Features */}
        <section id="features" className="section container">
          <div className="section-header">
            <p className="eyebrow">CORE CAPABILITIES</p>
            <h2>Everything You Need in One Platform</h2>
          </div>
          <div className="grid-3">
            {FEATURES.map((feature) => (
              <article className="card" key={feature.title}>
                <span className={`tag ${feature.comingSoon ? "tag-soon" : ""}`}>
                  {feature.badge}
                </span>
                <h3>{feature.title}</h3>
                <p className="muted">{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 5. How It Works */}
        <section id="how-it-works" className="section container">
          <div className="section-header">
            <p className="eyebrow">HOW IT WORKS</p>
            <h2>Ready in Three Simple Steps</h2>
          </div>
          <div className="grid-3">
            {STEPS.map((item) => (
              <article className="card" key={item.step}>
                <div className="step-num">{item.step}</div>
                <h3>{item.title}</h3>
                <p className="muted">{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 6. Device Compatibility */}
        <section id="compatibility" className="section container">
          <div className="section-header">
            <p className="eyebrow">DEVICE COMPATIBILITY</p>
            <h2>Designed for Standard Hardware</h2>
          </div>
          <div className="grid-2">
            <article className="card">
              <h3>Windows Desktop Client</h3>
              <ul className="checklist">
                <li>Windows 10 / Windows 11 (64-bit)</li>
                <li>Local Wi-Fi mDNS discovery + QR pairing screen</li>
                <li>Optional USB or Wireless ADB for ultra-low-latency mirroring</li>
              </ul>
            </article>
            <article className="card">
              <h3>Android Mobile App</h3>
              <ul className="checklist">
                <li>Android 10 or newer recommended (Wireless Debugging on Android 11+)</li>
                <li>Same local Wi-Fi network for automatic discovery, or USB cable</li>
                <li>No root access required</li>
              </ul>
            </article>
          </div>
        </section>

        {/* 7. Security & Privacy */}
        <section id="security" className="section container">
          <div className="section-header">
            <p className="eyebrow">SECURITY &amp; PRIVACY</p>
            <h2>Privacy by Architecture, Not Fine Print</h2>
          </div>
          <div className="grid-3">
            <article className="card">
              <h3>Mutual Device Approval</h3>
              <p className="muted">
                Both laptop and smartphone must explicitly click Accept before a pairing token is
                saved. Reject or disconnect immediately anytime.
              </p>
            </article>
            <article className="card">
              <h3>Independent Channels</h3>
              <p className="muted">
                SyncDesk Private Mode keeps mirroring disabled until you manually toggle it on.
                Touchpad, keyboard, and file transfers work independently.
              </p>
            </article>
            <article className="card">
              <h3>OS Privacy Respected</h3>
              <p className="muted">
                SyncDesk never bypasses Android or Windows security indicators, lockscreens, or
                protected app flags.
              </p>
            </article>
          </div>
        </section>

        {/* 8. Product Screenshots / Interactive Preview */}
        <section id="screenshots" className="section container">
          <div className="section-header">
            <p className="eyebrow">PRODUCT PREVIEW</p>
            <h2>Explore the SyncDesk Experience</h2>
          </div>
          <ProductPreview />
        </section>

        {/* 9. Pricing & Download */}
        <section id="pricing" className="section container">
          <div id="download" className="section-header">
            <p className="eyebrow">PRICING &amp; DOWNLOAD</p>
            <h2>Simple, Transparent Access</h2>
          </div>
          <div className="grid-2">
            <article className="card">
              <span className="tag">Available in Local Build</span>
              <h3>SyncDesk Local Core</h3>
              <p className="price-value">Free</p>
              <p className="muted">
                Complete local-network two-way control, mDNS + QR pairing, mobile mirroring,
                Private Mode, and local file sharing.
              </p>
              <ul className="checklist">
                <li>Windows Desktop App (Electron)</li>
                <li>Android Companion App (Kotlin)</li>
                <li>Zero cloud account required</li>
              </ul>
              <div className="cta-row" style={{ marginTop: "1.25rem" }}>
                {releases.map((rel) => {
                  const label =
                    rel.platform === "windows" ? "Get Windows App" : "Get Android App";
                  return (
                    <a
                      key={rel.platform}
                      href={rel.download_url || "https://github.com/appaninavadeep/Syncdesk"}
                      target="_blank"
                      rel="noreferrer"
                      className={`btn ${rel.platform === "windows" ? "btn-primary" : "btn-secondary"}`}
                      title={`${rel.format} (${rel.version})`}
                    >
                      {label}
                    </a>
                  );
                })}
              </div>
            </article>

            <article className="card">
              <span className="tag tag-soon">Coming Soon</span>
              <h3>SyncDesk Pro Upgrades</h3>
              <p className="price-value">Planned</p>
              <p className="muted">
                Future v2.0 roadmap features currently in planning—not yet active in v1.0.
              </p>
              <ul className="checklist">
                <li>Clipboard &amp; permissioned notification sync (Coming Soon)</li>
                <li>Multi-device switching &amp; connection history (Coming Soon)</li>
                <li>Battery telemetry &amp; screen recording presets (Coming Soon)</li>
              </ul>
            </article>
          </div>
        </section>

        {/* 10. Testimonials (Honest Early-Access Section) */}
        <section id="testimonials" className="section container">
          <div className="section-header">
            <p className="eyebrow">EARLY ACCESS</p>
            <h2>Community &amp; Beta Feedback</h2>
            <p className="muted">
              SyncDesk is currently in active early development. We do not publish fabricated
              customer numbers or artificial reviews—real tester feedback will appear here as our
              first Windows + Android beta builds ship.
            </p>
          </div>
        </section>

        {/* 11. FAQs */}
        <section id="faqs" className="section container">
          <div className="section-header">
            <p className="eyebrow">FREQUENTLY ASKED QUESTIONS</p>
            <h2>Honest Technical Answers</h2>
          </div>
          <FaqAccordion />
        </section>

        {/* 12. Contact Us */}
        <section id="contact" className="section container">
          <ContactSection />
        </section>
      </main>

      {/* 13. Animated Agency Footer */}
      <AnimatedFooter />
    </>
  );
}
