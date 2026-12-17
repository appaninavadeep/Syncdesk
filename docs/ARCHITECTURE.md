# SyncDesk System Architecture

## Overview

SyncDesk uses a **hybrid two-zone architecture**:
1. **Web & Marketing Zone (Internet/Optional):** Serves the landing page and handles contact form submissions.
2. **Local Device Connectivity Zone (Offline-Capable):** Connects your Windows laptop and Android smartphone directly over your local Wi-Fi network (or USB cable) with zero cloud dependency for daily control.

## Architecture Diagram

```text
+-------------------------------------------------------------------+
|                     SYNCDESK WEBSITE & CLOUD                      |
|  Landing Page (React + Vite)  --->  Backend API (Express+SQLite)  |
+-------------------------------------------------------------------+
                                  |
                         Downloads / Docs Only
                                  |
                                  v
+-------------------------------------------------------------------+
|                LOCAL NETWORK / USB (WORKS OFFLINE)                |
|                                                                   |
|  +-----------------------------+   +---------------------------+  |
|  |   WINDOWS APP (Electron)    |   |  ANDROID APP (Kotlin)     |  |
|  |  - React Dark UI            |   | - Jetpack Compose UI      |  |
|  |  - bonjour-service (mDNS)   |<->| - NsdManager (mDNS)       |  |
|  |  - WebSocket Server (ws)    |   | - OkHttp WebSocket Client |  |
|  |  - koffi (Win32 SendInput)  |   | - CameraX QR Scanner      |  |
|  |  - Embedded scrcpy / adb    |   | - Private Mode Controls   |  |
|  +-----------------------------+   +---------------------------+  |
+-------------------------------------------------------------------+
```

## Local Communication Flow

1. **Discovery:** Windows publishes `_syncdesk._tcp.local` using `bonjour-service`. Android discovers it using `NsdManager` (or scans a QR code generated on the Windows screen).
2. **Two-Way Permission Handshake:** Android sends a pairing request containing its device name and a 6-digit verification code. Both screens display `[ACCEPT] / [REJECT]`. Only after mutual approval does Windows issue a persistent device token.
3. **Control & File Channel:** Authenticated devices maintain a local WebSocket connection (`ws` ↔ `OkHttp`) for mouse/touchpad deltas, keyboard events, media/presentation commands, and file transfer coordination.
4. **Screen Mirroring Channel (Private Mode Gated):** Mirroring never starts automatically. Only when manually enabled by the user does the desktop launch the `scrcpy`/ADB stream (via USB or Wireless Debugging).
