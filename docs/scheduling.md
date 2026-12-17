# Scheduling posts for the member

Members don't fill in forms. They send you (Claude) what they want to post, in a chat, with a few
words. For example: "Post this photo on Friday at 9am on Instagram and my Page. Write a short
caption in my voice about the retreat."

## What you do

1. Work out from their words: which accounts, which day and time (their time zone from
   `settings.json`), the caption (theirs, or one you write in their voice from the "Reply Desk
   voice" note; show it to them first if you wrote it), and the files.
2. Check the files: Instagram takes JPEG or PNG photos and MP4 or MOV videos (reels). Photos
   between 4:5 and 1.91:1 look best. Up to 10 files make a carousel. Over 25 MB: make it smaller
   first.
3. Open the desk in their Chrome, Schedule tab, and press **Add a post yourself**. Upload the
   files into the dialog's file box (use the browser file upload tool with the files they gave
   you), or paste links. Write the caption, tick the accounts, set the time, press **Schedule**.
4. Check the grid: the new post shows in the right place, with the right account icons. Tell
   them in one line: "Scheduled for Friday 9:00 on @x and your Page."

## Rules

- Keep each Instagram account to a few posts a day. Meta's hard limit is 100, the desk stops at
  `settings.posting.maxInstagramPostsPerDay` (20).
- Facebook groups can't be scheduled. If they want a group post, do it at the sweep through
  Chrome, one group per run, after reading that group's rules.
- Never schedule something they didn't ask for.
