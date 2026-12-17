const announcer = document.getElementById("live-announcer");
const permissionDialog = document.getElementById("permission-dialog");
const openDialogBtn = document.getElementById("open-permission-demo");
const acceptDemoBtn = document.getElementById("accept-demo-btn");
const rejectDemoBtn = document.getElementById("reject-demo-btn");

const toggleMirrorBtn = document.getElementById("toggle-mirror-btn");
const toggleRemoteBtn = document.getElementById("toggle-remote-btn");
const phoneMirrorView = document.getElementById("phone-mirror-view");
const phoneScreenContent = document.getElementById("phone-screen-content");
const laptopSessionLabel = document.getElementById("laptop-session-label");

let mirrorEnabled = true;
let remoteEnabled = true;

function showToast(message) {
  announcer.innerHTML = "";
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  announcer.appendChild(toast);

  window.setTimeout(() => {
    if (toast.parentNode === announcer) {
      announcer.removeChild(toast);
    }
  }, 2600);
}

// Click-to-copy color tokens
document.querySelectorAll(".swatch-card").forEach((button) => {
  button.addEventListener("click", async () => {
    const hex = button.getAttribute("data-copy");
    if (!hex) return;

    try {
      await navigator.clipboard.writeText(hex);
      showToast(`Copied ${hex} to clipboard`);
    } catch {
      showToast(`Selected color token: ${hex}`);
    }
  });
});

// Two-way permission modal demo using native <dialog>
openDialogBtn.addEventListener("click", () => {
  permissionDialog.showModal();
});

acceptDemoBtn.addEventListener("click", () => {
  permissionDialog.close();
  showToast("Connection approved! Waiting for mobile device confirmation.");
});

rejectDemoBtn.addEventListener("click", () => {
  permissionDialog.close();
  showToast("Connection request rejected. No device access granted.");
});

// Private Mode interactive simulation
function renderMockupState() {
  toggleMirrorBtn.setAttribute("aria-pressed", String(mirrorEnabled));
  toggleMirrorBtn.textContent = `Mirroring: ${mirrorEnabled ? "ON" : "OFF"}`;

  toggleRemoteBtn.setAttribute("aria-pressed", String(remoteEnabled));
  toggleRemoteBtn.textContent = `Remote Control: ${remoteEnabled ? "ON" : "OFF"}`;

  if (mirrorEnabled) {
    phoneMirrorView.classList.remove("is-paused");
    phoneScreenContent.innerHTML = `
      <p class="phone-time">22:25</p>
      <p class="phone-title">Android Device</p>
      <div class="phone-tile">Wi-Fi Local Link &bull; Active</div>
      <div class="phone-tile">Native Resolution Preserved</div>
      <div class="phone-tile">Remote Input: ${remoteEnabled ? "Ready" : "Paused"}</div>
    `;
    laptopSessionLabel.textContent = "Mirroring Active (9:16 Aspect Preserved)";
  } else {
    phoneMirrorView.classList.add("is-paused");
    phoneScreenContent.innerHTML = `
      <p class="phone-time">&#128274;</p>
      <p class="phone-title">Private Mode Active</p>
      <div class="phone-tile">Screen Mirroring Paused</div>
      <div class="phone-tile">Remote Control: ${remoteEnabled ? "Still Active" : "Paused"}</div>
    `;
    laptopSessionLabel.textContent = remoteEnabled
      ? "Mirroring Off • Remote Keyboard/Mouse Active"
      : "Session Idle • All Channels Paused";
  }
}

toggleMirrorBtn.addEventListener("click", () => {
  mirrorEnabled = !mirrorEnabled;
  renderMockupState();
});

toggleRemoteBtn.addEventListener("click", () => {
  remoteEnabled = !remoteEnabled;
  renderMockupState();
});

renderMockupState();
