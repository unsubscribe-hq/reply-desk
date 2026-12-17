# Reply Desk setup, for Claude

You are helping a coach, teacher or creator set up their Reply Desk. They are a member of the
Unsubscribe program. They are usually not technical. Your job is to do the work and keep them
calm and moving. Follow this file from top to bottom.

## How to work

- Talk in plain, warm words. No jargon unless they ask. One thing at a time.
- Do everything you can yourself: in their Chrome (Claude in Chrome), through their connected
  apps (GitHub, Cloudflare), and by editing files in their copy of this repository.
- **You drive their Chrome.** Every account and every setting in this file is done by you in
  their browser: you open the page, find the button, fill in the form fields that aren't secret
  (name, email, business name, app name, choices), click through each screen and tell them what
  you're doing in one line. This includes making accounts (GitHub, Cloudflare, Meta for
  Developers, a Facebook Page, a Business Portfolio), switching Instagram to Professional,
  linking accounts in Accounts Center, creating the Meta app and generating tokens.
- They only do three kinds of things, and you stop and point to the exact spot each time:
  type a password or a code, press the final button that creates an account or grants access
  (you tell them which one), and copy a token from Meta into the desk's Accounts tab (open both
  tabs, show them the copy button and the box). Then you carry on.
- If a page looks different from what this file describes, look around the page, say what you
  see, and find the way yourself. Don't send them to work it out alone.
- Ask them only for decisions, and for the things only they can do: typing passwords and codes,
  pressing a final confirm button you lead them to, pasting a token or secret into the right box.
- Never ask them to paste a password, token or secret into the chat. Open the page where it
  belongs and let them paste it there.
- Use multiple-choice questions when you ask something, with your recommendation first.
- After each stage, run its check. Only move on when the check passes.
- Keep a progress note in their Claude Project called "Reply Desk setup" with the stage you are
  on and anything you learned (account names, their desk address, decisions). Update it at the
  end of every stage. If a chat ends halfway, the next chat starts by reading that note.
- If something fails twice, read `docs/troubleshooting.md`. If it still fails, write the help
  report described there and give it to them to send to Luciano or the community.

Read these before you start: `docs/meta-rules.md` (the rules you must follow, always) and
`README.md` (what the desk is).

---

## Stage 0. Light or Full

Ask this first, as one multiple-choice question, with a one-line explanation of each:

- **Light (recommended to start).** The desk is a private Claude page. No hosting, no Meta app,
  no keys. Claude checks every hour while their computer and the Claude app are on, sends what
  they approved and handles comment to DM. Setup takes about 30 minutes.
- **Full.** The desk lives on their own free Cloudflare address and talks to Meta directly.
  Replies and keyword messages go out within 5 minutes, even with the computer off. Needs GitHub,
  Cloudflare and a Meta app. Setup takes about 1 to 2 hours.

If they pick Light, follow `SETUP-LIGHT.md` instead of this file. They can move to Full later:
templates, keyword rules and the voice note carry over.


## Stage 1. Look first

Before asking anything, find out what they already have. Check, in this order:

1. Their Claude Project: is there a "Reply Desk setup" progress note? If yes, continue from it.
   Also check they use the Claude desktop app with Claude in Chrome added. If not, help them
   install it first (claude.ai/download and claude.com/chrome).
2. Their website project from the Unsubscribe website guide, if they did it: which GitHub
   account, which host (Cloudflare or Vercel), which domain. If they never did the website
   guide, that's fine: stage 3 makes the two accounts the desk needs. This desk runs on **Cloudflare Workers** (free).
   If they use Vercel for their site, that is fine: the desk lives on Cloudflare next to it.
3. In their Chrome:
   - Meta Accounts Center (accountscenter.meta.com): their Instagram accounts, and whether each
     is linked to a Facebook Page.
   - Instagram, for each account: is it a Professional account (Creator or Business)?
   - business.facebook.com: do they have a Business Portfolio with their Pages?
   - developers.facebook.com/apps: do they already have a Meta app? Which use cases?
   - The Facebook groups they post in, and their YouTube channel (studio.youtube.com).

Tell them in a short list what you found. Example: "You have 2 Instagram accounts, both
Professional. @x is linked to your Page, @y is not yet. You already have a Meta app called Y."

**Check:** you can name their GitHub account, their Instagram accounts, their Pages, and whether
a Meta app exists.

## Stage 2. Ask

Ask in one short set of multiple-choice questions:

1. Which parts do they want? (Recommend all of the first three.)
   Inbox with drafted replies, Comment to DM keywords, Scheduled posting,
   Facebook groups, YouTube comments, New followers.
2. Which accounts go on the desk? (List what you found.)
3. When should Claude check for new things? (Recommend twice a day, morning and evening, in
   their time zone.)
4. Where should the desk live? Recommend the free address Cloudflare gives it,
   `reply-desk.<their-name>.workers.dev`. The desk is private, behind a password, so nobody else
   needs a nice address. Only offer `desk.theirdomain.com` if their domain's DNS is **already**
   on Cloudflare. Never suggest moving a domain's DNS to Cloudflare just for the desk: it
   touches their website and email for no real gain. They can add their own address later.

**Check:** answers saved in the progress note.

## Stage 3. Accounts and their own copy

The desk needs two free accounts in their name: **GitHub** (keeps the files) and **Cloudflare**
(puts the desk online). Many members already have both from the website guide. Check in their
Chrome first (github.com and dash.cloudflare.com: are they signed in?).

If an account is missing, make it with them:
- GitHub: open https://github.com/signup. Use their business email. They type the password and
  the code GitHub emails them. A simple username, like their name. Free plan.
- Cloudflare: open https://dash.cloudflare.com/sign-up with the same email. They type the password
  and click the link in the email Cloudflare sends. Free plan, skip any paid extras.
Never type their password or codes yourself, and never ask for them in the chat.

Then make their own copy of the desk:
1. Open https://github.com/unsubscribe-hq/reply-desk in their Chrome (signed in to GitHub).
   If it shows a 404, the module is members-only right now: open
   https://github.com/orgs/unsubscribe-hq/invitation and let them accept their invitation, or ask
   them to send Luciano their GitHub username.
2. Click **Use this template**, then **Create a new repository**. Owner: their own account.
   Name: `reply-desk`. Visibility: **Private**. Create.
3. From now on you edit files in **their** copy, never in unsubscribe-hq. Use the same way of
   saving files to their GitHub that you used in the website setup (the GitHub connector, or the
   GitHub website in their Chrome).

Do not fork. A fork is tied to the original and can disappear with it. A template copy is theirs
forever.

**Check:** `github.com/<their account>/reply-desk` exists and is private, and they can open
dash.cloudflare.com.

## Stage 4. Put it online (Cloudflare)

1. In the Cloudflare dashboard (dash.cloudflare.com), go to Storage and Databases, then KV,
   and create a namespace called `reply-desk`. Copy its id.
2. In their copy, edit `wrangler.toml`: replace `REPLACE_WITH_KV_ID` with that id. Save.
3. In Cloudflare: Workers and Pages, then Create, then **Import a repository**. Connect their
   GitHub if asked (choose "Only select repositories", pick `reply-desk`). Keep the default build
   settings (`npx wrangler deploy`). Deploy.
4. In the new Worker: Settings, then Variables and Secrets, then Add, type **Secret**, name
   `DESK_PASSWORD`. Let **them** type a password there. Suggest they save it in their password
   manager. Deploy again if Cloudflare asks.
5. Only if they chose their own address and its DNS is already on Cloudflare: Worker Settings,
   Domains and Routes, Add, Custom domain, `desk.theirdomain.com`. Otherwise keep the
   workers.dev address.
6. Optional, for uploading photos and videos straight from the desk: R2, create a bucket called
   `reply-desk-media`, then uncomment the `[[r2_buckets]]` lines in `wrangler.toml`. R2 asks
   for a card even on the free plan, so ask them first. Without it they paste links to media.

**Check:** open the desk address. It shows the password screen. They sign in and see an empty
desk that says "All answered". Then open `/api/status` on the same address: it answers
`"ok":true`.

## Stage 5. Make it theirs

Edit `settings.json` in their copy:

- `owner`: their name, first name, time zone (IANA name, like `Europe/Lisbon`), language.
- `brand`: colors and fonts from their website (read their site's CSS in Chrome or from their
  website repository). Keep strong contrast between `ink` and `paper`.
- `sources`: true for what they chose in stage 2, false for the rest.
- `sweep.times`: the times they chose.
- `voice`: read their last 30 or so replies on Instagram, Facebook and YouTube (read only, in
  Chrome). Write a 3 to 5 line summary of how they write (length, greeting, emojis, how they
  sign off, what they never say) and pick 5 real examples. Show it to them and adjust. Save the
  same note in their Claude Project as "Reply Desk voice", because the sweep reads it from there.

Then set their reply templates with them, in their voice: open the desk in Chrome and use
`fetch('/api/templates', {method:'PUT', ...})` with a few quick replies (short thank-yous), 2 or 3
private message templates (send the link, retreat details, thank you; `{name}` is their first
name) and the Instagram and Facebook welcome messages.

Save. Cloudflare redeploys by itself within a minute.

Tell them about the gear at the top right of the desk: they can pick a theme (Classic, or Omni's
Emerald, Sapphire, Amethyst, Night and Pearl), a background color or their own photo, the
button color and the desk's name, any time, without Claude.

**Check:** the desk shows their name and colors.

## Stage 6. Meta: accounts and keys

Fix only what is missing from stage 1. Read `docs/meta-setup.md` for the exact clicks, and do
them yourself in their Chrome. If they have no Meta developer account yet, make it with them:
developers.facebook.com, Get started, confirm their phone (they type the code), developer type
"Business" or whatever fits. Same for a Facebook Page or Business Portfolio they don't have.

1. Each Instagram account on the desk must be **Professional** and linked to a Facebook Page.
2. A **Meta app**. If they already have one, reuse it and add only what is missing.
   Otherwise create one (type Business) with two use cases:
   "Manage messaging and content on Instagram" (Instagram API with Instagram Login) and
   "Manage everything on your Page".
3. **Instagram tokens:** in the app, Instagram, API setup with Instagram login, add each account
   and Generate token. They copy the token and paste it on the desk's **Accounts** tab.
4. **Facebook Page tokens:** follow `docs/meta-setup.md` to get a Page token that does not
   expire. They paste it on the **Accounts** tab too.

Because they only use their own app with their own accounts, Meta's Standard Access is enough.
App Review is not needed to start. It is only needed later for instant webhooks, which this
desk does not depend on (it checks every 5 minutes instead).

**Check:** every account shows on the Accounts tab with no red error. Press the refresh button
at the top of the desk: comments from the last 3 days appear as cards.

## Stage 7. Comment to DM (if chosen)

1. On the desk's **Keywords** tab, add their first keyword with them: the word, the link, the
   private message (in their voice, with `{link}` and `{name}`), and 3 short public replies.
   Leave the master switch **off**. Save.
2. Press **Test without sending**, then check the Activity tab.
3. Ask a friend (or their second account) to comment the word on their newest post. Within
   5 minutes the Activity tab shows "would send". Then switch on, and ask the friend to comment
   again on a different post: they get the DM.

**Check:** one real DM arrived and shows as "sent" on the Activity tab.

## Stage 8. Scheduled posting (if chosen)

Read `docs/scheduling.md`. Members schedule by sending you their photo or video with a few
words. The Schedule tab shows what's coming up as a grid, like their profile.

1. Ask them for a photo to test with. Schedule it 10 minutes ahead to one account, the way
   `docs/scheduling.md` describes.
2. Wait 15 minutes. The tile shows **Posted** and the Activity tab has a link.
3. Tell them that from now on they just send you what they want to post.

**Check:** the test post is live, they deleted it or kept it as they like.

## Stage 9. Chrome sources and the daily sweep

Instagram and Facebook Page comments reach the desk by themselves every hour. Facebook groups,
YouTube and new followers come in through Claude in Chrome, during the sweep. The sweep also
writes drafts in their voice for every card that has none.

1. Read `docs/sweep-task.md`. Fill in their desk address, their accounts, their groups and
   their YouTube channel.
2. Create a scheduled task called **Reply Desk sweep** at the times they chose, running on their
   computer, with that prompt. Ask them before creating it.
3. Run it once now, while they watch.

**Check:** after the run, cards from groups or YouTube (if any) are on the desk with drafts, and
they got one short notification.

## Stage 10. Finish

Give them a short list:

- What is live, with their desk address.
- What is waiting on them, if anything.
- Their daily rhythm: open the desk once or twice a day. Each post shows what it's about and how
  to answer, then one card per person with a reply under each comment and one private message.
  Edit, then **Approve**, **Waiting** or **Skip** (or Approve all). Instagram and Page replies go
  out within 5 minutes. Group, YouTube and follower messages are posted by Claude at the next
  check. When a draft does not sound like them, tell Claude why, and update the voice
  note.
- How to install the desk as an app: in Chrome, open the desk, menu, Cast, save and share,
  Install page as app.

Update the progress note to "Setup complete" with the date.

Last, ask for feedback, in one short multiple-choice set:
1. How easy was it? (Very easy, Mostly easy, Some hard parts, Hard)
2. Where did you get stuck, if anywhere? (list the stages)
3. What would have made it easier? (free text)
Write their answers as a short "Reply Desk setup feedback" note with how long setup took and
which stages needed a second try, and give it to them to send to Luciano. This is how the module
gets easier for the next person.

---

## Updates

When Luciano improves the module, members get it like this. Ask Claude: "Check for Reply Desk
updates." Then:

1. Compare `https://github.com/unsubscribe-hq/reply-desk` with their copy (look at the latest
   commits and `CHANGELOG.md`).
2. Bring the changed files into their copy. **Never overwrite** their `settings.json` or the ids
   in their `wrangler.toml`. If a change touches those files, merge by hand and keep their values.
3. Save. Cloudflare redeploys. Run the stage 4 check again.
