/** Tiny synthesized sound effects. No audio files, no external assets. */
let ctx: AudioContext | null = null;
let last = 0;

function audio() {
  if (typeof window === "undefined") return null;
  try {
    ctx ||= new (
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext
    )();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  start: number,
  length: number,
  volume: number,
  type: OscillatorType = "sine",
) {
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, a.currentTime + start);
  osc.frequency.exponentialRampToValueAtTime(
    freq * 1.25,
    a.currentTime + start + length,
  );
  gain.gain.setValueAtTime(0.0001, a.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(volume, a.currentTime + start + 0.01);
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    a.currentTime + start + length,
  );
  osc.connect(gain).connect(a.destination);
  osc.start(a.currentTime + start);
  osc.stop(a.currentTime + start + length + 0.02);
}

export type SoundName = "click" | "buy" | "golden" | "achievement" | "graduate";
export function play(name: SoundName) {
  const now = performance.now();
  // Rapid clicking shouldn't stack dozens of oscillators.
  if (name === "click" && now - last < 45) return;
  last = now;
  switch (name) {
    case "click":
      tone(420 + Math.random() * 90, 0, 0.07, 0.05, "triangle");
      break;
    case "buy":
      tone(660, 0, 0.07, 0.05, "square");
      tone(990, 0.06, 0.09, 0.04, "square");
      break;
    case "golden":
      [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.06, 0.16, 0.05));
      break;
    case "achievement":
      [523, 659, 784].forEach((f, i) =>
        tone(f, i * 0.08, 0.2, 0.05, "triangle"),
      );
      break;
    case "graduate":
      [392, 523, 659, 784, 1047].forEach((f, i) =>
        tone(f, i * 0.12, 0.3, 0.05, "triangle"),
      );
      break;
  }
}
