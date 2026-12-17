# Reply Desk setup, for Claude

The desk is a private Claude page (an artifact) with its own database. No hosting, no Meta app,
no keys. A scheduled task on their computer does the work
through Claude in Chrome: it reads new comments and messages, writes drafts, sends what they
approved, and handles comment to DM.

It needs their computer on with the Claude desktop app open and Claude in Chrome added. When the
computer is off, nothing is lost: the next check catches up (Meta allows a private reply to a
comment for 7 days).

Use the "How to work" rules at the top of `docs/advanced-server-setup.md` (plain words, you drive their Chrome, they only
type passwords and codes and press final buttons, never secrets in chat, multiple-choice
questions, a check after each stage, a progress note called "Reply Desk setup" in their Claude
Project). Read `docs/meta-rules.md` before you start. Everything there applies here, and the
Chrome limits apply to every send.

---

## Stage 1. Look first

Before asking anything, check their Claude Project for a "Reply Desk setup" progress note and
continue from it if there is one. Check they use the Claude desktop app with Claude in Chrome.
Then look, in their Chrome, at:

- Their Instagram accounts, and whether each is Professional and linked to a Facebook Page
  (accountscenter.meta.com).
- Meta Business Suite (business.facebook.com): open the Inbox. It shows Instagram and Facebook
  comments and messages in one place, and lets you send a private reply to a comment. This is
  where most of the desk's work happens. If an account is missing there, Stage 4 fixes it.
- The Facebook groups they post in, their YouTube channel (studio.youtube.com).

**Check:** you can name their accounts and you have seen the Business Suite inbox.

## Stage 2. Ask

1. Which parts do they want? (Recommend the first three.) Inbox with drafted replies, Comment to
   DM keywords, Scheduled posting, Facebook groups, YouTube comments, New followers.
2. Which accounts go on the desk?
3. How often should Claude check? Recommend every hour during their waking hours (for example
   8:00 to 22:00 in their time zone). Fewer checks are fine. Comment to DM answers within the
   hour, not within minutes.

**Check:** answers in the progress note.

## Stage 3. Make the desk

1. Create a new private Claude page (artifact) from the four files in `light/` of this
   repository: `index.html`, `desk.css`, `desk.js`, `icon.svg`. Title it "Reply Desk". Give it
   the database capability (`db`). Do not share it.
2. Fill the database (your artifact database tool, one write at a time):
   - `settings/desk`: `owner` (name, firstName, timezone, language), `brand` (deskTitle, accent,
     ink, paper, background, theme, headingFont, bodyFont: read their website's colors and fonts
     in Chrome; keep strong contrast), `sources` (true for what they chose).
   - `settings/accounts`: `{ list: [{ key: "instagram:<username>", platform: "instagram",
     username: "<username>" }, { key: "facebook:<page>", platform: "facebook", username: "<Page name>" }] }`.
     Names only. The desk never stores a token or password.
   - `settings/templates`: a few quick replies, 2 or 3 private message templates (`{name}` is
     their first name) and the Instagram and Facebook welcome messages, all in their voice.
   - `settings/rules` (if they chose Comment to DM): `{ on: false, list: [{ id, on: true,
     keywords: ["GUIDE"], link, message, publicReply: ["Sent you a DM 🙏", ...] }] }`. Leave the
     master switch off until Stage 6.
3. Voice: read their last 30 or so replies (read only) and write a 3 to 5 line "Reply Desk
   voice" note in their Claude Project with 5 real examples. Show it to them and adjust.
4. Open the desk and show them around. Tell them about the gear (theme, background, photo,
   button color, desk name), and that they can ask you to make it look like their website.
   Suggest they pin it or install it as an app from the page's menu.

**Check:** the desk opens with their name, colors and accounts.

## Stage 4. Meta Business Suite

Fix only what Stage 1 found missing, in their Chrome: switch an Instagram account to
Professional, link it to their Page in Accounts Center, add the Page to Business Suite. They type
passwords and codes and press the final confirm buttons. No Meta app, no tokens.

**Check:** every desk account shows in the Business Suite inbox.

## Stage 5. The hourly check

1. Read `docs/hourly-check.md`. Fill in the desk's address (the artifact link), their accounts,
   groups, YouTube channel and the parts they chose.
2. Ask them, then create a scheduled task called **Reply Desk check** that runs on their computer
   at the times they chose, with that prompt.
3. Run it once now while they watch. Cards appear on the desk with drafts.

**Check:** new cards on the desk, a line in Activity, one short notification.

## Stage 6. Comment to DM (if chosen)

With them, pick the words and write the message and public replies (Keywords tab or the
database). Then ask them to comment the word on one of their own posts from another account or a
friend's. Run the check. The friend gets the message and the comment gets a public reply. Then
turn the master switch on.

**Check:** the test message arrived, and Activity shows "sent".

## Stage 7. Scheduled posting (if chosen)

The desk schedules through Meta Business Suite's planner, so posts go out on time even when the
computer is off. When they send you a photo or video with a few words, you write the caption in
their voice if they want, pick the time, schedule it in the planner in Chrome (they press the
final Schedule button the first time; later they can tell you to go ahead), and add a card to
`posts/<id>` in the desk database (`at`, `caption`, `targets`, `status: "queued"`) so it shows
under Coming up. Mark it `posted` after its time passes.

**Check:** a test post is in the planner and on the Coming up grid.

## Stage 8. Finish

Give them a short list of what is live and what is waiting on them. Their rhythm: they open the desk once
or twice a day, edit and **Approve**. Everything approved goes out at the next check, as long as
the computer and the Claude app are on.
Update the progress note to "Setup complete" with the date.

Last, ask for feedback, in one short multiple-choice set:
1. How easy was it? (Very easy, Mostly easy, Some hard parts, Hard)
2. Where did you get stuck, if anywhere? (list the stages)
3. What would have made it easier? (free text)
Write their answers as a short "Reply Desk setup feedback" note with how long setup took and
which stages needed a second try, and give it to them to send to Luciano.
