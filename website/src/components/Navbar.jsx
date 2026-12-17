import { useEffect, useState } from "react";
import { NAV_LINKS } from "../data/siteContent";

const THEMES = [
  { id: "default", label: "Default" },
  { id: "black", label: "Black" },
  { id: "white", label: "White" }
];

export default function Navbar({ theme, onChangeTheme, onNavigate }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeHref, setActiveHref] = useState("#home");

  useEffect(() => {
    const ids = NAV_LINKS.map((item) => item.href.replace("#", ""));

    const handleScroll = () => {
      const scrollY = window.scrollY + 140;
      let current = "#home";
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollY) {
          current = `#${id}`;
        }
      }
      setActiveHref(current);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <a href="#home" className="brand" aria-label="SyncDesk Home" onClick={() => onNavigate?.("#home")}>
          <span className="brand-icon" aria-hidden="true">
            SD
          </span>
          <span>SYNCDESK</span>
        </a>

        <nav className="nav-center" aria-label="Primary">
          <ul
            id="primary-navigation"
            className={`nav-menu ${menuOpen ? "is-open" : ""}`}
          >
            {NAV_LINKS.map((item) => {
              const isActive = activeHref === item.href;
              return (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className={`nav-link ${isActive ? "is-active" : ""}`}
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => {
                      setActiveHref(item.href);
                      setMenuOpen(false);
                      onNavigate?.(item.href);
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
            <li className="nav-mobile-controls">
              <div className="theme-switcher" role="group" aria-label="Theme selector">
                {THEMES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={theme === item.id}
                    className={`theme-btn ${theme === item.id ? "is-active" : ""}`}
                    onClick={() => onChangeTheme(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <a
                href="#download"
                className="nav-cta-pill"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigate?.("#download");
                }}
              >
                Get Started
              </a>
            </li>
          </ul>
        </nav>

        <div className="nav-actions">
          <a href="#security" className="nav-status-pill" title="Local-first connectivity ready" onClick={() => onNavigate?.("#security")}>
            <span className="status-dot" aria-hidden="true" />
            <span>Local-first ready</span>
          </a>

          <div className="theme-switcher theme-switcher-desktop" role="group" aria-label="Theme selector">
            {THEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={theme === item.id}
                className={`theme-btn ${theme === item.id ? "is-active" : ""}`}
                onClick={() => onChangeTheme(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <a href="#download" className="nav-cta-pill" onClick={() => onNavigate?.("#download")}>
            Get Started
          </a>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>
    </header>
  );
}
