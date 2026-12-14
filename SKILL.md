---
name: agent-wrapped
description: Make the person's "Agent Wrapped", a Wrapped-style vertical video of their year with their AI coding agent (Claude Code, Codex or Gemini CLI), counted from the logs on this computer. Use when someone asks for their Agent Wrapped, a year in review, or a recap video of their agent use.
---

# Agent Wrapped

Run one command from any folder and give the person the video file it prints:

```bash
npx -y github:harshit-pi/agent-wrapped-skill
```

Or, from this skill's folder, `npm install` once and then `node bin/agent-wrapped.mjs`.

- The agent running it is detected. Pass `--agent claude|codex|gemini` if the person asks for another one, and `--year 2025` for another year.
- Don't ask the person anything first. If it prints that no sessions were found, tell them that, and that they can export their chat-app data and run it with `--from <export.zip>`.
- It takes about a minute. Send the video when it's done, with a one-line summary from the numbers it printed.
- If the numbers look low, the likely reason is that Claude Code deletes logs after `cleanupPeriodDays` (30 by default). Say so plainly.

Privacy: everything runs locally. Only counts and one short typed phrase (2–6 plain words, no names, numbers or links) are written out. Don't add anything that identifies the person, their employer or their projects.
