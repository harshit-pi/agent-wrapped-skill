---
name: agent-wrapped
description: Make the person's "Agent Wrapped", a Wrapped-style video of their year with their AI coding agent (Claude Code, Codex or Gemini CLI), counted from the logs on this computer. Use when someone asks for their Agent Wrapped, a year in review, or a recap video of their agent use.
---

# Agent Wrapped

Run this from any folder, without asking the person anything first:

```bash
npx -y github:harshit-pi/agent-wrapped-skill
```

It counts this computer's logs for the agent running it (or pass `--agent claude|codex|gemini`, `--year 2025`), opens the person's Wrapped in their browser and prints its link. Give them the link: on that page, **Make my video** records the MP4 and **Save video** saves it.

If it says no sessions were found, tell them so, and point them to https://harshit-pi.github.io/agent-wrapped-skill/ to make one from ChatGPT, Claude or Gemini instead.
