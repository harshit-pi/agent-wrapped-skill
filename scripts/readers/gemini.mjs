// Gemini CLI: ~/.gemini/tmp/<project>/chats/session-*.json (full chats) and logs.json (your prompts only).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { addPrompt, addTool, bump, newSession, sit } from "../lib.mjs";

const json = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const text = (c) => (typeof c === "string" ? c : Array.isArray(c) ? c.map((x) => x.text ?? "").join("") : "");

export async function read(year) {
  const root = join(homedir(), ".gemini", "tmp");
  if (!existsSync(root)) return [];
  const sessions = new Map();
  const get = (id) => { let s = sessions.get(id); if (!s) sessions.set(id, (s = newSession(id))); return s; };
  const inYear = (ts) => typeof ts === "string" && ts.startsWith(String(year));
  for (const proj of readdirSync(root, { withFileTypes: true })) {
    if (!proj.isDirectory()) continue;
    const dir = join(root, proj.name), chats = join(dir, "chats");
    const chatIds = new Set();
    if (existsSync(chats)) for (const f of readdirSync(chats)) {
      if (!f.endsWith(".json")) continue;
      const c = json(join(chats, f));
      if (!c?.messages) continue;
      const s = get(c.sessionId ?? f);
      chatIds.add(s.id);
      for (const m of c.messages) {
        if (!inYear(m.timestamp)) continue;
        const t = new Date(m.timestamp), body = text(m.content);
        if (m.type === "user" && body && !body.startsWith("/")) addPrompt(s, t, body);
        else if (m.type === "gemini") {
          s.replies++; sit(s, t);
          s.out += m.tokens?.output ?? 0; s.ctx += m.tokens?.input ?? 0;
          if (m.model) bump(s.models, m.model);
          for (const tc of m.toolCalls ?? []) addTool(s, tc.name, tc.args?.file_path ?? tc.args?.absolute_path);
        }
      }
    }
    // logs.json only has your prompts; used for sessions with no saved chat
    for (const m of json(join(dir, "logs.json")) ?? []) {
      if (m.type !== "user" || !inYear(m.timestamp) || chatIds.has(m.sessionId) || !m.message || m.message.startsWith("/")) continue;
      addPrompt(get(m.sessionId), new Date(m.timestamp), m.message);
    }
  }
  return [...sessions.values()];
}
