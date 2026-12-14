// Claude Code: ~/.claude/projects, plus the desktop app's Cowork sessions (each keeps a .claude/projects of its own).
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { addPrompt, addTool, bump, newSession, sit } from "../lib.mjs";

const TMP = [tmpdir(), "/tmp/", "/private/tmp/", "/var/folders/", "/private/var/folders/"];
const inTemp = (cwd) => typeof cwd === "string" && TMP.some((p) => cwd.startsWith(p));

// Typed prompts only. Older desktop builds tag every prompt "sdk", typed or not, so that tag alone doesn't rule one out.
function promptText(d) {
  if (d.isSidechain || (d.turnOrigin && d.turnOrigin !== "human")) return null;
  const c = d.message?.content;
  if (typeof c === "string") return c.startsWith("<") || c.startsWith("Caveat:") ? null : c;
  if (!Array.isArray(c) || c.some((b) => b.type === "tool_result")) return null;
  const t = c.find((b) => b.type === "text")?.text;
  return t && !t.startsWith("<") ? t : null;
}

export async function read(year) {
  const roots = [process.env.CLAUDE_CONFIG_DIR ? join(process.env.CLAUDE_CONFIG_DIR, "projects") : join(homedir(), ".claude", "projects"),
    join(homedir(), "Library", "Application Support", "Claude", "local-agent-mode-sessions")].filter(existsSync);
  const files = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".jsonl") && statSync(p).mtime.getFullYear() >= year) files.push(p);
    }
  };
  roots.forEach(walk);

  const sessions = new Map(), seen = new Set();
  for (const f of files) {
    for await (const line of createInterface({ input: createReadStream(f), crlfDelay: Infinity })) {
      if (!line.includes(`"timestamp":"${year}`)) continue;
      const isUser = line.includes('"type":"user"'), isAsst = line.includes('"type":"assistant"');
      if (!isUser && !isAsst) continue;
      let d;
      try { d = JSON.parse(line); } catch { continue; }
      if (!d.timestamp?.startsWith(String(year)) || d.entrypoint === "sdk-ts" || inTemp(d.cwd) || !d.sessionId) continue;
      const t = new Date(d.timestamp);
      let s = sessions.get(d.sessionId);
      if (!s) sessions.set(d.sessionId, (s = newSession(d.sessionId)));
      if (d.type === "user") {
        const text = promptText(d);
        if (text) addPrompt(s, t, text);
        continue;
      }
      const m = d.message ?? {};
      // one API reply is split over several lines that repeat its usage: count it once
      const key = m.id ?? d.requestId ?? d.uuid;
      if (!seen.has(key)) {
        seen.add(key); s.replies++;
        const u = m.usage ?? {};
        s.out += u.output_tokens ?? 0;
        s.ctx += (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
        if (m.model && !m.model.startsWith("<")) bump(s.models, m.model);
      }
      if (s.start) sit(s, t);
      for (const b of Array.isArray(m.content) ? m.content : [])
        if (b.type === "tool_use") addTool(s, b.name, b.input?.file_path ?? b.input?.notebook_path);
    }
  }
  return [...sessions.values()];
}
