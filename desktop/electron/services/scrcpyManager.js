const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const EventEmitter = require("node:events");

function resolveBinary(name) {
  if (process.platform !== "win32") return name;
  const exe = `${name}.exe`;
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, "tools", "scrcpy", exe) : "",
    path.join(__dirname, "..", "..", "tools", "scrcpy", exe),
    path.join("C:\\scrcpy", exe),
    path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "Android", "Sdk", "platform-tools", exe)
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return name;
}

function execFileAsync(command, args, timeout = 12000) {
  return new Promise((resolve) => {
    execFile(command, args, { windowsHide: true, timeout }, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        stdout: (stdout || "").trim(),
        stderr: (stderr || (error?.killed ? "Command timed out." : "")).trim()
      });
    });
  });
}

class ScrcpyManager extends EventEmitter {
  constructor() {
    super();
    this.activeProcess = null;
    this.status = {
      running: false,
      serial: null,
      screenOff: false,
      zoomLevel: 100
    };
  }

  async checkTools() {
    this.adbBin = resolveBinary("adb");
    this.scrcpyBin = resolveBinary("scrcpy");
    const [adb, scrcpy] = await Promise.all([
      execFileAsync(this.adbBin, ["version"]),
      execFileAsync(this.scrcpyBin, ["--version"])
    ]);
    return {
      adbInstalled: adb.ok,
      scrcpyInstalled: scrcpy.ok,
      adbVersion: adb.stdout.split(/\r?\n/)[0] || null,
      scrcpyVersion: scrcpy.stdout.split(/\r?\n/)[0] || null
    };
  }

  async listDevices() {
    const res = await execFileAsync(this.adbBin || resolveBinary("adb"), ["devices", "-l"]);
    if (!res.ok) return [];
    const lines = res.stdout.split(/\r?\n/).slice(1);
    return lines
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("*"))
      .map((line) => {
        const parts = line.split(/\s+/);
        return {
          serial: parts[0],
          state: parts[1] || "unknown",
          raw: line
        };
      });
  }

  async pairWireless(hostPort, pairingCode) {
    return execFileAsync(this.adbBin || resolveBinary("adb"), ["pair", hostPort, pairingCode]);
  }

  async connectWireless(hostPort) {
    return execFileAsync(this.adbBin || resolveBinary("adb"), ["connect", hostPort]);
  }

  async discoverMdnsServices() {
    const res = await execFileAsync(this.adbBin || resolveBinary("adb"), ["mdns", "services"], 6000);
    if (!res.ok) return [];
    const services = [];
    for (const line of res.stdout.split(/\r?\n/)) {
      const match = line.match(/(\S+)\s+(_adb[^\s]+)\s+([^\s:]+:\d+)/);
      if (match) {
        services.push({
          instance: match[1],
          type: match[2],
          address: match[3]
        });
      }
    }
    return services;
  }

  async enableTcpIp(port = 5555) {
    return execFileAsync(this.adbBin || resolveBinary("adb"), ["tcpip", String(port)], 8000);
  }

  async setupReverseBridge() {
    const adb = this.adbBin || resolveBinary("adb");
    const r5173 = await execFileAsync(adb, ["reverse", "tcp:5173", "tcp:5173"], 6000);
    if (!r5173.ok) return r5173;
    await execFileAsync(adb, ["reverse", "tcp:4545", "tcp:4545"], 6000);
    await execFileAsync(adb, ["reverse", "tcp:4546", "tcp:4546"], 6000);
    return { ok: true, stdout: "USB reverse bridge active on localhost:5173", stderr: "" };
  }

  buildArgs(options = {}) {
    const args = ["--window-title=SyncDesk Mobile Mirror"];
    if (options.serial) {
      args.push("-s", options.serial);
    }
    const zoom = Number(options.zoomLevel || 100);
    // Preserve native aspect ratio; adjust max-size smoothly for zoom presets
    const maxSize = zoom <= 75 ? 900 : zoom >= 125 ? 1600 : 1280;
    args.push("--max-size", String(maxSize));

    if (options.turnScreenOff) {
      args.push("--turn-screen-off", "--stay-awake");
    }
    if (options.orientation === "portrait") {
      args.push("--capture-orientation=0");
    } else if (options.orientation === "landscape") {
      args.push("--capture-orientation=90");
    }
    return args;
  }

  async startMirroring(options = {}) {
    if (this.activeProcess) {
      return { started: true, alreadyRunning: true, status: this.status };
    }
    if (!options.serial) {
      const devices = await this.listDevices();
      const online = devices.filter((d) => d.state === "device");
      if (online.length === 0) {
        const msg =
          devices.length > 0
            ? `ADB device found (${devices[0].serial}: ${devices[0].state}), please tap Allow USB Debugging on your phone.`
            : "No Android USB or Wireless ADB device connected. Plug in USB (with USB Debugging ON) or connect Wireless ADB below first.";
        return { started: false, error: msg, status: this.status };
      }
    }
    const args = this.buildArgs(options);
    const child = spawn(this.scrcpyBin || resolveBinary("scrcpy"), args, {
      windowsHide: false,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stderrText = "";
    child.stderr?.on("data", (chunk) => {
      stderrText = (stderrText + chunk.toString("utf8")).slice(-1000);
    });
    this.activeProcess = child;
    this.status = {
      running: true,
      serial: options.serial || "auto",
      screenOff: Boolean(options.turnScreenOff),
      zoomLevel: Number(options.zoomLevel || 100)
    };
    this.emit("status", this.status);

    child.on("error", (err) => {
      this.activeProcess = null;
      this.status.running = false;
      this.emit("error", err);
      this.emit("status", this.status);
    });

    child.on("exit", (code) => {
      const wasActive = this.activeProcess === child;
      this.activeProcess = null;
      this.status.running = false;
      if (wasActive && code && code !== 0) {
        this.emit(
          "error",
          new Error(stderrText.trim() || `scrcpy exited with code ${code}.`)
        );
      }
      this.emit("exit", code);
      this.emit("status", this.status);
    });

    return { started: true, args, status: this.status };
  }

  stopMirroring() {
    if (!this.activeProcess) return false;
    this.activeProcess.kill();
    this.activeProcess = null;
    this.status.running = false;
    this.emit("status", this.status);
    return true;
  }
}

module.exports = { ScrcpyManager };
