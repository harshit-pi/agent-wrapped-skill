# Agent Wrapped

Your year with your AI agent, as a Wrapped-style video.

![Agent Wrapped: intro, days, prompts, most-played prompt, tokens](docs/preview.jpg)

Days you showed up, prompts, tokens, your most-played prompt, your top genres, tools and apps, your peak hour, and your agent type, in about 45 seconds with music. It's all counted on your own computer.

## Make your own

Paste one line into your agent. It runs one command, and about a minute later you have the video.

**Claude** (Claude Code, the Claude desktop app's Code tab, or Cowork)

```
Make my Agent Wrapped: run npx -y github:harshit-pi/agent-wrapped-skill and send me the video.
```

**ChatGPT** (Codex)

```
Make my Agent Wrapped: run npx -y github:harshit-pi/agent-wrapped-skill and send me the video.
```

**Gemini** (Gemini CLI)

```
Make my Agent Wrapped: run npx -y github:harshit-pi/agent-wrapped-skill and send me the video.
```

**Chats on chatgpt.com, claude.ai or gemini.google.com**

Those chats are stored in the cloud, and the web apps can't run programs on your computer. Download your data export (ChatGPT: Settings → Data controls → Export. Claude: Settings → Privacy → Export data. Gemini: Google Takeout → My Activity → Gemini Apps). Then give it to any agent above:

```
Make my Agent Wrapped from ~/Downloads/<export>.zip: run npx -y github:harshit-pi/agent-wrapped-skill --from ~/Downloads/<export>.zip and send me the video.
```

Your agent may ask once before running the command, depending on its settings. Needs Node 22.15 or newer. It uses Chrome if you have it; otherwise it downloads a browser once.

## What's in it

| Screen | What it counts |
|---|---|
| Days | Days you typed a prompt, and your longest streak |
| Prompts | Prompts you typed. Scripts and evals are skipped. |
| Most-played prompt | A short prompt of 2 to 6 plain words you typed in 3+ sessions. Never a name, number, link or path. |
| Tokens | Everything the model read and wrote, and what it wrote |
| Genres | Your prompts sorted into Exploring, Building, Shipping, Fixing, Designing and Writing |
| Tools and apps | Built-in tools, and the connectors you used most (Slack, Notion, Chrome…) |
| Peak hour | The hour you prompted most |
| Agent type | The Operator, The Night Owl, The Shipper, The Conductor… |

Screens with no data are left out. Run with `--year 2025` for another year, or `--agent codex` to pick the agent.

Claude Code deletes logs older than `cleanupPeriodDays` (30 by default). Raise it in `~/.claude/settings.json` so next year's video covers the whole year.

## Privacy

Nothing is uploaded. Your prompts are read in memory to find your most-played prompt and genres. Only that short phrase and the counts end up in the video.

## As a Claude Code skill

```bash
git clone https://github.com/harshit-pi/agent-wrapped-skill ~/.claude/skills/agent-wrapped
```

Then ask: "make my Agent Wrapped".

---

Not affiliated with Anthropic, OpenAI, Google or Spotify. The music is generated in code. MIT licence.
