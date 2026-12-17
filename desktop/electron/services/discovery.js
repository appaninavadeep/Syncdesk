const os = require("node:os");
const QRCode = require("qrcode");
const { Bonjour } = require("bonjour-service");

function getLocalIPv4() {
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === "IPv4" && !info.internal) {
        return info.address;
      }
    }
  }
  return "127.0.0.1";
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
    const dataUrl = await QRCode.toDataURL(json, {
      color: { dark: "#FFFFFF", light: "#111111" },
      margin: 2,
      width: 220
    });
    return { payload, dataUrl };
  }
}

module.exports = { DiscoveryService, getLocalIPv4 };
