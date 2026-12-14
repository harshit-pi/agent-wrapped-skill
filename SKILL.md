---
name: agent-wrapped
description: Make the person's "Agent Wrapped" for the year, a 34-second vertical video of their year with Claude Code (days active, prompts, tokens, top tools, peak hour, languages, agent type), counted from the Claude Code logs on this machine. Use when someone asks for their Agent Wrapped, a year-in-review or recap of their Claude Code usage, or a Wrapped-style video of their coding with Claude.
---

# Agent Wrapped

Makes `out/agent-wrapped.mp4` (1080×1920, 34 s, with music) from the Claude Code logs on this machine. Everything runs locally; nothing is uploaded.

## Steps

1. In this skill's folder: `npm install` and `npx playwright install chromium` (once). ffmpeg must be on the PATH (`brew install ffmpeg`).
2. `npm run stats` writes `out/stats.json`. Read it and tell the person the headline numbers. If they look low:
   - Claude Code deletes logs older than `cleanupPeriodDays` (30 days by default), so the earliest month in `months` is as far back as the video can count. Say so plainly.
   - Sessions in temp folders and scripts that open 20+ sessions with the same first prompt are left out (`scriptedSessionsSkipped`).
   - `YEAR=2025 npm run stats` counts another year.
3. `npm run music`, then `node scripts/render.mjs --check 1.5 5.5 9.5 13.5 17.5 21.5 25.5 28.5 33` and look at the stills in `out/` for cut-off or overlapping text before rendering the whole thing.
4. `npm run render` writes `out/agent-wrapped.mp4` (about a minute). Send it to the person.

## Privacy

`scripts/stats.mjs` keeps counts only. Prompts, replies, file names, paths, project names and account details never reach `out/stats.json` or the video. Connector (MCP) tools are counted as one "Connectors" group, so no service names appear. Don't add anything to the video that would identify the person, their employer or their projects unless they ask.
