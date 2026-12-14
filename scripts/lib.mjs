// Shared by the readers: one session shape, tool names, languages, and the 30-minute sitting rule.
export const LANG = {
  ts: "TypeScript", tsx: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  py: "Python", swift: "Swift", go: "Go", rs: "Rust", java: "Java", kt: "Kotlin", rb: "Ruby", php: "PHP",
  c: "C", h: "C", cc: "C++", cpp: "C++", hpp: "C++", cs: "C#", m: "Objective-C", scala: "Scala", dart: "Dart",
  html: "HTML", css: "CSS", scss: "CSS", vue: "Vue", svelte: "Svelte", sql: "SQL", sh: "Shell", zsh: "Shell",
  md: "Markdown", mdx: "Markdown", json: "JSON", yaml: "YAML", yml: "YAML", toml: "TOML", tf: "Terraform", lua: "Lua",
};

const TOOLS = {
  // Claude Code
  Bash: "Bash", Read: "Read", Edit: "Edit", MultiEdit: "Edit", NotebookEdit: "Edit", Write: "Write", Grep: "Search",
  Glob: "Search", Agent: "Subagents", Task: "Subagents", WebSearch: "Web", WebFetch: "Web", TodoWrite: "Plan", Skill: "Skills",
  // Codex
  shell: "Shell", exec: "Shell", local_shell: "Shell", exec_command: "Shell", apply_patch: "Edit", update_plan: "Plan",
  web_search: "Web", view_image: "Read", spawn_agent: "Subagents",
  // Gemini CLI
  run_shell_command: "Shell", read_file: "Read", read_many_files: "Read", write_file: "Write", replace: "Edit", edit: "Edit",
  glob: "Search", search_file_content: "Search", list_directory: "Search", web_fetch: "Web", google_web_search: "Web",
};

// Connector names people recognise; a server with an id for a name is matched by its tool names.
const APPS = [["slack", "Slack"], ["notion", "Notion"], ["linear", "Linear"], ["figma", "Figma"], ["github", "GitHub"],
  ["gitlab", "GitLab"], ["gmail", "Gmail"], ["calendar", "Calendar"], ["drive", "Google Drive"], ["jira", "Jira"],
  ["atlassian", "Atlassian"], ["confluence", "Confluence"], ["asana", "Asana"], ["sentry", "Sentry"], ["stripe", "Stripe"],
  ["supabase", "Supabase"], ["vercel", "Vercel"], ["chrome", "Chrome"], ["browser", "Browser"], ["playwright", "Browser"],
  ["computer-use", "Computer use"], ["canva", "Canva"], ["hubspot", "HubSpot"], ["postgres", "Postgres"], ["aws", "AWS"],
  ["cloudflare", "Cloudflare"], ["obsidian", "Obsidian"], ["artifacts", "Artifacts"], ["context7", "Context7"]];

// Returns ["tool", name] for a built-in tool, ["app", name] for a known connector, or ["app", null].
export function toolKind(raw) {
  if (TOOLS[raw]) return ["tool", TOOLS[raw]];
  const low = raw.toLowerCase();
  const hit = APPS.find(([k]) => low.includes(k));
  return ["app", hit ? hit[1] : null];
}

export const newSession = (id) => ({ id, prompts: [], opening: null, start: 0, last: 0, best: 0, out: 0, ctx: 0, replies: 0,
  tools: new Map(), apps: new Map(), langs: new Map(), models: new Map() });
export const bump = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

// A sitting ends after 30 idle minutes, so a tab left open overnight isn't one long session.
export function sit(s, t) {
  if (!s.start) { s.start = s.last = t; return; }
  if (t < s.last) return;
  if (t - s.last > 30 * 6e4) s.start = t;
  s.last = t;
  s.best = Math.max(s.best, (t - s.start) / 36e5);
}

export function addPrompt(s, t, text) {
  s.prompts.push({ t, text });
  if (s.opening === null) s.opening = text.trim().slice(0, 40).toLowerCase();
  sit(s, t);
}

export function addTool(s, raw, path) {
  const [kind, name] = toolKind(raw);
  bump(s.tools, kind === "tool" ? name : "Connectors");
  if (kind === "app" && name) bump(s.apps, name);
  if (typeof path === "string" && (name === "Edit" || name === "Write")) {
    const ext = path.split(".").pop().toLowerCase();
    if (LANG[ext]) bump(s.langs, LANG[ext]);
  }
}
