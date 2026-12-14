// Draws wrapped.html frame by frame with the stats, makes music as long as the video, and writes the mp4.
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, rmSync } from "node:fs";
import { chromium } from "playwright";
import { music } from "./music.mjs";

const at = (p) => new URL(`../${p}`, import.meta.url).pathname;
const require = createRequire(import.meta.url);

// System ffmpeg if there is one, else the copy that came with npm install.
export function ffmpeg() {
  if (spawnSync("ffmpeg", ["-version"]).status === 0) return "ffmpeg";
  try { return require("ffmpeg-static"); } catch { throw new Error("ffmpeg not found"); }
}

// Installed Chrome first (no download), then Playwright's Chromium, installing it once if it's missing.
async function browser() {
  for (const opts of [{ channel: "chrome" }, {}]) {
    try { return await chromium.launch(opts); } catch {}
  }
  execFileSync(process.execPath, [require.resolve("playwright/cli"), "install", "chromium"], { stdio: "inherit" });
  return chromium.launch();
}

export async function render(stats, { out = at("out/agent-wrapped.mp4"), check } = {}) {
  const b = await browser();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto("file://" + at("wrapped.html"));
  const dur = await p.evaluate((s) => { window.setStats(s); return window.DURATION; }, stats);
  if (check) {
    for (const t of check) {
      await p.evaluate((t) => window.render(t), t);
      await p.screenshot({ path: at(`out/check-${t}.png`) });
    }
    await b.close();
    return { dur };
  }
  const fps = 30, dir = at("out/frames/");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const n = Math.round(dur * fps);
  for (let i = 0; i < n; i++) {
    await p.evaluate((t) => window.render(t), i / fps);
    await p.screenshot({ path: `${dir}${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 95 });
    if (i % 300 === 0) process.stderr.write(`frame ${i}/${n}\n`);
  }
  await b.close();
  const wav = music(dur);
  execFileSync(ffmpeg(), ["-v", "error", "-y", "-framerate", String(fps), "-i", `${dir}%05d.jpg`, "-i", wav,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "slow", "-c:a", "aac", "-b:a", "192k",
    "-shortest", "-movflags", "+faststart", out]);
  rmSync(dir, { recursive: true, force: true });
  return { dur, out };
}
