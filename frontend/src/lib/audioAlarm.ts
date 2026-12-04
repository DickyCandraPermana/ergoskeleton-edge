// Web Audio API synthesized CCTV alert chime + Browser Notification helpers

let audioCtx: AudioContext | null = null;
let lastAlarmAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  return audioCtx;
}

export async function unlockAudioContext(): Promise<void> {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      // Ignore browser autoplay block until user interacts
    }
  }
}

export function playFallAlertChime(options?: {
  muted?: boolean;
  cooldownMs?: number;
  force?: boolean;
}): boolean {
  const muted = options?.muted ?? false;
  const cooldownMs = options?.cooldownMs ?? 4500;
  const force = options?.force ?? false;

  if (muted) return false;
  const now = Date.now();
  if (!force && now - lastAlarmAt < cooldownMs) {
    return false;
  }

  const ctx = getAudioContext();
  if (!ctx) return false;

  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  lastAlarmAt = now;
  const start = ctx.currentTime;

  // Two-pulse CCTV emergency chime: 880 Hz -> 660 Hz -> 990 Hz
  const pattern = [
    { offset: 0, dur: 0.14, freq: 880 },
    { offset: 0.17, dur: 0.14, freq: 660 },
    { offset: 0.34, dur: 0.22, freq: 987.77 },
  ];

  for (const step of pattern) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(step.freq, start + step.offset);

    gain.gain.setValueAtTime(0.0001, start + step.offset);
    gain.gain.exponentialRampToValueAtTime(0.24, start + step.offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + step.offset + step.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start + step.offset);
    osc.stop(start + step.offset + step.dur + 0.02);
  }

  return true;
}

export function playTestChime(): boolean {
  return playFallAlertChime({ muted: false, force: true });
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendFallBrowserNotification(title: string, body: string): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, {
      body,
      tag: "ergoskeleton-fall-alert",
    });
  } catch {
    // Ignore environments where Notification constructor is restricted
  }
}
