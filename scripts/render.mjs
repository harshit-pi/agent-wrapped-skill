// Renders wrapped.html frame by frame with out/stats.json and joins it with out/music.wav into out/agent-wrapped.mp4.
// `--check 1 5 9` writes just those times as out/check-*.png.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { chromium } from "playwright";

const at = (p) => new URL(`../${p}`, import.meta.url).pathname;
const args = process.argv.slice(2);
const check = args[0] === "--check";
const stats = JSON.parse(readFileSync(at("out/stats.json")));
const fps = 30;

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto("file://" + at("wrapped.html"));
await p.evaluate((s) => window.setStats(s), stats);
const dur = await p.evaluate(() => window.DURATION);

if (check) {
  for (const t of args.slice(1).map(Number)) {
    await p.evaluate((t) => window.render(t), t);
    await p.screenshot({ path: at(`out/check-${t}.png`) });
  }
  await b.close();
  console.log("checks → out/check-*.png");
  process.exit(0);
}

const dir = at("out/frames/");
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const n = Math.round(dur * fps);
for (let i = 0; i < n; i++) {
  await p.evaluate((t) => window.render(t), i / fps);
  await p.screenshot({ path: `${dir}${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 95 });
  if (i % 150 === 0) process.stderr.write(`${i}/${n}\n`);
}
await b.close();

const music = at("out/music.wav");
const out = at("out/agent-wrapped.mp4");
execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(fps), "-i", `${dir}%05d.jpg`,
  ...(existsSync(music) ? ["-i", music, "-c:a", "aac", "-b:a", "192k", "-shortest"] : []),
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "slow", "-movflags", "+faststart", out]);
rmSync(dir, { recursive: true, force: true });
console.log("→", out);
