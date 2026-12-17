# Reply Desk

An Unsubscribe module. One private page that collects what people write to you on Instagram,
Facebook and YouTube, with a reply drafted in your voice for each one. You read, adjust, press
Approve. It also does comment-to-DM keywords (your own ManyChat) and scheduled posting to several
Instagram accounts and Facebook Pages.

**To set it up, tell your Claude:**

> Set up my Reply Desk from github.com/unsubscribe-hq/reply-desk. Follow its SETUP.md.

Claude does the work and asks you only for decisions, sign-ins, and pasting keys in the right
place. You need the Claude desktop app with Claude in Chrome.

The desk is a private Claude page. Claude checks your accounts every hour in your Chrome while your
computer and the Claude app are on: it brings in new comments and messages, drafts replies,
sends what you approved and answers keyword comments. Setup takes about 30 minutes.

## What's inside

| | |
|---|---|
| `SETUP.md` | Step by step instructions for Claude, with a check after every stage |
| `light/` | The desk page Claude makes for you (built from `public/` by `scripts/build-light.mjs`) |
| `settings.json` | Your name, colors, fonts, which sources, sweep times, your voice |
| `public/` | The desk page: inbox, keywords, schedule, accounts, activity |
| `src/`, `wrangler.toml` | Advanced, optional: the desk on its own Cloudflare server (`docs/advanced-server-setup.md`) |
| `docs/` | Meta's rules, Meta setup clicks, the sweep prompt, the hourly check, scheduling, troubleshooting |
| `public/demo.json` | Made-up data. Add `?demo` to your desk address to see the demo |

The gear at the top right changes the look: six themes (Classic, and Omni's Emerald, Sapphire, Amethyst, Night, Pearl), background color or your own image, button color, the desk's name. It saves on the desk for every device. Your brand defaults live in `settings.json`.

## How it connects

- **Meta's door (official API):** Instagram professional accounts and Facebook Pages. Comments,
  DMs, replies, comment-to-DM, publishing. Checked every 5 minutes (keywords, posts) and every
  hour (inbox).
- **Your Chrome (Claude in Chrome):** Facebook groups, YouTube Studio, new followers. Read during
  the twice-daily sweep, slowly, and never sends anything.

## Costs

Cloudflare Workers and KV: free plan. Meta API: free. Optional R2 for uploads: free up to 10 GB.

## License

For members of Unsubscribe, for their own business. See `LICENSE.md`.
