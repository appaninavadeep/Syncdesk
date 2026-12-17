export const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "Benefits", href: "#benefits" },
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Pricing", href: "#pricing" },
  { label: "Testimonials", href: "#testimonials" },
  { label: "FAQs", href: "#faqs" },
  { label: "Contact", href: "#contact" }
];

export const BENEFITS = [
  {
    title: "Local-First Speed",
    description:
      "Your smartphone and laptop communicate directly over your home or office Wi-Fi or USB—no cloud round-trips slowing down mouse moves or file transfers."
  },
  {
    title: "Zero Silent Access",
    description:
      "Both devices show explicit Accept or Reject prompts before pairing. Active sessions stay visible with one-click disconnect."
  },
  {
    title: "Two-Way Control",
    description:
      "Control your phone from your laptop keyboard and mouse, or flip roles and turn your phone into a wireless touchpad, keyboard, and media remote."
  },
  {
    title: "SyncDesk Private Mode",
    description:
      "Screen mirroring never starts automatically. Use your phone as a laptop remote or share files while keeping your mobile screen private."
  }
];

export const FEATURES = [
  {
    badge: "Discovery",
    title: "Automatic Nearby Discovery",
    description:
      "Uses local Wi-Fi mDNS service discovery and instant QR-code pairing so nearby devices find each other automatically without manual IP typing."
  },
  {
    badge: "Security",
    title: "Two-Way Device Permissions",
    description:
      "Mutual approval on both Windows and Android ensures neither device can connect silently. Manage or revoke paired devices anytime."
  },
  {
    badge: "Display",
    title: "Mobile Screen Mirroring",
    description:
      "Displays your Android screen on Windows while preserving native aspect ratio, portrait/landscape orientation, and adjustable zoom."
  },
  {
    badge: "Laptop → Mobile",
    title: "Operate Phone from Laptop",
    description:
      "Click, scroll, type, and navigate Android apps using your laptop mouse and keyboard via ADB and scrcpy integration."
  },
  {
    badge: "Mobile → Laptop",
    title: "Smartphone Remote Controller",
    description:
      "Turn your phone into a wireless touchpad, mouse, keyboard, presentation clicker, media/volume controller, and quick PC lock."
  },
  {
    badge: "Continuity",
    title: "Screen-Off Continuity",
    description:
      "Keep authorized sessions running when the physical display turns off where Android permits (requires phone to remain powered on)."
  },
  {
    badge: "Privacy",
    title: "SyncDesk Private Mode",
    description:
      "Toggle mirroring, remote input, and file sharing independently. Pause screen sharing or disconnect immediately."
  },
  {
    badge: "Files",
    title: "Two-Way File Sharing",
    description:
      "Send images, videos, and documents in both directions with file size details, live progress bars, and instant cancellation."
  },
  {
    badge: "Coming Soon",
    title: "Clipboard, Notifications & Telemetry",
    description:
      "Upcoming v2.0 upgrades include clipboard sync, permissioned notification mirror, connection history, battery telemetry, and theme switcher.",
    comingSoon: true
  }
];

export const STEPS = [
  {
    step: "01",
    title: "Launch on Both Devices",
    description:
      "Open SyncDesk on your Windows laptop and Android smartphone on the same Wi-Fi network (or plug in via USB)."
  },
  {
    step: "02",
    title: "Approve Two-Way Prompt",
    description:
      "When your nearby device appears—or after scanning the QR code—click Accept on both the laptop and phone."
  },
  {
    step: "03",
    title: "Control, Mirror & Share",
    description:
      "Use remote touchpad and file transfer immediately, and turn on Screen Mirroring manually whenever you need it."
  }
];

export const FAQS = [
  {
    question: "Can SyncDesk detect if my phone is exactly 5 cm from my laptop?",
    answer:
      "No consumer Wi-Fi or standard Bluetooth connection can measure an exact 5 cm distance reliably. Think of 5 cm as your desk setup scenario: SyncDesk uses automatic local Wi-Fi discovery (mDNS) and QR-code pairing so nearby devices connect reliably."
  },
  {
    question: "Does screen mirroring work if my phone is completely switched off?",
    answer:
      "No. A completely powered-off phone has no power to run Android or Wi-Fi. However, if your phone is powered on and only the display screen is turned off, SyncDesk supports continuing authorized ADB/scrcpy sessions or foreground-service remote features where Android permits."
  },
  {
    question: "Why does full laptop-to-mobile control use USB Debugging / scrcpy?",
    answer:
      "Android restricts apps from injecting touch and keyboard events into other apps for security. Enabling USB Debugging (or Wireless Debugging on Android 11+) allows SyncDesk's scrcpy/ADB engine to deliver smooth, low-latency mirroring and full keyboard/mouse control without rooting your phone."
  },
  {
    question: "Does my screen automatically appear on my laptop when I connect?",
    answer:
      "Never. SyncDesk Private Mode keeps mirroring off by default. You can use wireless mouse, keyboard, and file sharing completely without broadcasting your screen."
  },
  {
    question: "Does SyncDesk upload my files or screen to the cloud?",
    answer:
      "No. Core discovery, pairing, mirroring, remote control, and file transfers run directly over your local Wi-Fi or USB connection."
  }
];
