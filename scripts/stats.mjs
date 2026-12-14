// Reads local Claude Code transcripts (~/.claude/projects) and writes out/stats.json:
// counts only. No prompts, replies, file names, paths, project or person names leave this script.
import { createReadStream, existsSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const YEAR = process.env.YEAR ?? "2026";
const ROOT = process.env.CLAUDE_PROJECTS ?? join(homedir(), ".claude", "projects");

const LANG = {
  ts: "TypeScript", tsx: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  py: "Python", swift: "Swift", go: "Go", rs: "Rust", java: "Java", kt: "Kotlin", rb: "Ruby", php: "PHP",
  c: "C", h: "C", cc: "C++", cpp: "C++", hpp: "C++", cs: "C#", m: "Objective-C", scala: "Scala", dart: "Dart",
  html: "HTML", css: "CSS", scss: "CSS", vue: "Vue", svelte: "Svelte", sql: "SQL", sh: "Shell", zsh: "Shell",
  md: "Markdown", mdx: "Markdown", json: "JSON", yaml: "YAML", yml: "YAML", toml: "TOML", tf: "Terraform", lua: "Lua",
};
// Built-in tools only; anything else (MCP servers, plugins) is counted as "Connectors" so no server name shows.
const BUILTIN = new Set(["Bash", "Read", "Edit", "Write", "MultiEdit", "Grep", "Glob", "Agent", "Task", "WebSearch",
  "WebFetch", "TodoWrite", "NotebookEdit", "Skill", "ToolSearch", "AskUserQuestion", "Monitor", "Workflow"]);

// Claude Code's own logs, plus the desktop app's Cowork sessions (each keeps a .claude/projects of its own).
const ROOTS = process.env.CLAUDE_PROJECTS ? [ROOT] :
  [ROOT, join(homedir(), "Library", "Application Support", "Claude", "local-agent-mode-sessions")].filter(existsSync);
const files = [];
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".jsonl") && statSync(p).mtime.getFullYear() >= Number(YEAR)) files.push(p);
  }
}
ROOTS.forEach(walk);

const bump = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const seenMsg = new Set();
const bySession = new Map();
const session = (id) => {
  let s = bySession.get(id);
  if (!s) bySession.set(id, (s = { prompts: [], opening: null, start: 0, last: 0, best: 0, out: 0, ctx: 0, replies: 0,
    tools: new Map(), langs: new Map(), models: new Map() }));
  return s;
};

// Typed prompts only. Older desktop builds tag every prompt "sdk", typed or not, so that tag alone doesn't rule one out.
function isHumanPrompt(d) {
  if (d.isSidechain || d.entrypoint === "sdk-ts") return false;
  if (d.turnOrigin && d.turnOrigin !== "human") return false;
  const c = d.message?.content;
  if (typeof c === "string") return !c.startsWith("<") && !c.startsWith("Caveat:");
  return Array.isArray(c) && c.some((b) => b.type === "text") && !c.some((b) => b.type === "tool_result");
}
const firstText = (c) => (typeof c === "string" ? c : c.find((b) => b.type === "text")?.text ?? "");

// A sitting ends after 30 idle minutes, so a tab left open overnight isn't one long session.
function sit(s, t) {
  if (t < s.last) return;
  if (t - s.last > 30 * 6e4) s.start = t;
  s.last = t;
  s.best = Math.max(s.best, (t - s.start) / 36e5);
}

// Scripts, evals and app-spawned helpers run in temp folders; the folder is only checked, never kept.
const TMP = [tmpdir(), "/tmp/", "/private/tmp/", "/var/folders/", "/private/var/folders/"];
const inTemp = (cwd) => typeof cwd === "string" && TMP.some((p) => cwd.startsWith(p));

let done = 0;
for (const f of files) {
  const rl = createInterface({ input: createReadStream(f), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.includes(`"timestamp":"${YEAR}`)) continue;
    const isUser = line.includes('"type":"user"'), isAsst = line.includes('"type":"assistant"');
    if (!isUser && !isAsst) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    if (!d.timestamp?.startsWith(YEAR) || d.entrypoint === "sdk-ts" || inTemp(d.cwd) || !d.sessionId) continue;
    const t = new Date(d.timestamp), s = session(d.sessionId);
    if (d.type === "user" && isHumanPrompt(d)) {
      s.prompts.push(t);
      // kept in memory only, to spot scripts that open many sessions with the same template
      if (s.opening === null) s.opening = firstText(d.message.content).trim().slice(0, 40).toLowerCase();
      if (!s.start) s.start = s.last = t;
      sit(s, t);
    } else if (d.type === "assistant") {
      const m = d.message ?? {};
      // one API reply is split over several lines that repeat its usage: count it once
      const key = m.id ?? d.requestId ?? d.uuid;
      if (!seenMsg.has(key)) {
        seenMsg.add(key); s.replies++;
        const u = m.usage ?? {};
        s.out += u.output_tokens ?? 0;
        s.ctx += (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
        if (m.model && !m.model.startsWith("<")) bump(s.models, m.model);
      }
      if (s.start) sit(s, t);
      for (const b of Array.isArray(m.content) ? m.content : []) {
        if (b.type !== "tool_use") continue;
        const name = BUILTIN.has(b.name) ? (b.name === "Task" ? "Agent" : b.name === "MultiEdit" ? "Edit" : b.name) : "Connectors";
        bump(s.tools, name);
        const p = b.input?.file_path ?? b.input?.notebook_path;
        if ((name === "Edit" || name === "Write" || name === "NotebookEdit") && typeof p === "string") {
          const ext = p.split(".").pop().toLowerCase();
          if (LANG[ext]) bump(s.langs, LANG[ext]);
        }
      }
    }
  }
  if (++done % 1000 === 0) process.stderr.write(`${done}/${files.length} files\n`);
}

// A script or app shows itself by opening 20+ sessions with the same long first prompt; short ones ("hi", "raise PR") never count.
const openings = new Map();
for (const s of bySession.values()) if (s.opening && s.opening.length >= 25) bump(openings, s.opening);
// The template prompt itself is dropped; a session still counts if you typed into it afterwards (app-made threads).
for (const s of bySession.values()) if (openings.get(s.opening) >= 20) { s.prompts.shift(); s.scripted = !s.prompts.length; }
const realSessions = [...bySession.values()].filter((s) => s.prompts.length && !s.scripted);
const scriptedSessions = [...bySession.values()].filter((s) => s.scripted).length;

const days = new Map(), tools = new Map(), langs = new Map(), models = new Map();
const hours = Array(24).fill(0), weekdays = Array(7).fill(0), months = Array(12).fill(0);
let prompts = 0, outTokens = 0, inTokens = 0, replies = 0;
for (const s of realSessions) {
  for (const t of s.prompts) { prompts++; hours[t.getHours()]++; weekdays[t.getDay()]++; months[t.getMonth()]++; bump(days, ymd(t)); }
  outTokens += s.out; inTokens += s.ctx; replies += s.replies;
  for (const [m, src] of [[tools, s.tools], [langs, s.langs], [models, s.models]]) for (const [k, v] of src) bump(m, k, v);
}
const toolCalls = [...tools.values()].reduce((a, b) => a + b, 0), subagents = tools.get("Agent") ?? 0;

const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
// longest run of consecutive active days
const dayList = [...days.keys()].sort();
let streak = 0, best = 0, prev = null;
for (const k of dayList) {
  const d = new Date(k + "T12:00:00");
  streak = prev && (d - prev) / 864e5 < 1.5 ? streak + 1 : 1;
  best = Math.max(best, streak); prev = d;
}
const busiest = top(days, 1)[0];
// one character per day of the year, 1 = active: drawn as the calendar
const jan1 = new Date(Number(YEAR), 0, 1), dayBits = [];
for (let d = new Date(jan1); d.getFullYear() === Number(YEAR); d.setDate(d.getDate() + 1)) dayBits.push(days.has(ymd(d)) ? 1 : 0);
const peakHour = hours.indexOf(Math.max(...hours));
const night = [22, 23, 0, 1, 2, 3, 4].reduce((s, h) => s + hours[h], 0) / Math.max(1, prompts);
const early = [5, 6, 7, 8].reduce((s, h) => s + hours[h], 0) / Math.max(1, prompts);
const weekend = (weekdays[0] + weekdays[6]) / Math.max(1, prompts);
const longestHours = Math.max(0, ...realSessions.map((s) => s.best));
const tt = top(tools, 20), share = (n) => (tools.get(n) ?? 0) / Math.max(1, toolCalls);
const persona =
  night > 0.3 ? { name: "The Night Owl", line: "Your best ideas showed up after dark." } :
  early > 0.25 ? { name: "The Early Bird", line: "Shipping before the coffee cooled." } :
  share("Agent") > 0.04 ? { name: "The Conductor", line: "You don't code alone. You run an orchestra." } :
  share("Edit") + share("Write") > 0.3 ? { name: "The Builder", line: "Less talk, more diffs." } :
  share("Read") + share("Grep") + share("Glob") > 0.35 ? { name: "The Detective", line: "You read the whole codebase before touching a line." } :
  share("Bash") > 0.35 ? { name: "The Operator", line: "If it runs in a terminal, you ran it." } :
  weekend > 0.3 ? { name: "The Weekend Warrior", line: "Saturdays are for shipping." } :
  { name: "The Pair Programmer", line: "Always two heads at the keyboard." };

const stats = {
  year: Number(YEAR),
  sessions: realSessions.length,
  scriptedSessionsSkipped: scriptedSessions,
  prompts,
  replies,
  activeDays: days.size,
  longestStreak: best,
  calendar: dayBits.join(""),
  busiestDay: busiest ? { date: busiest.name, prompts: busiest.count } : null,
  peakHour,
  nightShare: +night.toFixed(3),
  weekendShare: +weekend.toFixed(3),
  months,
  weekdays,
  hours,
  outputTokens: outTokens,
  contextTokens: inTokens,
  toolCalls,
  subagents,
  topTools: tt.slice(0, 5),
  topLanguages: top(langs, 5),
  topModel: top(models, 1)[0]?.name ?? null,
  longestSessionHours: +longestHours.toFixed(1),
  persona,
};
mkdirSync(new URL("../out/", import.meta.url), { recursive: true });
writeFileSync(new URL("../out/stats.json", import.meta.url), JSON.stringify(stats, null, 2));
console.log(JSON.stringify(stats, null, 2));
