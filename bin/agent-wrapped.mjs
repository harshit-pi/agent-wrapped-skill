#!/usr/bin/env node
// One command: count, draw, score, write the video, print where it is.
//   agent-wrapped [--agent claude|codex|gemini] [--year 2026] [--from export.zip] [--out video.mp4] [--check 1,5,9]
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { stats } from "../scripts/stats.mjs";
import { render } from "../scripts/render.mjs";

const args = Object.fromEntries(process.argv.slice(2).join(" ").split(/\s*--/).filter(Boolean).map((a) => {
  const [k, ...v] = a.split(/\s+/); return [k, v.join(" ") || true];
}));
const year = Number(args.year ?? new Date().getFullYear());

// The agent running this: its own environment says so, else the one with the most sessions here.
function detect() {
  if (process.env.CLAUDECODE || process.env.CLAUDE_CODE_ENTRYPOINT) return "claude";
  if (Object.keys(process.env).some((k) => k.startsWith("CODEX_"))) return "codex";
  if (process.env.GEMINI_CLI) return "gemini";
  return null;
}
let agent = args.agent ?? detect(), s;
if (args.from) s = await stats({ year, from: resolve(args.from) });
else if (agent) s = await stats({ agent, year });
else {
  for (const a of ["claude", "codex", "gemini"]) { const r = await stats({ agent: a, year }); if (!s || r.sessions > s.sessions) s = r; }
  s = await stats({ agent: s.agent.toLowerCase(), year }); // leave the winner's stats.json on disk
}
if (!s.prompts) {
  console.error(`No ${s.agent} sessions from ${year} on this computer. For chats in the ${s.agent} app, export your data and run with --from <export.zip>.`);
  process.exit(1);
}
console.error(`${s.agent} ${year}: ${s.sessions} sessions, ${s.prompts} prompts, ${s.activeDays} days. Rendering…`);
const out = resolve(args.out ?? `agent-wrapped-${s.agent.toLowerCase()}-${year}.mp4`);
if (args.check) {
  await render(s, { check: String(args.check).split(",").map(Number) });
  console.log("check frames in out/");
} else {
  await render(s, { out });
  console.log(out);
}
