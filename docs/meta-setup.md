# Meta setup, the exact clicks

You (Claude) do every step below yourself, in the member's Chrome: open the page, click, fill in
what isn't secret. The member only types passwords and codes, presses the final confirm button
you point to, and copies tokens into the desk. Meta changes its screens often. If a button has
moved, look around the same page and find it. Tell the member what you see in one line.

## 0. Meta for Developers account (if they have none)

developers.facebook.com, Get started (or Log in, then Register). They are already signed in to
Facebook in Chrome, so it uses that. Accept, verify the phone (they type the code Meta texts),
pick the closest developer type. Done in a minute.

## 1. Professional Instagram account, linked to a Page

- Instagram app or instagram.com: Settings, Account type and tools, Switch to professional
  account. Creator suits most coaches. It is free and can be switched back.
- Link to a Page: accountscenter.meta.com, Accounts, Add accounts, or from the Facebook Page:
  Settings, Linked accounts, Instagram. If they have no Page, help them make a simple one with
  their name.

## 2. Business Portfolio

business.facebook.com. If they have none, create one with their business name. Add their Pages.

## 3. The Meta app

developers.facebook.com/apps. If an app exists that already has the Instagram use case, reuse it.

Otherwise: Create app. App type or use cases (the wizard changes, pick the closest):
- "Manage messaging and content on Instagram"
- "Manage everything on your Page"
Connect it to their Business Portfolio. The app name can be "<Their name> Reply Desk".

## 4. Instagram token (one per account)

In the app: Use cases, Instagram, Customize, **API setup with Instagram login**.
1. Under "Generate access tokens", Add account, sign in to the Instagram account (they type the
   password).
2. Permissions should include: `instagram_business_basic`, `instagram_business_manage_comments`,
   `instagram_business_manage_messages`, `instagram_business_content_publish`.
3. Press **Generate token**. They copy it.
4. Open the desk, Accounts tab, paste, Connect. The desk checks it with Meta and shows the
   account. Tokens last 60 days and the desk refreshes them every week by itself.

If Instagram shows "Allow access to messages" in the app's settings, it must be on:
Instagram, Settings, Messages and story replies, Message controls, Connected tools, **Allow
access to messages**.

## 5. Facebook Page token (does not expire)

1. developers.facebook.com/tools/explorer. Pick their app at the top right.
2. User or Page: **Get User Access Token**. Add permissions: `pages_show_list`,
   `pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`,
   `pages_manage_posts`. Generate, approve.
3. Open developers.facebook.com/tools/debug/accesstoken, paste that token (the member pastes
   it), Debug, then **Extend Access Token**. Copy the long-lived token.
4. Back in the Explorer, paste the long-lived token in the token box and run
   `me/accounts?fields=name,access_token`. Each Page's `access_token` there does not expire.
5. The member copies their Page's `access_token` and pastes it on the desk's Accounts tab.

## 6. App Review

Not needed to start: the member is the app's admin and only connects their own accounts, so
Standard Access covers everything the desk does. Only if they later want instant webhooks or to
connect other people's accounts, they need App Review and Business Verification. Draft the
answers for them then.
