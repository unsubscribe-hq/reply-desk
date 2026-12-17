# When something goes wrong

Look up the problem here first. Try the fix once. If it still fails, write the help report at
the bottom.

## The desk

| What they see | What to do |
|---|---|
| The desk address shows a Cloudflare error page | Open the Worker in Cloudflare, Deployments. If the last build failed, read its log. Most often the KV id in `wrangler.toml` is still `REPLACE_WITH_KV_ID`. |
| The desk opens straight into a demo | `DESK_PASSWORD` is not set. Add it as a **Secret** in the Worker's Variables and Secrets, then deploy again. |
| "That password is not right" | They can set a new one: change the `DESK_PASSWORD` secret in Cloudflare. |
| Changes to `settings.json` don't show | Check Cloudflare redeployed (Deployments). Then reload the desk. |
| Upload button missing | R2 is off (optional). Paste links to media instead, or set up R2 (SETUP.md stage 4). |

## Meta

| Error | What to do |
|---|---|
| "The token for this account expired" | Generate a new token in the Meta app and paste it on the Accounts tab. Instagram tokens refresh weekly by themselves, so this only happens if the desk was off for 2 months or the password changed. |
| "missing a permission" | In the Meta app, check the permissions listed in `docs/meta-setup.md` step 4, generate a new token, paste it again. |
| DMs never show up, comments do | Instagram, Settings, Messages and story replies, Message controls, Connected tools: **Allow access to messages** must be on. Also check the `instagram_business_manage_messages` permission. |
| "More than 24 hours since their last message" | Meta's rule. Answer in the Instagram app. |
| Comment to DM does nothing | Master switch on? Rule switch on? The comment is from the last 7 days, on one of the 8 newest posts, and the word matches? The same person only gets one DM per word. Check the Activity tab for "would send" or "failed". |
| Scheduled post failed | Instagram needs a public link to a JPEG or PNG image (or MP4 video). Open the media link in a private window: if it asks for a login, Meta can't fetch it either. |
| Facebook Page comments missing | The Page token must come from `me/accounts` (docs/meta-setup.md step 5), with `pages_read_user_content`. |

## Chrome and the sweep

| What happened | What to do |
|---|---|
| Facebook showed a warning or checkpoint | Stop. Tell the member. Don't run the Facebook part again for 2 days. |
| The sweep didn't run | The computer must be on, with the Claude app open. Check the scheduled task's last run. |
| Cards appear twice | The `key` was missing or different between runs. Fix the key format in the sweep prompt. |

## Help report

When stuck, write this and give it to the member to send to Luciano or post in the community.
Leave out every password, token and secret.

```
Reply Desk help report
Member: [name]
Stage: [stage number and name from SETUP.md]
What we were doing: [one or two lines]
What happened: [the exact error text, or what the screen shows]
What we tried: [the fixes, in order]
Desk address: [address]
Desk status: [paste the answer of /api/status, it has no secrets]
```
