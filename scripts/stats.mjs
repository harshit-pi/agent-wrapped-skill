// Turns one agent's sessions into out/stats.json.
// Prompt text is read in memory for your top prompt and genres; only a short, checked phrase is written out.
import { mkdirSync, writeFileSync } from "node:fs";
import { bump } from "./lib.mjs";

const NAMES = { claude: "Claude", codex: "Codex", gemini: "Gemini" };

export async function stats({ agent = "claude", year = 2026, from } = {}) {
  let sessions, label = NAMES[agent] ?? agent;
  if (from) ({ sessions, label } = await (await import("./readers/export.mjs")).read(year, from));
  else sessions = await (await import(`./readers/${agent}.mjs`)).read(year);

  // A script or app shows itself by opening 20+ sessions with the same long first prompt; short ones ("hi") never count.
  // The template prompt is dropped; the session still counts if you typed into it afterwards.
  const openings = new Map();
  for (const s of sessions) if (s.opening && s.opening.length >= 25) bump(openings, s.opening);
  let skipped = 0;
  for (const s of sessions) if (openings.get(s.opening) >= 20) { s.prompts.shift(); if (!s.prompts.length) skipped++; }
  const real = sessions.filter((s) => s.prompts.length);

  const days = new Map(), tools = new Map(), apps = new Map(), langs = new Map(), models = new Map();
  const hours = Array(24).fill(0), weekdays = Array(7).fill(0), months = Array(12).fill(0);
  const phrases = new Map(), phraseSessions = new Map(), genres = new Map();
  let prompts = 0, outTokens = 0, ctxTokens = 0, replies = 0, thanks = 0;
  for (const s of real) {
    for (const { t, text } of s.prompts) {
      prompts++; hours[t.getHours()]++; weekdays[t.getDay()]++; months[t.getMonth()]++; bump(days, ymd(t));
      const p = phrase(text);
      if (p) { bump(phrases, p); (phraseSessions.get(p) ?? phraseSessions.set(p, new Set()).get(p)).add(s.id); }
      const g = genre(text);
      if (g) bump(genres, g);
      if (/\b(thanks|thank you|thx|ty)\b/i.test(text)) thanks++;
    }
    outTokens += s.out; ctxTokens += s.ctx; replies += s.replies;
    for (const [m, src] of [[tools, s.tools], [apps, s.apps], [langs, s.langs], [models, s.models]]) for (const [k, v] of src) bump(m, k, v);
  }

  // Your "top song": a short prompt you typed in many sessions. Plain words only, so no names, numbers, links or paths.
  const topPhrase = [...phrases.entries()].filter(([p, n]) => n >= 5 && phraseSessions.get(p).size >= 3)
    .sort((a, b) => b[1] - a[1])[0];
  const genreTotal = [...genres.values()].reduce((a, b) => a + b, 0);

  const dayList = [...days.keys()].sort();
  let streak = 0, best = 0, prev = null;
  for (const k of dayList) {
    const d = new Date(k + "T12:00:00");
    streak = prev && (d - prev) / 864e5 < 1.5 ? streak + 1 : 1;
    best = Math.max(best, streak); prev = d;
  }
  const calendar = [];
  for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) calendar.push(days.has(ymd(d)) ? 1 : 0);
  const toolCalls = [...tools.values()].reduce((a, b) => a + b, 0);
  const share = (n) => (tools.get(n) ?? 0) / Math.max(1, toolCalls);
  const night = [22, 23, 0, 1, 2, 3, 4].reduce((a, h) => a + hours[h], 0) / Math.max(1, prompts);
  const early = [5, 6, 7, 8].reduce((a, h) => a + hours[h], 0) / Math.max(1, prompts);
  const weekend = (weekdays[0] + weekdays[6]) / Math.max(1, prompts);
  const topGenre = top(genres, 1)[0]?.name;
  const persona =
    night > 0.3 ? { name: "The Night Owl", line: "Your best ideas showed up after dark." } :
    early > 0.25 ? { name: "The Early Bird", line: "Shipping before the coffee cooled." } :
    share("Subagents") > 0.04 ? { name: "The Conductor", line: "You don't code alone. You run an orchestra." } :
    topGenre === "Shipping" ? { name: "The Shipper", line: "If it's done, it's merged." } :
    topGenre === "Fixing" ? { name: "The Fixer", line: "Something broke. Not for long." } :
    share("Edit") + share("Write") > 0.3 ? { name: "The Builder", line: "Less talk, more diffs." } :
    share("Read") + share("Search") > 0.35 ? { name: "The Detective", line: "You read the whole codebase before touching a line." } :
    share("Bash") + share("Shell") > 0.35 ? { name: "The Operator", line: "If it runs in a terminal, you ran it." } :
    weekend > 0.3 ? { name: "The Weekend Warrior", line: "Saturdays are for shipping." } :
    { name: "The Pair Programmer", line: "Always two heads at the keyboard." };

  const out = {
    agent: label, year, sessions: real.length, scriptedSessionsSkipped: skipped, prompts, replies,
    activeDays: days.size, longestStreak: best, calendar: calendar.join(""),
    peakHour: hours.indexOf(Math.max(...hours)), nightShare: +night.toFixed(3), weekendShare: +weekend.toFixed(3),
    months, weekdays, hours, outputTokens: outTokens, contextTokens: ctxTokens, toolCalls,
    subagents: tools.get("Subagents") ?? 0,
    topTools: top(tools, 5), topApps: top(apps, 5), topLanguages: top(langs, 5),
    topPhrase: topPhrase ? { text: topPhrase[0], count: topPhrase[1] } : null,
    genres: top(genres, 3).map((g) => ({ name: g.name, share: +(g.count / Math.max(1, genreTotal)).toFixed(3) })),
    thanks, topModel: top(models, 1)[0]?.name ?? null,
    longestSessionHours: +Math.max(0, ...real.map((s) => s.best)).toFixed(1), persona,
  };
  mkdirSync(new URL("../out/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../out/stats.json", import.meta.url), JSON.stringify(out, null, 2));
  return out;
}

const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// A whole prompt of 2–6 plain words, lowercased. A capital mid-sentence (likely a name), a digit, link or symbol rules it out.
function phrase(text) {
  const t = text.trim().replace(/[.!?]+$/, "");
  if (!/^[A-Za-z' ,]+$/.test(t)) return null;
  const words = t.split(/[\s,]+/).filter(Boolean);
  if (words.length < 2 || words.length > 6) return null;
  if (words.slice(1).some((w) => /^[A-Z]/.test(w) && w !== "I" && !/^(PR|OK|UI|API|CI)$/.test(w))) return null;
  return words.join(" ").toLowerCase();
}

// Your kinds of work, from the words a prompt leans on; first match wins.
const GENRES = [
  ["Shipping", /\b(commit|push|merge|pr|deploy|release|ship|publish|raise)\b/i],
  ["Fixing", /\b(fix|bug|error|broken|failing|fails|crash|issue|wrong|not working)\b/i],
  ["Designing", /\b(ui|design|mockup|layout|colou?r|font|style|screen|animation)\b/i],
  ["Writing", /\b(doc|docs|write|readme|email|message|post|draft|blog)\b/i],
  ["Building", /\b(add|build|create|implement|make|new|feature|support)\b/i],
  ["Exploring", /\b(why|how|what|explain|check|look|find|research|compare|understand)\b/i],
];
const genre = (text) => GENRES.find(([, re]) => re.test(text.slice(0, 300)))?.[0];

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await stats({ agent: process.env.AGENT ?? "claude", year: Number(process.env.YEAR ?? 2026), from: process.env.FROM });
  const { calendar, hours, ...rest } = s;
  console.log(JSON.stringify(rest, null, 2));
}
