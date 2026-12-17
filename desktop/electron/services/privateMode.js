class PrivateModeController {
  constructor(initial = {}) {
    // SyncDesk Private Mode: mirroring is NEVER enabled automatically
    this.state = {
      mirroringEnabled: Boolean(initial.mirroringEnabled ?? false),
      remoteControlEnabled: Boolean(initial.remoteControlEnabled ?? true),
      fileSharingEnabled: Boolean(initial.fileSharingEnabled ?? true),
      paused: Boolean(initial.paused ?? false)
    };
  }

  getState() {
    return { ...this.state };
  }

  update(partial = {}) {
    if (typeof partial.mirroringEnabled === "boolean") {
      this.state.mirroringEnabled = partial.mirroringEnabled;
    }
    if (typeof partial.remoteControlEnabled === "boolean") {
      this.state.remoteControlEnabled = partial.remoteControlEnabled;
    }
    if (typeof partial.fileSharingEnabled === "boolean") {
      this.state.fileSharingEnabled = partial.fileSharingEnabled;
    }
    if (typeof partial.paused === "boolean") {
      this.state.paused = partial.paused;
    }
    return this.getState();
  }

  canMirror() {
    return this.state.mirroringEnabled && !this.state.paused;
  }

  canRemoteControl() {
    return this.state.remoteControlEnabled && !this.state.paused;
  }

  canShareFiles() {
    return this.state.fileSharingEnabled && !this.state.paused;
  }
}

module.exports = { PrivateModeController };
