# Reply Desk

An Unsubscribe module. One private page that collects what people write to you on Instagram,
Facebook and YouTube, with a reply drafted in your voice for each one. You read, adjust, press
Approve. It also does comment-to-DM keywords (your own ManyChat) and scheduled posting to several
Instagram accounts and Facebook Pages.

**To set it up, tell your Claude:**

> Set up my Reply Desk from github.com/unsubscribe-hq/reply-desk. Follow its SETUP.md.

Claude does the work and asks you only for decisions, sign-ins, and pasting keys in the right
place. You need the Claude desktop app with Claude in Chrome.

Claude first asks which version you want:

- **Light:** the desk is a private Claude page. No hosting, no Meta app. Claude checks every
  hour while your computer and the Claude app are on. About 30 minutes to set up.
- **Full:** the desk runs on your own free Cloudflare address and talks to Meta directly, so
  replies and keyword messages go out within 5 minutes, even with your computer off. Claude
  makes the GitHub and Cloudflare accounts with you if needed (both free).

## What's inside

| | |
|---|---|
| `SETUP.md` | Step by step instructions for Claude, with a check after every stage (Full) |
| `SETUP-LIGHT.md` | The same for Light |
| `light/` | The desk as a Claude page, for Light (built from `public/` by `scripts/build-light.mjs`) |
| `settings.json` | Your name, colors, fonts, which sources, sweep times, your voice |
| `public/` | The desk page: inbox, keywords, schedule, accounts, activity |
| `src/` | The server part on Cloudflare: Meta connection, comment-to-DM, posting, timers |
| `docs/` | Meta's rules, Meta setup clicks, the sweep prompt, the Light hourly check, scheduling, troubleshooting |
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
