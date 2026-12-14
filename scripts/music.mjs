// An upbeat 120 bpm track made on the machine (no samples, no licence): kick, hats, bass and chord stabs
// on F–Dm–Bb–C, so every scene cut (each 2 s bar) lands on the one. Writes out/music.wav.
import { mkdirSync, writeFileSync } from "node:fs";

const LEN = Number(process.env.LEN ?? 34), RATE = 44100, BPM = 120;
const beat = 60 / BPM, bar = beat * 4, n = Math.round(LEN * RATE);
const L = new Float32Array(n), R = new Float32Array(n);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const chords = [[65, 69, 72], [62, 65, 69], [58, 62, 65], [60, 64, 67]]; // F, Dm, Bb, C
let seed = 1; const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;

function add(t0, len, pan, fn) {
  for (let i = Math.max(0, Math.round(t0 * RATE)); i < Math.min(n, Math.round((t0 + len) * RATE)); i++) {
    const v = fn(i / RATE - t0); L[i] += v * (1 - pan); R[i] += v * pan;
  }
}
const kick = (t0) => add(t0, 0.4, 0.5, (t) => Math.sin(2 * Math.PI * (45 * t + 90 * (1 - Math.exp(-28 * t)) / 28)) * Math.exp(-7 * t) * 0.55);
const hat = (t0, g) => add(t0, 0.06, 0.62, (t) => noise() * Math.exp(-70 * t) * g);
const clap = (t0) => add(t0, 0.2, 0.45, (t) => noise() * Math.exp(-22 * t) * 0.16);
const bass = (m, t0, len) => add(t0, len, 0.5, (t) => {
  const f = hz(m), env = Math.min(1, t / 0.01) * Math.min(1, (len - t) / 0.03);
  return (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t)) * env * 0.2;
});
const stab = (notes, t0, len, g) => notes.forEach((m, k) => [-0.08, 0.08].forEach((det) => add(t0, len + 0.3, 0.5 + det * 3 + (k - 1) * 0.1, (t) => {
  const f = hz(m) * 2 ** (det / 12), env = Math.min(1, t / 0.008) * Math.exp(-3.2 * t);
  let s = 0; for (let h = 1; h <= 6; h++) s += Math.sin(2 * Math.PI * f * h * t) / h; // soft saw
  return s * env * g;
})));
const pluck = (m, t0, pan) => add(t0, 0.5, pan, (t) => Math.sin(2 * Math.PI * hz(m) * t) * Math.min(1, t / 0.003) * Math.exp(-9 * t) * 0.07);

const bars = Math.ceil(LEN / bar);
for (let b = 0; b < bars; b++) {
  const t = b * bar, c = chords[b % 4], intro = b === 0, outro = t > LEN - 4;
  for (let q = 0; q < 4; q++) {
    if (!intro || q >= 2) kick(t + q * beat);
    if (!intro && (q === 1 || q === 3)) clap(t + q * beat);
    if (!outro) for (const e of [0.5, 0.75]) hat(t + (q + e) * beat, e === 0.5 ? 0.06 : 0.03);
  }
  if (!intro) for (let e = 0; e < 8; e++) bass(c[0] - 24 + (e % 4 === 3 ? 12 : 0), t + e * beat / 2, beat / 2 - 0.02);
  stab(c, t, beat * 1.5, 0.028);
  stab(c, t + beat * 2.5, beat, 0.02);
  const arp = [c[0] + 12, c[1] + 12, c[2] + 12, c[1] + 12];
  if (b > 1 && !outro) for (let s = 0; s < 8; s++) pluck(arp[s % 4], t + s * beat / 2, s % 2 ? 0.72 : 0.28);
}
// last chord rings out over the share card
stab(chords[0].map((m) => m + 12).concat(chords[0]), Math.floor(LEN / bar) * bar, 2, 0.03);

let peak = 0;
for (let i = 0; i < n; i++) {
  const t = i / RATE, g = Math.min(1, t / 0.05, (LEN - t) / 2);
  L[i] = Math.tanh(L[i] * g * 1.3); R[i] = Math.tanh(R[i] * g * 1.3);
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = 0.89 / peak;
const buf = Buffer.alloc(44 + n * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(RATE, 24);
buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) {
  buf.writeInt16LE(Math.round(L[i] * norm * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(R[i] * norm * 32767), 46 + i * 4);
}
mkdirSync(new URL("../out/", import.meta.url), { recursive: true });
writeFileSync(new URL("../out/music.wav", import.meta.url), buf);
console.log("→ out/music.wav", LEN, "s");
