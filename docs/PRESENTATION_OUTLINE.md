# SyncDesk — Project Presentation Outline (10 Slides)

1. **Title Slide:** SYNCDESK — *"ONE CONNECTION. TWO DEVICES. TOTAL CONTROL."*
2. **Problem Statement:** Smartphone and laptop workflows remain fragmented; cloud tools add latency and privacy exposure, while brand-locked tools exclude many Android devices.
3. **Solution Overview:** Local-first two-way `Mobile ↔ Laptop` connectivity for screen mirroring, remote control, Private Mode, and file sharing.
4. **System Architecture:** Separation of optional Web/Marketing (`React + Express + SQLite`) from offline-capable Local Connectivity (`Electron + Kotlin + mDNS + WebSocket + scrcpy/ADB`).
5. **Nearby Discovery & Two-Way Permissions:** Local Wi-Fi mDNS (`bonjour-service` ↔ `NsdManager`), QR pairing fallback, and mutual `[ACCEPT] / [REJECT]` security handshake (plus honest engineering notes on 5 cm physical scenario vs. radio limits).
6. **Mobile Screen Mirroring & Screen-Off Continuity:** `scrcpy`/ADB integration preserving aspect ratio, portrait/landscape orientation, zoom, and `--turn-screen-off` / foreground-service continuity.
7. **Two-Way Remote Control & File Sharing:** Windows `koffi` Win32 `SendInput` (`Touchpad, Keyboard, Media, Slides, Lock`) and streaming HTTP file transfers with progress & cancellation.
8. **SyncDesk Private Mode:** Independent toggles ensuring screen mirroring never starts silently or automatically.
9. **Live Demo Flow:** Landing page → Desktop & Android discovery → Mutual approval → Remote touchpad → File transfer → Private Mode → Mirroring toggle.
10. **Testing Summary & Future Roadmap (v2.0):** Clipboard sync, notification sync, multi-device switcher, battery telemetry, and native `MediaProjection` mode.
