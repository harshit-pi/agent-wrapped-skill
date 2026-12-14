// Data exports from the chat apps, for chats that never touch this machine:
// ChatGPT (Settings → Data controls → Export), Claude (Settings → Privacy → Export data),
// Gemini (Google Takeout → My Activity → Gemini Apps). Takes the .zip or the unzipped folder.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addPrompt, bump, newSession, sit } from "../lib.mjs";

function files(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    e.isDirectory() ? files(p, out) : out.push(p);
  }
  return out;
}

export async function read(year, from) {
  let dir = from;
  if (statSync(from).isFile()) {
    dir = mkdtempSync(join(tmpdir(), "agent-wrapped-"));
    execFileSync("unzip", ["-q", "-o", from, "-d", dir]);
  }
  const all = files(dir);
  const conv = all.find((p) => p.endsWith("conversations.json"));
  const takeout = all.find((p) => /Gemini Apps[/\\]MyActivity\.json$/.test(p));
  const sessions = [];
  const inYear = (d) => d.getFullYear() === year;

  if (conv) {
    for (const c of JSON.parse(readFileSync(conv, "utf8"))) {
      const s = newSession(c.id ?? c.uuid ?? String(sessions.length));
      if (c.mapping) { // ChatGPT
        const msgs = Object.values(c.mapping).map((n) => n.message).filter((m) => m?.create_time)
          .sort((a, b) => a.create_time - b.create_time);
        for (const m of msgs) {
          const t = new Date(m.create_time * 1000);
          if (!inYear(t)) continue;
          const body = (m.content?.parts ?? []).filter((x) => typeof x === "string").join(" ");
          if (m.author?.role === "user" && body) addPrompt(s, t, body);
          else if (m.author?.role === "assistant") { s.replies++; sit(s, t); if (m.metadata?.model_slug) bump(s.models, m.metadata.model_slug); }
        }
      } else if (c.chat_messages) { // Claude
        for (const m of c.chat_messages) {
          const t = new Date(m.created_at);
          if (!inYear(t)) continue;
          const body = m.text ?? (m.content ?? []).map((x) => x.text ?? "").join(" ");
          if (m.sender === "human" && body) addPrompt(s, t, body);
          else if (m.sender === "assistant") { s.replies++; sit(s, t); }
        }
      }
      if (s.prompts.length) sessions.push(s);
    }
    return { sessions, label: guess(conv) };
  }
  if (takeout) {
    // Takeout has no sessions: each calendar day counts as one
    const byDay = new Map();
    for (const a of JSON.parse(readFileSync(takeout, "utf8"))) {
      const t = new Date(a.time);
      if (!inYear(t) || !a.title?.startsWith("Prompted ")) continue;
      const k = t.toDateString();
      if (!byDay.has(k)) byDay.set(k, newSession(k));
      addPrompt(byDay.get(k), t, a.title.slice(9));
    }
    return { sessions: [...byDay.values()], label: "Gemini" };
  }
  throw new Error("No conversations.json or Gemini Apps/MyActivity.json in " + from);
}

// ChatGPT's export uses "mapping"; Claude's uses "chat_messages"
function guess(conv) {
  const head = readFileSync(conv, "utf8").slice(0, 5000);
  return head.includes('"chat_messages"') ? "Claude" : "ChatGPT";
}
