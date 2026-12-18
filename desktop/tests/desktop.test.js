const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { WebSocket } = require("ws");
const { SyncDesktopEngine } = require("../electron/services/syncEngine");
const {
  buildMouseInputBuffer,
  buildKeyInputBuffer,
  INPUT_STRUCT_SIZE_X64,
  VK_MAP
} = require("../electron/services/remoteInput");
const { ScrcpyManager } = require("../electron/services/scrcpyManager");
const { sanitizeFileName } = require("../electron/services/fileTransfer");
const { DiscoveryService } = require("../electron/services/discovery");

test("Two-way pairing, Private Mode gating, remote input dispatch, and file upload/download", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "syncdesk-test-"));
  const remoteCalls = [];
  const fakeRemoteInput = {
    available: true,
    moveMouse: (dx, dy) => remoteCalls.push(["moveMouse", dx, dy]),
    clickMouse: (btn) => remoteCalls.push(["clickMouse", btn]),
    scrollMouse: (d) => remoteCalls.push(["scrollMouse", d]),
    tapVirtualKey: (k) => remoteCalls.push(["tapVirtualKey", k]),
    typeText: (t) => remoteCalls.push(["typeText", t]),
    sendShortcut: (keys) => remoteCalls.push(["sendShortcut", keys]),
    lockScreen: () => remoteCalls.push(["lockScreen"])
  };

  const engine = new SyncDesktopEngine({
    dataDir: tmpDir,
    downloadDir: path.join(tmpDir, "downloads"),
    remoteInput: fakeRemoteInput,
    enableMdns: false
  });

  const ports = await engine.start({ wsPort: 0, filePort: 0 });
  const ws = new WebSocket(`ws://127.0.0.1:${ports.wsPort}`);

  try {
    // 1. Desktop should keep mirroring OFF by default (Private Mode)
    assert.equal(engine.privateMode.canMirror(), false);
    assert.equal(engine.privateMode.canRemoteControl(), true);

    const messages = [];
    ws.on("message", (buf) => messages.push(JSON.parse(buf.toString("utf8"))));

    await new Promise((resolve) => ws.once("open", resolve));

    // 2. Simulate Android sending pair:request
    const pairingPromise = new Promise((resolve) => {
      engine.once("pairing-request", (req) => resolve(req));
    });

    ws.send(
      JSON.stringify({
        type: "pair:request",
        deviceId: "android-pixel-1",
        deviceName: "Pixel Test Phone",
        verificationCode: "482910"
      })
    );

    const req = await pairingPromise;
    assert.equal(req.deviceName, "Pixel Test Phone");

    // 3. Desktop accepts, then Mobile accepts -> both must approve before token issued
    engine.wsServer.respondDesktopPairing(req.requestId, true);
    ws.send(
      JSON.stringify({
        type: "pair:mobile_decision",
        requestId: req.requestId,
        accepted: true
      })
    );

    await new Promise((r) => setTimeout(r, 80));
    const approvedMsg = messages.find((m) => m.type === "pair:approved");
    assert.ok(approvedMsg, "Expected pair:approved after mutual acceptance");
    const token = approvedMsg.token;

    // 4. Remote control works while mirroring stays OFF
    ws.send(JSON.stringify({ type: "remote:mouse_move", dx: 15, dy: -8 }));
    ws.send(JSON.stringify({ type: "remote:key", key: "MEDIA_PLAY_PAUSE" }));
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(remoteCalls, [
      ["moveMouse", 15, -8],
      ["tapVirtualKey", "MEDIA_PLAY_PAUSE"]
    ]);

    // 5. Pausing via Private Mode blocks remote commands
    engine.updatePrivateMode({ paused: true });
    ws.send(JSON.stringify({ type: "remote:mouse_click", button: "left" }));
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(remoteCalls.length, 2);
    assert.ok(messages.some((m) => m.type === "control:blocked"));

    // 6. Unpause and test Mobile -> Laptop file upload + Laptop -> Mobile file download
    engine.updatePrivateMode({ paused: false });
    const uploadRes = await fetch(`http://127.0.0.1:${ports.filePort}/files/upload`, {
      method: "POST",
      headers: {
        "x-syncdesk-device-id": "android-pixel-1",
        "x-syncdesk-token": token,
        "x-file-name": "../../secret/notes.txt"
      },
      body: "Hello SyncDesk File Transfer!"
    });
    assert.equal(uploadRes.status, 201);
    const uploadJson = await uploadRes.json();
    assert.equal(uploadJson.fileName, "notes.txt");

    // Unauthorized upload must fail with 401
    const unauthRes = await fetch(`http://127.0.0.1:${ports.filePort}/files/upload`, {
      method: "POST",
      headers: {
        "x-syncdesk-device-id": "android-pixel-1",
        "x-syncdesk-token": "wrong-token",
        "x-file-name": "bad.txt"
      },
      body: "blocked"
    });
    assert.equal(unauthRes.status, 401);

    // Browser CORS preflight must succeed with 204
    const corsRes = await fetch(`http://127.0.0.1:${ports.filePort}/files/upload`, {
      method: "OPTIONS"
    });
    assert.equal(corsRes.status, 204);
    assert.equal(corsRes.headers.get("access-control-allow-origin"), "*");

    // Queue outgoing file from Windows and download as Android
    const sampleOutPath = path.join(tmpDir, "laptop-doc.txt");
    fs.writeFileSync(sampleOutPath, "From Windows Laptop");
    const queued = engine.fileTransfer.queueOutgoingFile(sampleOutPath);

    const dlRes = await fetch(
      `http://127.0.0.1:${ports.filePort}/files/download/${queued.id}`,
      {
        headers: {
          "x-syncdesk-device-id": "android-pixel-1",
          "x-syncdesk-token": token
        }
      }
    );
    assert.equal(dlRes.status, 200);
    assert.equal(await dlRes.text(), "From Windows Laptop");

    // Completed download must be recorded as "completed", not prematurely cancelled
    await new Promise((r) => setTimeout(r, 30));
    const transfers = engine.fileTransfer.listTransfers();
    const dlRecord = transfers.find((t) => t.direction === "laptop-to-mobile");
    assert.equal(dlRecord?.status, "completed");

    assert.equal(engine.fileTransfer.removeOutgoingFile(queued.id), true);
    assert.equal(engine.fileTransfer.listOutgoingFiles().length, 0);
    assert.equal(engine.fileTransfer.queueOutgoingFile(tmpDir), null);

    // Percent-encoded Unicode upload filename decodes safely
    const unicodeRes = await fetch(`http://127.0.0.1:${ports.filePort}/files/upload`, {
      method: "POST",
      headers: {
        "x-syncdesk-device-id": "android-pixel-1",
        "x-syncdesk-token": token,
        "x-file-name": encodeURIComponent("résumé_test.txt")
      },
      body: "Unicode file body"
    });
    assert.equal(unicodeRes.status, 201);
    const unicodeJson = await unicodeRes.json();
    assert.equal(unicodeJson.fileName, "résumé_test.txt");
  } finally {
    ws.close();
    await engine.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Win32 SendInput structs, filename sanitization, and scrcpy args builder", () => {
  const mouseBuf = buildMouseInputBuffer({ dx: 10, dy: -5, dwFlags: 1 });
  const keyBuf = buildKeyInputBuffer({ wVk: 0x41, dwFlags: 0 });
  assert.equal(mouseBuf.length, INPUT_STRUCT_SIZE_X64);
  assert.equal(keyBuf.length, INPUT_STRUCT_SIZE_X64);
  assert.equal(sanitizeFileName("..\\..\\evil:file?.txt"), "evil_file_.txt");
  assert.equal(VK_MAP.F1, 0x70);
  assert.equal(VK_MAP.F12, 0x7b);
  assert.equal(VK_MAP.CAPSLOCK, 0x14);
  assert.equal(VK_MAP.PRINTSCREEN, 0x2c);
  assert.equal(VK_MAP.HOME, 0x24);
  assert.equal(VK_MAP.END, 0x23);

  const mgr = new ScrcpyManager();
  const args = mgr.buildArgs({
    serial: "emulator-5554",
    zoomLevel: 125,
    turnScreenOff: true,
    orientation: "landscape"
  });
  assert.ok(args.includes("--turn-screen-off"));
  assert.ok(args.includes("--max-size"));
  assert.ok(args.includes("1600"));
  assert.ok(args.includes("--capture-orientation=90"));
});

test("Mobile accepts first, Desktop accepts second -> socket is authenticated for remote control", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "syncdesk-order-"));
  const remoteCalls = [];
  const engine = new SyncDesktopEngine({
    dataDir: tmpDir,
    downloadDir: path.join(tmpDir, "downloads"),
    remoteInput: {
      available: true,
      moveMouse: (dx, dy) => remoteCalls.push(["moveMouse", dx, dy]),
      clickMouse: () => {},
      scrollMouse: () => {},
      tapVirtualKey: () => {},
      typeText: () => {},
      sendShortcut: () => {},
      lockScreen: () => {}
    },
    enableMdns: false
  });

  const ports = await engine.start({ wsPort: 0, filePort: 0 });
  const ws = new WebSocket(`ws://127.0.0.1:${ports.wsPort}`);

  try {
    const messages = [];
    ws.on("message", (buf) => messages.push(JSON.parse(buf.toString("utf8"))));
    await new Promise((resolve) => ws.once("open", resolve));

    const reqPromise = new Promise((resolve) => engine.once("pairing-request", resolve));
    ws.send(
      JSON.stringify({
        type: "pair:request",
        deviceId: "android-order-test",
        deviceName: "Galaxy Order Phone"
      })
    );
    const req = await reqPromise;

    // Mobile accepts FIRST
    ws.send(
      JSON.stringify({
        type: "pair:mobile_decision",
        requestId: req.requestId,
        accepted: true
      })
    );
    await new Promise((r) => setTimeout(r, 40));

    // Desktop accepts SECOND
    engine.wsServer.respondDesktopPairing(req.requestId, true);
    await new Promise((r) => setTimeout(r, 50));

    assert.ok(messages.some((m) => m.type === "pair:approved"));

    // Subsequent remote command MUST succeed (not fail with Authentication required)
    ws.send(JSON.stringify({ type: "remote:mouse_move", dx: 9, dy: 4 }));
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(remoteCalls, [["moveMouse", 9, 4]]);
    assert.equal(
      messages.some((m) => m.type === "error"),
      false
    );
  } finally {
    ws.close();
    await engine.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Discovery generates Smart Connect URL QR and ScrcpyManager rejects startMirroring without an ADB device", async () => {
  const discovery = new DiscoveryService({ wsPort: 4545, filePort: 4546 });
  const qr = await discovery.generateQrPayload("654321");
  assert.ok(qr.webPreviewUrl.startsWith("http://"));
  assert.ok(qr.webPreviewUrl.includes("/mobile?host="));
  assert.ok(qr.dataUrl.startsWith("data:image/png;base64,"));
  assert.equal(qr.payload.host.startsWith("169.254."), false);

  const scrcpy = new ScrcpyManager();
  scrcpy.listDevices = async () => [];
  const res = await scrcpy.startMirroring({});
  assert.equal(res.started, false);
  assert.match(res.error, /No Android USB or Wireless ADB device connected/);
});

test("Engine rejects EADDRINUSE cleanly and recovers on fallback ports without uncaught exception", async () => {
  const blocker = net.createServer();
  await new Promise((resolve) => blocker.listen(0, "0.0.0.0", resolve));
  const occupiedPort = blocker.address().port;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "syncdesk-eaddrinuse-"));
  const engine = new SyncDesktopEngine({
    dataDir: tmpDir,
    downloadDir: path.join(tmpDir, "downloads"),
    remoteInput: { available: false },
    enableMdns: false
  });

  try {
    await assert.rejects(
      () => engine.start({ wsPort: occupiedPort, filePort: 0 }),
      (err) => err && err.code === "EADDRINUSE"
    );

    const fallback = await engine.start({ wsPort: 0, filePort: 0 });
    assert.ok(fallback.wsPort > 0 && fallback.wsPort !== occupiedPort);
    assert.ok(fallback.filePort > 0);
  } finally {
    await engine.stop();
    await new Promise((resolve) => blocker.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
