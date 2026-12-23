// Utilidades compartidas de alertas en vivo (Sonido + Vibración + Notificaciones)
// para Meseros (/pedidos) y Cocina (/cocina).
// Usa doble motor: HTML5 <audio> con WAV generado en memoria (más confiable en iOS/Android)
// + Web Audio API como respaldo, con desbloqueo explícito en el primer toque.

export type AlertVariant = "kitchen" | "waiter" | "warning";
export type NotificationPermState = NotificationPermission | "unsupported";

let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;
const unlockListeners = new Set<(unlocked: boolean) => void>();

const wavUrlCache: Partial<Record<AlertVariant | "silent", string>> = {};
const audioEls: Partial<Record<AlertVariant | "silent", HTMLAudioElement>> = {};

function notifyUnlockState(val: boolean) {
  if (audioUnlocked === val) return;
  audioUnlocked = val;
  unlockListeners.forEach((cb) => cb(val));
}

export function isAudioUnlocked(): boolean {
  return audioUnlocked;
}

export function subscribeAudioUnlocked(cb: (unlocked: boolean) => void): () => void {
  unlockListeners.add(cb);
  cb(audioUnlocked);
  return () => {
    unlockListeners.delete(cb);
  };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

type WavNote = { freq: number; startSec: number; durationSec: number; amp: number };

function buildWavDataUrl(totalSec: number, notes: WavNote[]): string {
  const sampleRate = 22050;
  const numSamples = Math.max(1, Math.floor(sampleRate * totalSec));
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (const n of notes) {
      if (t >= n.startSec && t <= n.startSec + n.durationSec) {
        const localT = t - n.startSec;
        const attack = Math.min(1, localT / 0.012);
        const decay = Math.exp((-4.2 * localT) / n.durationSec);
        const fundamental = Math.sin(2 * Math.PI * n.freq * localT);
        const harmonic = 0.28 * Math.sin(2 * Math.PI * n.freq * 2 * localT);
        sample += n.amp * attack * decay * (fundamental + harmonic);
      }
    }
    const clamped = Math.max(-0.95, Math.min(0.95, sample));
    view.setInt16(44 + i * 2, Math.floor(clamped * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function getWavUrl(variant: AlertVariant | "silent"): string {
  if (wavUrlCache[variant]) return wavUrlCache[variant]!;
  let url = "";
  if (variant === "silent") {
    url = buildWavDataUrl(0.05, []);
  } else if (variant === "kitchen") {
    url = buildWavDataUrl(1.05, [
      { freq: 987.77, startSec: 0, durationSec: 0.65, amp: 0.55 },
      { freq: 1318.51, startSec: 0.14, durationSec: 0.85, amp: 0.55 },
    ]);
  } else if (variant === "waiter") {
    url = buildWavDataUrl(1.05, [
      { freq: 880, startSec: 0, durationSec: 0.42, amp: 0.55 },
      { freq: 1108.73, startSec: 0.15, durationSec: 0.5, amp: 0.52 },
      { freq: 1318.51, startSec: 0.31, durationSec: 0.7, amp: 0.55 },
    ]);
  } else {
    url = buildWavDataUrl(0.6, [
      { freq: 659.25, startSec: 0, durationSec: 0.24, amp: 0.48 },
      { freq: 523.25, startSec: 0.22, durationSec: 0.34, amp: 0.45 },
    ]);
  }
  wavUrlCache[variant] = url;
  return url;
}

function getAudioElement(variant: AlertVariant | "silent"): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!audioEls[variant]) {
    const el = new Audio(getWavUrl(variant));
    el.preload = "auto";
    el.setAttribute("playsinline", "true");
    audioEls[variant] = el;
  }
  return audioEls[variant]!;
}

// Desbloquea tanto AudioContext (con buffer silencioso para iOS Safari) como <audio> HTML5.
export async function unlockAudio(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  let ok = false;

  try {
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      const silentBuf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
      if (ctx.state === "running") ok = true;
    }
  } catch {
    /* noop */
  }

  try {
    const silentEl = getAudioElement("silent");
    if (silentEl) {
      silentEl.currentTime = 0;
      await silentEl.play();
      silentEl.pause();
      silentEl.currentTime = 0;
      ok = true;
    }
    // Pre-cargar los sonidos principales
    getAudioElement("kitchen")?.load();
    getAudioElement("waiter")?.load();
    getAudioElement("warning")?.load();
  } catch {
    /* noop */
  }

  if (ok) notifyUnlockState(true);
  return ok;
}

export function registerAudioUnlockListener(): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => {
    void unlockAudio().then((unlocked) => {
      if (unlocked) {
        window.removeEventListener("pointerdown", handler);
        window.removeEventListener("touchstart", handler);
        window.removeEventListener("click", handler);
      }
    });
  };
  window.addEventListener("pointerdown", handler, { passive: true });
  window.addEventListener("touchstart", handler, { passive: true });
  window.addEventListener("click", handler, { passive: true });
  return () => {
    window.removeEventListener("pointerdown", handler);
    window.removeEventListener("touchstart", handler);
    window.removeEventListener("click", handler);
  };
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  delaySec: number,
  durationSec: number,
  type: OscillatorType,
  peakGain: number
) {
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, start + durationSec * 0.7);
  }
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export async function playAlertSound(variant: AlertVariant = "kitchen"): Promise<boolean> {
  // 1) Intentar con <audio> WAV (funciona mejor en celulares iOS/Android)
  try {
    const el = getAudioElement(variant);
    if (el) {
      el.currentTime = 0;
      await el.play();
      notifyUnlockState(true);
      return true;
    }
  } catch {
    /* fallback a AudioContext */
  }

  // 2) Respaldo con Web Audio API
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }
    if (ctx.state !== "running") return false;
    if (variant === "kitchen") {
      playTone(ctx, 987.77, 987.77, 0, 0.75, "sine", 0.55);
      playTone(ctx, 1318.51, 1318.51, 0.14, 1.0, "triangle", 0.45);
    } else if (variant === "waiter") {
      playTone(ctx, 880, 660, 0, 0.45, "sine", 0.6);
      playTone(ctx, 1108.73, 1108.73, 0.16, 0.55, "sine", 0.52);
      playTone(ctx, 1318.51, 1318.51, 0.32, 0.75, "triangle", 0.45);
    } else {
      playTone(ctx, 659.25, 523.25, 0, 0.25, "triangle", 0.4);
      playTone(ctx, 523.25, 440, 0.22, 0.32, "triangle", 0.35);
    }
    notifyUnlockState(true);
    return true;
  } catch {
    return false;
  }
}

export function vibrateDevice(pattern: number | number[] = [250, 100, 250]): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* noop */
  }
}

export function getNotificationPermission(): NotificationPermState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

const notificationListeners = new Set<() => void>();

export function subscribeNotificationPermission(onChange: () => void): () => void {
  notificationListeners.add(onChange);
  window.addEventListener("focus", onChange);
  return () => {
    notificationListeners.delete(onChange);
    window.removeEventListener("focus", onChange);
  };
}

export async function requestNotificationPermission(): Promise<NotificationPermState> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  try {
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return Notification.permission;
  } finally {
    notificationListeners.forEach((onChange) => onChange());
  }
}

export async function sendAppNotification(options: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  vibrate?: number[];
}): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const { title, body, tag, url = "/", vibrate } = options;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          icon: "/images/icon-192.png",
          badge: "/images/icon-192.png",
          tag,
          data: { url },
          ...(vibrate ? { vibrate } : {}),
        } as NotificationOptions);
        return;
      }
    }
    new Notification(title, {
      body,
      icon: "/images/icon-192.png",
      tag,
    });
  } catch {
    /* noop */
  }
}

export async function triggerStaffAlert(params: {
  soundEnabled: boolean;
  variant: AlertVariant;
  vibrationPattern: number[];
  title: string;
  body: string;
  tag?: string;
  url?: string;
}): Promise<void> {
  const { soundEnabled, variant, vibrationPattern, title, body, tag, url } = params;
  if (soundEnabled) {
    void playAlertSound(variant);
    vibrateDevice(vibrationPattern);
  }
  await sendAppNotification({
    title,
    body,
    tag,
    url,
    vibrate: soundEnabled ? vibrationPattern : undefined,
  });
}
