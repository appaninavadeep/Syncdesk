const net = require("node:net");
const os = require("node:os");
const QRCode = require("qrcode");
const { Bonjour } = require("bonjour-service");

function isPortReachable(port, host = "127.0.0.1", timeoutMs = 150) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ port, host });
    const done = (ok) => {
      sock.removeAllListeners();
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => done(true));
    sock.once("timeout", () => done(false));
    sock.once("error", () => done(false));
  });
}

const VIRTUAL_NAME_PATTERN = /(vmware|vmnet|virtualbox|vbox|vethernet|wsl|hyper-v|docker|tailscale|zerotier|mcafee|vpn|bluetooth|loopback)/i;

function listLocalIPv4() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family !== "IPv4" || info.internal) continue;
      // Ignore link-local APIPA (169.254.x.x) adapters such as inactive Wi-Fi Direct / VPN tunnels
      if (info.address.startsWith("169.254.")) continue;

      let score = 0;
      if (/^wi-?fi$/i.test(name) || /wlan/i.test(name)) score += 120;
      else if (/wi-?fi/i.test(name)) score += 90;
      else if (/ethernet/i.test(name)) score += 60;
      if (info.address.startsWith("192.168.137.")) {
        // Active Windows Mobile Hotspot interface bypasses campus/public Wi-Fi client isolation
        score += 150;
      }
      if (VIRTUAL_NAME_PATTERN.test(name)) score -= 300;
      if (
        info.address.startsWith("192.168.") ||
        info.address.startsWith("10.") ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(info.address)
      ) {
        score += 20;
      }
      candidates.push({ name, address: info.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

function getLocalIPv4() {
  return listLocalIPv4()[0]?.address || "127.0.0.1";
}

class DiscoveryService {
  constructor({ deviceName, wsPort, filePort }) {
    this.deviceName = deviceName || os.hostname();
    this.wsPort = wsPort;
    this.filePort = filePort;
    this.bonjour = null;
    this.publishedService = null;
  }

  start() {
    if (this.bonjour) return;
    try {
      this.bonjour = new Bonjour();
      this.publishedService = this.bonjour.publish({
        name: `SyncDesk-${this.deviceName}`,
        type: "syncdesk",
        port: this.wsPort,
        txt: {
          deviceName: this.deviceName,
          wsPort: String(this.wsPort),
          filePort: String(this.filePort),
          protocol: "syncdesk-v1"
        }
      });
    } catch {
      this.bonjour = null;
      this.publishedService = null;
    }
  }

  stop() {
    if (this.publishedService && typeof this.publishedService.stop === "function") {
      this.publishedService.stop();
    }
    if (this.bonjour) {
      this.bonjour.destroy();
    }
    this.publishedService = null;
    this.bonjour = null;
  }

  async generateQrPayload(pin, preferredHost = null) {
    const candidates = listLocalIPv4();
    const matchedPreferred =
      preferredHost &&
      (preferredHost === "localhost" || candidates.some((c) => c.address === preferredHost))
        ? preferredHost
        : null;
    const ip = matchedPreferred || candidates[0]?.address || "127.0.0.1";
    const webPreviewUrl = `http://${ip}:5173/mobile?host=${encodeURIComponent(ip)}&ws=${this.wsPort}&file=${this.filePort}&pin=${encodeURIComponent(pin)}&auto=1`;
    const directDesktopUrl = `http://${ip}:${this.filePort}/mobile?host=${encodeURIComponent(ip)}&ws=${this.wsPort}&file=${this.filePort}&pin=${encodeURIComponent(pin)}&auto=1`;
    const viteLive = await isPortReachable(5173);
    const activeQrUrl = viteLive ? webPreviewUrl : directDesktopUrl;
    const payload = {
      protocol: "syncdesk-v1",
      deviceName: this.deviceName,
      host: ip,
      candidates,
      wsPort: this.wsPort,
      filePort: this.filePort,
      pin,
      connectUrl: activeQrUrl,
      directDesktopUrl
    };
    // Encode standard http:// URL so Google Scanner / Phone Camera opens SyncDesk Mobile directly (never Play Store)
    const dataUrl = await QRCode.toDataURL(activeQrUrl, {
      color: { dark: "#080808", light: "#FFFFFF" },
      margin: 4,
      width: 280
    });
    return { payload, dataUrl, webPreviewUrl, directDesktopUrl, activeQrUrl, webQrDataUrl: null };
  }
}

module.exports = { DiscoveryService, getLocalIPv4, listLocalIPv4 };
