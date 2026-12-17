const INPUT_MOUSE = 0;
const INPUT_KEYBOARD = 1;

const MOUSEEVENTF_MOVE = 0x0001;
const MOUSEEVENTF_LEFTDOWN = 0x0002;
const MOUSEEVENTF_LEFTUP = 0x0004;
const MOUSEEVENTF_RIGHTDOWN = 0x0008;
const MOUSEEVENTF_RIGHTUP = 0x0010;
const MOUSEEVENTF_MIDDLEDOWN = 0x0020;
const MOUSEEVENTF_MIDDLEUP = 0x0040;
const MOUSEEVENTF_WHEEL = 0x0800;

const KEYEVENTF_KEYUP = 0x0002;
const KEYEVENTF_UNICODE = 0x0004;

// 64-bit Windows INPUT structure size = 40 bytes
const INPUT_STRUCT_SIZE_X64 = 40;

const VK_MAP = {
  BACKSPACE: 0x08,
  BS: 0x08,
  TAB: 0x09,
  ENTER: 0x0d,
  RETURN: 0x0d,
  SHIFT: 0x10,
  CTRL: 0x11,
  CONTROL: 0x11,
  ALT: 0x12,
  CAPSLOCK: 0x14,
  CAPS: 0x14,
  ESCAPE: 0x1b,
  ESC: 0x1b,
  SPACE: 0x20,
  PAGEUP: 0x21,
  PGUP: 0x21,
  PAGEDOWN: 0x22,
  PGDN: 0x22,
  END: 0x23,
  HOME: 0x24,
  LEFT: 0x25,
  UP: 0x26,
  RIGHT: 0x27,
  DOWN: 0x28,
  PRINTSCREEN: 0x2c,
  PRTSC: 0x2c,
  INSERT: 0x2d,
  INS: 0x2d,
  DELETE: 0x2e,
  DEL: 0x2e,
  LWIN: 0x5b,
  WIN: 0x5b,
  RWIN: 0x5c,
  APPS: 0x5d,
  MENU: 0x5d,
  F1: 0x70,
  F2: 0x71,
  F3: 0x72,
  F4: 0x73,
  F5: 0x74,
  F6: 0x75,
  F7: 0x76,
  F8: 0x77,
  F9: 0x78,
  F10: 0x79,
  F11: 0x7a,
  F12: 0x7b,
  VOLUME_MUTE: 0xad,
  VOLUME_DOWN: 0xae,
  VOLUME_UP: 0xaf,
  MEDIA_NEXT: 0xb0,
  MEDIA_PREV: 0xb1,
  MEDIA_PLAY_PAUSE: 0xb3,
  ";": 0xba,
  "=": 0xbb,
  ",": 0xbc,
  "-": 0xbd,
  ".": 0xbe,
  "/": 0xbf,
  "`": 0xc0,
  "[": 0xdb,
  "\\": 0xdc,
  "]": 0xdd,
  "'": 0xde
};

function buildMouseInputBuffer({ dx = 0, dy = 0, mouseData = 0, dwFlags = 0 }) {
  const buf = Buffer.alloc(INPUT_STRUCT_SIZE_X64);
  buf.writeUInt32LE(INPUT_MOUSE, 0);
  buf.writeInt32LE(Math.trunc(dx), 8);
  buf.writeInt32LE(Math.trunc(dy), 12);
  buf.writeInt32LE(Math.trunc(mouseData), 16);
  buf.writeUInt32LE(dwFlags >>> 0, 20);
  return buf;
}

function buildKeyInputBuffer({ wVk = 0, wScan = 0, dwFlags = 0 }) {
  const buf = Buffer.alloc(INPUT_STRUCT_SIZE_X64);
  buf.writeUInt32LE(INPUT_KEYBOARD, 0);
  buf.writeUInt16LE(wVk, 8);
  buf.writeUInt16LE(wScan, 10);
  buf.writeUInt32LE(dwFlags >>> 0, 12);
  return buf;
}

class RemoteInputController {
  constructor() {
    this.available = false;
    this.SendInput = null;
    this.LockWorkStation = null;

    if (process.platform === "win32" && process.arch === "x64") {
      try {
        const koffi = require("koffi");
        const user32 = koffi.load("user32.dll");
        this.SendInput = user32.func(
          "uint32_t __stdcall SendInput(uint32_t cInputs, void *pInputs, int cbSize)"
        );
        this.LockWorkStation = user32.func("bool __stdcall LockWorkStation()");
        this.available = true;
      } catch {
        this.available = false;
      }
    }
  }

  sendRaw(buffers) {
    if (!this.available || !this.SendInput || buffers.length === 0) return 0;
    const combined = Buffer.concat(buffers);
    return this.SendInput(buffers.length, combined, INPUT_STRUCT_SIZE_X64);
  }

  moveMouse(dx, dy) {
    return this.sendRaw([
      buildMouseInputBuffer({ dx, dy, dwFlags: MOUSEEVENTF_MOVE })
    ]);
  }

  clickMouse(button = "left") {
    if (button === "right") {
      return this.sendRaw([
        buildMouseInputBuffer({ dwFlags: MOUSEEVENTF_RIGHTDOWN }),
        buildMouseInputBuffer({ dwFlags: MOUSEEVENTF_RIGHTUP })
      ]);
    }
    if (button === "middle") {
      return this.sendRaw([
        buildMouseInputBuffer({ dwFlags: MOUSEEVENTF_MIDDLEDOWN }),
        buildMouseInputBuffer({ dwFlags: MOUSEEVENTF_MIDDLEUP })
      ]);
    }
    return this.sendRaw([
      buildMouseInputBuffer({ dwFlags: MOUSEEVENTF_LEFTDOWN }),
      buildMouseInputBuffer({ dwFlags: MOUSEEVENTF_LEFTUP })
    ]);
  }

  scrollMouse(deltaY) {
    return this.sendRaw([
      buildMouseInputBuffer({ mouseData: deltaY * 120, dwFlags: MOUSEEVENTF_WHEEL })
    ]);
  }

  tapVirtualKey(keyName) {
    const upper = String(keyName || "").toUpperCase();
    const vk = VK_MAP[upper] ?? (upper.length === 1 ? upper.charCodeAt(0) : 0);
    if (!vk) return 0;
    return this.sendRaw([
      buildKeyInputBuffer({ wVk: vk, dwFlags: 0 }),
      buildKeyInputBuffer({ wVk: vk, dwFlags: KEYEVENTF_KEYUP })
    ]);
  }

  typeText(text) {
    const buffers = [];
    for (const ch of String(text || "")) {
      if (ch === "\r") continue;
      if (ch === "\n") {
        buffers.push(buildKeyInputBuffer({ wVk: VK_MAP.ENTER, dwFlags: 0 }));
        buffers.push(buildKeyInputBuffer({ wVk: VK_MAP.ENTER, dwFlags: KEYEVENTF_KEYUP }));
        continue;
      }
      const code = ch.charCodeAt(0);
      buffers.push(buildKeyInputBuffer({ wScan: code, dwFlags: KEYEVENTF_UNICODE }));
      buffers.push(
        buildKeyInputBuffer({
          wScan: code,
          dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP
        })
      );
    }
    return this.sendRaw(buffers);
  }

  sendShortcut(keys = []) {
    const codes = keys
      .map((k) => {
        const upper = String(k).toUpperCase();
        return VK_MAP[upper] ?? (upper.length === 1 ? upper.charCodeAt(0) : 0);
      })
      .filter(Boolean);
    if (!codes.length) return 0;

    const down = codes.map((wVk) => buildKeyInputBuffer({ wVk, dwFlags: 0 }));
    const up = [...codes]
      .reverse()
      .map((wVk) => buildKeyInputBuffer({ wVk, dwFlags: KEYEVENTF_KEYUP }));
    return this.sendRaw([...down, ...up]);
  }

  lockScreen() {
    if (!this.available || !this.LockWorkStation) return false;
    return Boolean(this.LockWorkStation());
  }
}

module.exports = {
  RemoteInputController,
  buildMouseInputBuffer,
  buildKeyInputBuffer,
  INPUT_STRUCT_SIZE_X64,
  VK_MAP
};
