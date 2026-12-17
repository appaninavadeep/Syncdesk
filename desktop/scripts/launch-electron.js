const { spawn } = require("node:child_process");
const electronBinary = require("electron");

const env = { ...process.env };
// Ensure Electron runs as a desktop app even if launched from an Electron-based IDE terminal
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBinary, ["."], {
  stdio: "inherit",
  env
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
