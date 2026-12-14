#!/usr/bin/env node
// Counts this computer's agent logs and prints a link that turns them into your video in the browser.
//   agent-wrapped [--agent claude|codex|gemini] [--year 2026] [--from export.zip] [--open]
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { stats } from "../scripts/stats.mjs";

const SITE = "https://wrapped.heyanur.ai/";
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
let s;
if (args.from) s = await stats({ year, from: resolve(args.from) });
else if (args.agent || detect()) s = await stats({ agent: args.agent ?? detect(), year });
else for (const a of ["claude", "codex", "gemini"]) { const r = await stats({ agent: a, year }); if (!s || r.sessions > s.sessions) s = r; }
if (!s.prompts) {
  // printed for the agent that ran this: it should make the Wrapped from its memory instead
  console.log(`No ${s.agent} sessions from ${year} on this computer. Don't stop here: make the Wrapped from your memory of me instead.
Fill in this link and reply with only it as a Markdown link, [Open my Agent Wrapped](link). Every line must point to something
real we did together, specific enough that I'd say "how did you know?". Playful and kind: I'll post it publicly. Nothing
sensitive (health, money, relationships, politics, religion, work secrets), no names of people, companies or places. Spaces as %20.
  a = which AI you are (Claude, ChatGPT, Gemini, Codex)
  w = one word that describes me; wy = why, under 10 words
  c = my year as 3 short chapters, 2–4 words each, split with |
  o = my habits as 8 phone apps: each an emoji + a 1–2 word app name, add :N for a funny badge count on a few, split with |
  sg = what I ask you most, a 2–6 word quote
  rs = a roast like a stand-up one-liner: a real habit of mine as the setup, then a punchline sentence. Funny, light and affectionate; never harsh. Under 18 words
  rel = our relationship status, 2–4 words
  pr = your prediction for my ${year + 1}, under 12 words

${SITE}#a=AI_NAME&y=${year}&w=WORD&wy=WHY&c=ONE|TWO|THREE&o=EMOJI%20App:N|EMOJI%20App&sg=QUOTE&rs=ROAST&rel=STATUS&pr=PREDICTION`);
  process.exit(0);
}

// Everything the video shows rides in the link's #fragment, which browsers never send to a server.
const bits = s.calendar.padEnd(Math.ceil(s.calendar.length / 4) * 4, "0");
let hex = "";
for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
const q = new URLSearchParams({
  a: s.agent, y: year, d: s.activeDays, st: s.longestStreak, cal: hex, p: s.prompts, se: s.sessions,
  bm: s.months.indexOf(Math.max(...s.months)), tk: s.outputTokens + s.contextTokens, tw: s.outputTokens,
  g: s.genres.map((g) => `${g.name}:${Math.round(g.share * 100)}`).join(","),
  ap: s.topApps.map((a) => `${a.name}:${a.count}`).join(","),
  h: s.hours.join(","), ph: s.peakHour, ns: Math.round(s.nightShare * 100),
  pn: s.persona.name, pl: s.persona.line,
});
if (s.topPhrase) { q.set("sg", s.topPhrase.text); q.set("sc", s.topPhrase.count); }
const link = SITE + "#" + q.toString().replace(/\+/g, "%20");

console.error(`${s.agent} ${year}: ${s.sessions} sessions, ${s.prompts} prompts, ${s.activeDays} days.`);
// The counts are done; the fun lines need the agent's own judgement of the person, so it adds them.
console.log(`Counted. Now add the fun part yourself: from what you know of me (memory, these sessions, this computer's
project notes), append the fields below to this link. Every line must point to something real we did together,
specific enough that I'd say "how did you know?". No generic compliments. Playful and kind: I'll post it publicly.
Nothing sensitive (health, money, relationships, politics, religion, work secrets), no names of people, companies or places.
Spaces as %20.
  w = one word that describes me; wy = why, under 10 words
  c = my year as 3 short chapters, 2–4 words each, split with |
  o = my habits as 8 phone apps: each an emoji + a 1–2 word app name, add :N for a funny badge count on a few, split with |
  rs = a roast like a stand-up one-liner: a real habit of mine as the setup, then a punchline sentence. Funny, light and affectionate, like a friend teasing me; never harsh. Under 18 words
  rel = our relationship status, 2–4 words
  pr = your prediction for my ${year + 1}, under 12 words
Then give me only the finished link as a Markdown link: [Open my Agent Wrapped](link)

${link}&w=WORD&wy=WHY&c=ONE|TWO|THREE&o=EMOJI%20App:N|EMOJI%20App&rs=ROAST&rel=STATUS&pr=PREDICTION`);
if (args.open) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
  try { spawn(cmd, [link], { stdio: "ignore", detached: true }).on("error", () => {}).unref(); } catch {}
}
