// Talking to Meta. Two doors:
//   Instagram  graph.instagram.com  (Instagram API with Instagram Login, one token per account)
//   Facebook   graph.facebook.com   (a Page access token per Facebook Page)
// Facebook groups have no door since April 2024: those cards come in through Claude in Chrome.

export const IG = 'https://graph.instagram.com/v23.0';
export const FB = 'https://graph.facebook.com/v23.0';

async function call(base, path, token, opts) {
  opts = opts || {};
  const url = new URL(base + path);
  let body;
  if (opts.form) {
    body = new URLSearchParams(Object.assign({}, opts.form, { access_token: token }));
  } else if (opts.json) {
    body = JSON.stringify(opts.json);
  } else {
    url.searchParams.set('access_token', token);
  }
  const headers = opts.json ? { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } : {};
  const r = await fetch(url, { method: opts.method || (body ? 'POST' : 'GET'), headers, body });
  const j = await r.json().catch(() => ({}));
  if (j && j.error) {
    const e = new Error(j.error.message || 'Meta error');
    e.code = j.error.code; e.sub = j.error.error_subcode;
    throw e;
  }
  return j;
}
export const ig = (path, token, opts) => call(IG, path, token, opts);
export const fb = (path, token, opts) => call(FB, path, token, opts);

// ---- accounts
// Check a pasted token and work out what it belongs to.
export async function identify(token) {
  try {
    const me = await ig('/me?fields=user_id,username,name,profile_picture_url', token);
    if (me.user_id) return { platform: 'instagram', id: String(me.user_id), username: me.username || '', name: me.name || '', picture: me.profile_picture_url || '' };
  } catch (e) { /* not an Instagram token, try Facebook */ }
  const page = await fb('/me?fields=id,name,picture{url}', token);
  if (!page.id) throw new Error('Meta did not recognise that token');
  return { platform: 'facebook', id: String(page.id), username: page.name || '', name: page.name || '', picture: (page.picture && page.picture.data && page.picture.data.url) || '' };
}

const WEEK = 7 * 86400000;
// Instagram tokens last 60 days; refreshing weekly keeps them alive forever.
// Page tokens made from a long-lived user token do not expire.
export async function refreshIfDue(acct) {
  if (acct.platform !== 'instagram' || Date.now() - (acct.refreshed || 0) < WEEK) return false;
  const r = await fetch('https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=' + encodeURIComponent(acct.token));
  const j = await r.json().catch(() => ({}));
  if (j.access_token) { acct.token = j.access_token; acct.refreshed = Date.now(); return true; }
  acct.lastError = (j.error && j.error.message) || 'token refresh failed';
  return true;
}

// ---- replies
export async function sendReply(acct, ref, text) {
  if (ref.type === 'igcomment') {
    const j = await ig('/' + ref.id + '/replies', acct.token, { form: { message: text } });
    return { id: j.id };
  }
  if (ref.type === 'igprivate') {
    // one private DM to the person who wrote a comment, within 7 days of the comment
    const j = await ig('/me/messages', acct.token, { json: { recipient: { comment_id: ref.id }, message: { text } } });
    return { id: j.message_id || j.recipient_id };
  }
  if (ref.type === 'igdm') {
    // only works within 24 hours of their last message
    const j = await ig('/me/messages', acct.token, { json: { recipient: { id: ref.id }, message: { text } } });
    return { id: j.message_id || j.recipient_id };
  }
  if (ref.type === 'fbprivate') {
    // one private message to the person who wrote a comment on your Page
    const j = await fb('/' + acct.id + '/messages', acct.token, { json: { recipient: { comment_id: ref.id }, message: { text } } });
    return { id: j.message_id };
  }
  if (ref.type === 'fbcomment') {
    const j = await fb('/' + ref.id + '/comments', acct.token, { form: { message: text } });
    return { id: j.id };
  }
  throw new Error('This card has no way to send from the desk');
}

// Friendlier words for the errors people actually meet.
export function explain(err) {
  const m = String((err && err.message) || err || '');
  if (/outside of allowed window|24 hour/i.test(m)) return 'More than 24 hours since their last message. Answer this one in the Instagram app.';
  if (/session has expired|Error validating access token|expired/i.test(m)) return 'The token for this account expired. Make a new one and paste it on the Accounts tab.';
  if (/permission|not authorized|\(#10\)|\(#200\)/i.test(m)) return 'Meta says the app is missing a permission for this. Check the Meta app permissions, or wait for App Review.';
  if (/rate limit|too many|\(#4\)|\(#32\)/i.test(m)) return 'Meta asked us to slow down. The desk will try again later.';
  return m.slice(0, 240);
}
