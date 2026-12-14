// Codex (ChatGPT's coding agent): ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl, zstd-compressed in newer builds.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import zlib from "node:zlib";
import { addPrompt, addTool, bump, newSession, sit } from "../lib.mjs";

const TMP = [tmpdir(), "/tmp/", "/private/tmp/", "/var/folders/", "/private/var/folders/"];

export async function read(year) {
  const root = join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "sessions", String(year));
  if (!existsSync(root)) return [];
  const files = [];
  const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); e.isDirectory() ? walk(p) : /\.jsonl(\.zst)?$/.test(e.name) && files.push(p); } };
  walk(root);
  const out = [];
  for (const f of files) {
    let text;
    try {
      const raw = readFileSync(f);
      text = (f.endsWith(".zst") ? zlib.zstdDecompressSync(raw) : raw).toString();
    } catch { continue; } // zstd needs Node 22.15+; older Node skips compressed logs
    const s = newSession(f);
    let temp = false, tokens = null;
    for (const line of text.split("\n")) {
      if (!line) continue;
      let d;
      try { d = JSON.parse(line); } catch { continue; }
      const p = d.payload ?? {}, t = new Date(d.timestamp);
      if (d.type === "session_meta" && TMP.some((x) => (p.cwd ?? "").startsWith(x))) temp = true;
      if (d.type === "event_msg" && p.type === "user_message" && p.message) addPrompt(s, t, p.message);
      else if (d.type === "event_msg" && p.type === "item_completed" && p.item?.type === "UserMessage") {
        const m = p.item.content?.find?.((c) => c.type === "text")?.text;
        if (m && !s.prompts.some((x) => +x.t === +t)) addPrompt(s, t, m);
      } else if (d.type === "event_msg" && p.type === "token_count" && p.info?.total_token_usage) tokens = p.info.total_token_usage;
      else if (d.type === "response_item" && (p.type === "function_call" || p.type === "custom_tool_call")) {
        const patch = typeof p.input === "string" ? p.input : typeof p.arguments === "string" ? p.arguments : "";
        const files = [...patch.matchAll(/\*\*\* (?:Update|Add) File: (\S+)/g)].map((m) => m[1]);
        if (files.length) files.forEach((path) => addTool(s, "apply_patch", path));
        else addTool(s, p.name);
        sit(s, t);
      } else if (d.type === "response_item" && p.type === "message" && p.role === "assistant") { s.replies++; sit(s, t); }
      else if (d.type === "turn_context" && p.model) bump(s.models, p.model);
    }
    if (tokens) { s.out = tokens.output_tokens ?? 0; s.ctx = tokens.input_tokens ?? 0; }
    if (!temp && s.prompts.length) out.push(s);
  }
  return out;
}
