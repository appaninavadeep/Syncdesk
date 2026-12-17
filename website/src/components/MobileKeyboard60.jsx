import { useState } from "react";

const KEYBOARD_ROWS = [
  [
    { id: "esc", label: "Esc", fnLabel: "`", w: 1, variant: "mod", vk: "ESCAPE", fnText: "`" },
    { id: "1", label: "1", shift: "!", fnLabel: "F1", w: 1, variant: "alpha", fnVk: "F1" },
    { id: "2", label: "2", shift: "@", fnLabel: "F2", w: 1, variant: "alpha", fnVk: "F2" },
    { id: "3", label: "3", shift: "#", fnLabel: "F3", w: 1, variant: "alpha", fnVk: "F3" },
    { id: "4", label: "4", shift: "$", fnLabel: "F4", w: 1, variant: "alpha", fnVk: "F4" },
    { id: "5", label: "5", shift: "%", fnLabel: "F5", w: 1, variant: "alpha", fnVk: "F5" },
    { id: "6", label: "6", shift: "^", fnLabel: "F6", w: 1, variant: "alpha", fnVk: "F6" },
    { id: "7", label: "7", shift: "&", fnLabel: "F7", w: 1, variant: "alpha", fnVk: "F7" },
    { id: "8", label: "8", shift: "*", fnLabel: "F8", w: 1, variant: "alpha", fnVk: "F8" },
    { id: "9", label: "9", shift: "(", fnLabel: "F9", w: 1, variant: "alpha", fnVk: "F9" },
    { id: "0", label: "0", shift: ")", fnLabel: "F10", w: 1, variant: "alpha", fnVk: "F10" },
    { id: "-", label: "-", shift: "_", fnLabel: "F11", w: 1, variant: "alpha", fnVk: "F11" },
    { id: "=", label: "=", shift: "+", fnLabel: "F12", w: 1, variant: "alpha", fnVk: "F12" },
    { id: "bs", label: "←", fnLabel: "Del", w: 2, variant: "mod", vk: "BACKSPACE", fnVk: "DELETE" }
  ],
  [
    { id: "tab", label: "Tab", w: 1.5, variant: "mod", vk: "TAB" },
    { id: "q", label: "Q", fnLabel: "Prev", w: 1, variant: "alpha", letter: true, fnVk: "MEDIA_PREV" },
    { id: "w", label: "W", fnLabel: "▲", w: 1, variant: "alpha", letter: true, fnVk: "UP" },
    { id: "e", label: "E", fnLabel: "Next", w: 1, variant: "alpha", letter: true, fnVk: "MEDIA_NEXT" },
    { id: "r", label: "R", fnLabel: "Play", w: 1, variant: "alpha", letter: true, fnVk: "MEDIA_PLAY_PAUSE" },
    { id: "t", label: "T", w: 1, variant: "alpha", letter: true },
    { id: "y", label: "Y", w: 1, variant: "alpha", letter: true },
    { id: "u", label: "U", w: 1, variant: "alpha", letter: true },
    { id: "i", label: "I", fnLabel: "Prt", w: 1, variant: "alpha", letter: true, fnVk: "PRINTSCREEN" },
    { id: "o", label: "O", fnLabel: "Vol-", w: 1, variant: "alpha", letter: true, fnVk: "VOLUME_DOWN" },
    { id: "p", label: "P", fnLabel: "Vol+", w: 1, variant: "alpha", letter: true, fnVk: "VOLUME_UP" },
    { id: "[", label: "[", shift: "{", fnLabel: "Mute", w: 1, variant: "alpha", fnVk: "VOLUME_MUTE" },
    { id: "]", label: "]", shift: "}", fnLabel: "Ins", w: 1, variant: "alpha", fnVk: "INSERT" },
    { id: "\\", label: "\\", shift: "|", w: 1.5, variant: "alpha" }
  ],
  [
    { id: "caps", label: "Caps", w: 1.75, variant: "mod", modToggle: "caps" },
    { id: "a", label: "A", fnLabel: "◀", w: 1, variant: "alpha", letter: true, fnVk: "LEFT" },
    { id: "s", label: "S", fnLabel: "▼", w: 1, variant: "alpha", letter: true, fnVk: "DOWN" },
    { id: "d", label: "D", fnLabel: "▶", w: 1, variant: "alpha", letter: true, fnVk: "RIGHT" },
    { id: "f", label: "F", w: 1, variant: "alpha", letter: true },
    { id: "g", label: "G", w: 1, variant: "alpha", letter: true },
    { id: "h", label: "H", w: 1, variant: "alpha", letter: true },
    { id: "j", label: "J", w: 1, variant: "alpha", letter: true },
    { id: "k", label: "K", w: 1, variant: "alpha", letter: true },
    { id: "l", label: "L", fnLabel: "Lock", w: 1, variant: "alpha", letter: true, fnAction: "lock" },
    { id: ";", label: ";", shift: ":", fnLabel: "Home", w: 1, variant: "alpha", fnVk: "HOME" },
    { id: "'", label: "'", shift: "\"", fnLabel: "End", w: 1, variant: "alpha", fnVk: "END" },
    { id: "enter", label: "↵", w: 2.25, variant: "mod", vk: "ENTER" }
  ],
  [
    { id: "lshift", label: "Shift", w: 2.25, variant: "mod", modToggle: "shift" },
    { id: "z", label: "Z", w: 1, variant: "alpha", letter: true },
    { id: "x", label: "X", w: 1, variant: "alpha", letter: true },
    { id: "c", label: "C", w: 1, variant: "alpha", letter: true },
    { id: "v", label: "V", w: 1, variant: "alpha", letter: true },
    { id: "b", label: "B", w: 1, variant: "alpha", letter: true },
    { id: "n", label: "N", w: 1, variant: "alpha", letter: true },
    { id: "m", label: "M", w: 1, variant: "alpha", letter: true },
    { id: ",", label: ",", shift: "<", fnLabel: "PgU", w: 1, variant: "alpha", fnVk: "PAGEUP" },
    { id: ".", label: ".", shift: ">", fnLabel: "PgD", w: 1, variant: "alpha", fnVk: "PAGEDOWN" },
    { id: "/", label: "/", shift: "?", w: 1, variant: "alpha" },
    { id: "rshift", label: "Shift", w: 2.75, variant: "mod", modToggle: "shift" }
  ],
  [
    { id: "lctrl", label: "Ctrl", w: 1.25, variant: "mod", modToggle: "ctrl" },
    { id: "win", label: "Win", w: 1.25, variant: "mod", modToggle: "win", tapVk: "LWIN" },
    { id: "lalt", label: "Alt", w: 1.25, variant: "mod", modToggle: "alt" },
    { id: "space", label: "SYNCDESK", w: 6.25, variant: "alpha", vk: "SPACE" },
    { id: "ralt", label: "Alt", w: 1.25, variant: "mod", modToggle: "alt" },
    { id: "fn", label: "Fn", w: 1.25, variant: "mod", modToggle: "fn" },
    { id: "menu", label: "☰", w: 1.25, variant: "mod", vk: "APPS" },
    { id: "rctrl", label: "Ctrl", w: 1.25, variant: "mod", modToggle: "ctrl" }
  ]
];

export default function MobileKeyboard60({ onSend }) {
  const [mods, setMods] = useState({
    shift: false,
    caps: false,
    ctrl: false,
    alt: false,
    win: false,
    fn: false
  });
  const [textDraft, setTextDraft] = useState("");
  const [wideMode, setWideMode] = useState(false);

  const toggleMod = (name) => {
    setMods((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const handleKeyPress = (key) => {
    // Handle modifier keys (Shift, Caps, Ctrl, Alt, Win, Fn)
    if (key.modToggle) {
      // If user taps Win again while armed, send standalone Windows Start tap and disarm
      if (key.modToggle === "win" && mods.win) {
        onSend({ type: "remote:key", key: "LWIN" });
        setMods((prev) => ({ ...prev, win: false }));
        return;
      }
      toggleMod(key.modToggle);
      return;
    }

    // Handle Fn secondary layer (F1-F12, Arrows, Volume, Media, Lock, PrintScreen, Home/End)
    if (mods.fn) {
      if (key.fnAction === "lock") {
        onSend({ type: "remote:lock" });
        setMods((prev) => ({ ...prev, fn: false }));
        return;
      }
      if (key.fnVk) {
        if (mods.ctrl || mods.alt || mods.shift || mods.win) {
          const combo = [];
          if (mods.ctrl) combo.push("CTRL");
          if (mods.alt) combo.push("ALT");
          if (mods.shift) combo.push("SHIFT");
          if (mods.win) combo.push("LWIN");
          combo.push(key.fnVk);
          onSend({ type: "remote:shortcut", keys: combo });
          setMods((prev) => ({ ...prev, ctrl: false, alt: false, shift: false, win: false }));
        } else {
          onSend({ type: "remote:key", key: key.fnVk });
        }
        return;
      }
      if (key.fnText) {
        onSend({ type: "remote:text", text: key.fnText });
        return;
      }
    }

    // Modifier combo shortcut (Ctrl+C, Alt+Tab, Win+D, Ctrl+Shift+Esc, etc.)
    const hasComboMod = mods.ctrl || mods.alt || mods.win;
    const baseVk = key.vk || (key.letter ? key.label.toUpperCase() : key.label);
    if (hasComboMod) {
      const combo = [];
      if (mods.ctrl) combo.push("CTRL");
      if (mods.alt) combo.push("ALT");
      if (mods.win) combo.push("LWIN");
      if (mods.shift) combo.push("SHIFT");
      combo.push(baseVk);
      onSend({ type: "remote:shortcut", keys: combo });
      setMods((prev) => ({ ...prev, ctrl: false, alt: false, win: false, shift: false }));
      return;
    }

    // Special standalone key (Enter, Backspace, Tab, Esc, Space, Menu)
    if (key.vk) {
      if (mods.shift && key.vk !== "SPACE") {
        onSend({ type: "remote:shortcut", keys: ["SHIFT", key.vk] });
        setMods((prev) => ({ ...prev, shift: false }));
      } else {
        onSend({ type: "remote:key", key: key.vk });
      }
      return;
    }

    // Printable character with Shift / CapsLock awareness
    let outChar = key.label;
    if (key.letter) {
      const upper = mods.shift !== mods.caps;
      outChar = upper ? key.label.toUpperCase() : key.label.toLowerCase();
    } else if (mods.shift && key.shift) {
      outChar = key.shift;
    }

    onSend({ type: "remote:text", text: outChar });
    if (mods.shift) {
      setMods((prev) => ({ ...prev, shift: false }));
    }
  };

  const upperLetters = mods.shift !== mods.caps;

  return (
    <div className="kb60-wrapper">
      <div className="kb60-header">
        <div className="kb60-mod-leds">
          {[
            ["caps", "CAPS"],
            ["shift", "SHIFT"],
            ["ctrl", "CTRL"],
            ["alt", "ALT"],
            ["win", "WIN"],
            ["fn", "FN"]
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`kb60-led ${mods[k] ? "is-on" : ""}`}
              onClick={() => toggleMod(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setWideMode((v) => !v)}
        >
          {wideMode ? "Compact Fit" : "Wide Keys"}
        </button>
      </div>

      {/* Quick 1-Tap PC Shortcuts & Arrow Cluster */}
      <div className="kb60-quickbar">
        <button type="button" onClick={() => onSend({ type: "remote:shortcut", keys: ["CTRL", "C"] })}>
          Ctrl+C
        </button>
        <button type="button" onClick={() => onSend({ type: "remote:shortcut", keys: ["CTRL", "V"] })}>
          Ctrl+V
        </button>
        <button type="button" onClick={() => onSend({ type: "remote:shortcut", keys: ["CTRL", "Z"] })}>
          Ctrl+Z
        </button>
        <button type="button" onClick={() => onSend({ type: "remote:shortcut", keys: ["ALT", "TAB"] })}>
          Alt+Tab
        </button>
        <button type="button" onClick={() => onSend({ type: "remote:shortcut", keys: ["LWIN", "D"] })}>
          Desktop
        </button>
        <button type="button" onClick={() => onSend({ type: "remote:key", key: "LEFT" })}>
          &#9664;
        </button>
        <button type="button" onClick={() => onSend({ type: "remote:key", key: "UP" })}>
          &#9650;
        </button>
        <button type="button" onClick={() => onSend({ type: "remote:key", key: "DOWN" })}>
          &#9660;
        </button>
        <button type="button" onClick={() => onSend({ type: "remote:key", key: "RIGHT" })}>
          &#9654;
        </button>
      </div>

      {/* 60% Pudding-Keycap Cyan RGB Mechanical Deck */}
      <div className={`kb60-scroll ${wideMode ? "is-wide" : ""}`}>
        <div className="kb60-chassis" role="group" aria-label="Wireless 60% Mechanical Keyboard">
          {KEYBOARD_ROWS.map((row, rowIdx) => (
            <div className="kb60-row" key={rowIdx}>
              {row.map((key) => {
                const isModActive = key.modToggle ? mods[key.modToggle] : false;
                const displayMain =
                  mods.fn && key.fnLabel
                    ? key.fnLabel
                    : key.letter
                      ? upperLetters
                        ? key.label.toUpperCase()
                        : key.label.toLowerCase()
                      : mods.shift && key.shift
                        ? key.shift
                        : key.label;
                const displaySub =
                  mods.fn ? "" : key.fnLabel || (key.shift && !key.letter ? key.shift : "");

                return (
                  <button
                    key={key.id}
                    type="button"
                    style={{ flex: key.w }}
                    className={`kb60-key is-${key.variant} ${isModActive ? "is-armed" : ""} ${
                      mods.fn && (key.fnVk || key.fnLabel) ? "is-fn-lit" : ""
                    }`}
                    onClick={() => handleKeyPress(key)}
                  >
                    <span className="kb60-main">{displayMain}</span>
                    {displaySub && <span className="kb60-sub">{displaySub}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Optional Full-Phrase Text Input */}
      <div className="cta-row" style={{ marginTop: "0.35rem" }}>
        <input
          id="m-kbd"
          className="kb60-phrase-input"
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && textDraft) {
              e.preventDefault();
              onSend({ type: "remote:text", text: textDraft });
              setTextDraft("");
            }
          }}
          placeholder="Or paste / type a full sentence..."
        />
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            if (textDraft) onSend({ type: "remote:text", text: textDraft });
            setTextDraft("");
          }}
        >
          Send Text
        </button>
      </div>
    </div>
  );
}
