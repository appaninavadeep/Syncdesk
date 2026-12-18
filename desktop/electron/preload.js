const { contextBridge, ipcRenderer, webUtils } = require("electron");

function subscribe(channel, callback) {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("syncdesk", {
  getState: () => ipcRenderer.invoke("syncdesk:get-state"),
  refreshQr: (preferredHost) => ipcRenderer.invoke("syncdesk:refresh-qr", preferredHost),
  respondPairing: (requestId, accepted) =>
    ipcRenderer.invoke("syncdesk:respond-pairing", { requestId, accepted }),
  disconnect: () => ipcRenderer.invoke("syncdesk:disconnect"),
  revokeDevice: (deviceId) => ipcRenderer.invoke("syncdesk:revoke-device", deviceId),
  updatePrivateMode: (partial) => ipcRenderer.invoke("syncdesk:update-private-mode", partial),
  startMirror: (opts) => ipcRenderer.invoke("syncdesk:start-mirror", opts),
  stopMirror: () => ipcRenderer.invoke("syncdesk:stop-mirror"),
  recheckTools: () => ipcRenderer.invoke("syncdesk:recheck-tools"),
  listAdbDevices: () => ipcRenderer.invoke("syncdesk:adb-devices"),
  discoverAdbMdns: () => ipcRenderer.invoke("syncdesk:adb-mdns"),
  enableAdbTcpIp: () => ipcRenderer.invoke("syncdesk:adb-tcpip"),
  setupUsbBridge: () => ipcRenderer.invoke("syncdesk:adb-reverse"),
  pairAdbWireless: (hostPort, code) =>
    ipcRenderer.invoke("syncdesk:adb-pair", { hostPort, code }),
  connectAdbWireless: (hostPort) =>
    ipcRenderer.invoke("syncdesk:adb-connect", hostPort),
  pickAndShareFile: () => ipcRenderer.invoke("syncdesk:pick-and-share-file"),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  shareFilePaths: (paths) => ipcRenderer.invoke("syncdesk:share-file-paths", paths),
  removeOutgoingFile: (fileId) => ipcRenderer.invoke("syncdesk:remove-outgoing-file", fileId),
  openFilePath: (filePath) => ipcRenderer.invoke("syncdesk:open-file", filePath),
  openDownloadsFolder: () => ipcRenderer.invoke("syncdesk:open-downloads"),
  cancelTransfer: (transferId) => ipcRenderer.invoke("syncdesk:cancel-transfer", transferId),
  onPairingRequest: (cb) => subscribe("syncdesk:pairing-request", cb),
  onPairingRejected: (cb) => subscribe("syncdesk:pairing-rejected", cb),
  onConnectionChanged: (cb) => subscribe("syncdesk:connection-changed", cb),
  onPrivateModeChanged: (cb) => subscribe("syncdesk:private-mode", cb),
  onMirrorStatus: (cb) => subscribe("syncdesk:mirror-status", cb),
  onMirrorError: (cb) => subscribe("syncdesk:mirror-error", cb),
  onTransferUpdated: (cb) => subscribe("syncdesk:transfer-updated", cb),
  onQueueUpdated: (cb) => subscribe("syncdesk:queue-updated", cb)
});
