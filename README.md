# SyncDesk

> **ONE CONNECTION. TWO DEVICES. TOTAL CONTROL.**

SyncDesk is a local-first, two-way cross-device connectivity and remote control platform connecting **Android smartphones** and **Windows laptops** (`Mobile ↔ Laptop`).

## Repository Structure

```text
mirbuddy/
├── design-system/   # Phase 1: Interactive UI/UX Design System & Wireframe Preview
├── website/         # Phase 2: 13-Section SyncDesk Landing Page (React + Vite)
├── backend/         # Phase 3: Contact & Release API (Node.js + Express + node:sqlite)
├── desktop/         # Phases 4, 6–11: Windows Desktop App (Electron + React + Node)
├── android/         # Phases 5–7, 9–11: Android Companion App (Kotlin + Jetpack Compose)
├── docs/            # Architecture, Design System, Roadmap, Test Report, Presentation
├── .gitignore
└── README.md
```

---

## Prerequisites

1. **Node.js 22.5+ (verified with Node `v26.15.1` and npm `11.21.3`)** — Required for `website/`, `backend/`, `desktop/`, and built-in `node:sqlite`.
2. **Git for Windows** — Install from [https://git-scm.com/download/win](https://git-scm.com/download/win) to initialize and push your GitHub repository.
3. **Android Studio (Ladybug or newer)** — Required to build and install `android/` onto your Android smartphone (includes JDK 17, Android SDK 35, and `adb`).
4. **scrcpy & ADB Platform Tools** (for Mobile Screen Mirroring & Laptop → Mobile Control):
   - Download `scrcpy` (includes `adb.exe`) from [https://github.com/Genymobile/scrcpy/releases](https://github.com/Genymobile/scrcpy/releases) and add its folder to your Windows `PATH`.
   - On your Android phone, enable **Developer Options → USB Debugging** (and **Wireless Debugging** on Android 11+ if connecting over Wi-Fi).

---

## How to Run Each Component

### 1. Design System Preview (`design-system/`)
Open `design-system/index.html` in a browser or serve it locally:
```powershell
node -e "const http=require('http'),fs=require('fs'),path=require('path');const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript'};http.createServer((req,res)=>{const f=req.url==='/'?'index.html':req.url.slice(1);const p=path.join('design-system',f);res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'text/plain'});res.end(fs.readFileSync(p));}).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173'));"
```

### 2. Backend API (`backend/`)
```powershell
cd backend
npm install
npm test
npm start
```
Runs at `http://localhost:3001` (`GET /api/health`, `GET /api/releases`, `POST /api/contact`, `GET /api/contact`).

### 3. Landing Page Website (`website/`)
```powershell
cd website
npm install
npm run dev
```
Runs at `http://localhost:5173`. Production build: `npm run build`.

### 4. Windows Desktop App (`desktop/`)
```powershell
cd desktop
npm install
npm test
npm start
```
Starts the Electron desktop client, broadcasts mDNS `_syncdesk._tcp` on local Wi-Fi, runs WebSocket (`4545`) and File Transfer (`4546`), and displays the QR pairing code.

### 5. Android Mobile App (`android/`)
1. Open **Android Studio** → **Open** → select the `android/` folder.
2. Wait for Gradle Sync to download Compose, OkHttp, CameraX, and ML Kit dependencies.
3. Connect your Android 10+ phone via USB (with USB Debugging enabled) and click **Run ▶**.
4. Make sure your laptop and phone are on the **same Wi-Fi network** (without AP isolation), or use the QR scanner / manual IP fallback.

---

## Technical Limitations (Honest Notes)

- **5 cm Proximity:** Standard Wi-Fi and BLE RSSI cannot reliably measure an exact 5 cm distance across consumer Windows laptops; SyncDesk uses 5 cm as a desk-usage scenario and relies on local Wi-Fi mDNS + QR-code pairing.
- **Powered-Off vs. Screen-Off:** A completely powered-off smartphone cannot run mirroring or control. When the display is off while the phone stays powered on, SyncDesk supports `scrcpy --turn-screen-off` and a foreground service (`PARTIAL_WAKE_LOCK`) where Android and OEM battery rules allow.
- **Protected Apps (`FLAG_SECURE`):** Banking and DRM streaming apps render black during screen capture by Android security design.
- **Windows UAC / UIPI:** Non-elevated desktop apps cannot inject remote mouse/keyboard events into Administrator-elevated Windows dialogs.
