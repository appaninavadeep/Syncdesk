const os = require("node:os");
const QRCode = require("qrcode");
const { Bonjour } = require("bonjour-service");

const VIRTUAL_NAME_PATTERN = /(vmware|vmnet|virtualbox|vbox|vethernet|wsl|hyper-v|docker|tailscale|zerotier)/i;

function getLocalIPv4() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family !== "IPv4" || info.internal) continue;
      let score = 0;
      if (/wi-?fi|wlan/i.test(name)) score += 100;
      else if (/ethernet/i.test(name)) score += 50;
      if (VIRTUAL_NAME_PATTERN.test(name)) score -= 200;
      if (info.address.startsWith("192.168.1.") || info.address.startsWith("192.168.0.") || info.address.startsWith("10.")) {
        score += 20;
      }
      candidates.push({ address: info.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address || "127.0.0.1";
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

  async generateQrPayload(pin) {
    const ip = getLocalIPv4();
    const payload = {
      protocol: "syncdesk-v1",
      deviceName: this.deviceName,
      host: ip,
      wsPort: this.wsPort,
      filePort: this.filePort,
      pin
    };
    const json = JSON.stringify(payload);
    // Use high-contrast dark-on-white modules for reliable phone camera & ML Kit scanning
    const dataUrl = await QRCode.toDataURL(json, {
      color: { dark: "#080808", light: "#FFFFFF" },
      margin: 2,
      width: 220
    });
    const webPreviewUrl = `http://${ip}:5173/`;
    const webQrDataUrl = await QRCode.toDataURL(webPreviewUrl, {
      color: { dark: "#080808", light: "#FFFFFF" },
      margin: 2,
      width: 220
    });
    return { payload, dataUrl, webPreviewUrl, webQrDataUrl };
  }
}

module.exports = { DiscoveryService, getLocalIPv4 };
