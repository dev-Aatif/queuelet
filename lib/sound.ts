let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

/**
 * Resumes Web Audio and triggers a 1-sample silent buffer inside a user gesture
 * so iOS Safari and mobile Chrome unlock audio output reliably.
 */
export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

/**
 * Installs one-time global gesture listeners to unlock Web Audio on first tap/key.
 */
export function installGlobalAudioUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};

  const events: (keyof WindowEventMap)[] = ['pointerdown', 'touchstart', 'keydown'];
  let disposed = false;

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    for (const ev of events) {
      window.removeEventListener(ev, handleGesture);
    }
  };

  function handleGesture() {
    unlockAudio();
    if (audioCtx?.state === 'running') {
      cleanup();
    }
  }

  for (const ev of events) {
    window.addEventListener(ev, handleGesture, { passive: true });
  }

  return cleanup;
}

async function ensureRunningContext(): Promise<AudioContext | null> {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return null;
    }
  }
  return ctx.state === 'running' ? ctx : null;
}

/**
 * Plays a clear 3-note chime and triggers mobile vibration when a guest is called.
 */
export async function playCalledChime(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([140, 70, 140]);
    }
    const ctx = await ensureRunningContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880]; // D5 -> F#5 -> A5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.12;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.34, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  } catch {
    // Ignore audio playback errors
  }
}

/**
 * Plays a warm 2-note arrival chime on the business desk when a new guest joins.
 */
export async function playNewGuestPop(): Promise<void> {
  try {
    const ctx = await ensureRunningContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // C5 -> E5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.09;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.26, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  } catch {
    // Ignore audio playback errors
  }
}

/**
 * Plays a crisp confirmation tone when staff calls a guest or toggles desk audio on.
 */
export async function playDeskCallBeep(): Promise<void> {
  try {
    const ctx = await ensureRunningContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now); // A5

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  } catch {
    // Ignore audio playback errors
  }
}
