// Pulls new comments and DMs from Meta's door into cards on the desk.
// Runs every hour by itself, and when you press Refresh.
// Drafts: cards arrive with an empty draft. Claude's sweep fills drafts in your voice
// (see docs/sweep-task.md). Keyword comments that comment-to-DM already handled are skipped.

import { ig, fb } from './meta.js';
import { load, addItems } from './store.js';

const DAY = 86400000;

export async function refreshInbox(env, settings) {
  const days = Math.max(1, Math.min(14, (settings.sweep && settings.sweep.lookbackDays) || 3));
  const since = Date.now() - days * DAY;
  const accounts = await load(env, 'accounts');
  const kw = await load(env, 'kwstate');
  const rules = await load(env, 'rules');
  const out = { added: 0, errors: [] };
  const cards = [];

  for (const a of accounts) {
    try {
      if (a.platform === 'instagram') cards.push(...await igCards(a, since, kw, rules, out));
      if (a.platform === 'facebook') cards.push(...await fbCards(a, since, out));
    } catch (e) { out.errors.push((a.username || a.id) + ': ' + e.message); }
  }
  const added = await addItems(env, cards);
  out.added = added.length;
  return out;
}

function isKeywordOnly(text, rules) {
  const t = String(text || '').trim().toLowerCase();
  return (rules.list || []).some(r => (r.keywords || []).some(k => t === String(k).toLowerCase() || t.replace(/[^a-z0-9]/g, '') === String(k).toLowerCase()));
}

async function igCards(a, since, kw, rules, out) {
  const me = String(a.username || '').toLowerCase();
  const cards = [];
  const media = (await ig('/me/media?fields=id,shortcode,permalink,caption,timestamp&limit=12', a.token)).data || [];
  for (const m of media) {
    let cs = [];
    try { cs = (await ig('/' + m.id + '/comments?fields=id,text,timestamp,username,replies{id,text,timestamp,username}&limit=50', a.token)).data || []; }
    catch (e) { out.errors.push('@' + a.username + ' comments: ' + e.message); continue; }
    const title = String(m.caption || '').split('\n')[0].slice(0, 120) || 'Your post';
    const url = m.permalink || ('https://www.instagram.com/p/' + m.shortcode + '/');
    const take = (c, parent) => {
      const who = String(c.username || '');
      if (!who || who.toLowerCase() === me) return;
      if (Date.parse(c.timestamp || 0) < since) return;
      if (kw.done[c.id]) return;                       // comment-to-DM already answered it
      if (!parent && isKeywordOnly(c.text, rules)) return;
      const reps = (c.replies && c.replies.data) || [];
      if (!parent && reps.some(r => String(r.username || '').toLowerCase() === me)) return; // you already replied
      cards.push({
        key: 'ig:c:' + c.id, source: 'instagram', kind: 'comment', account: '@' + a.username,
        who: '@' + who, whoUrl: 'https://www.instagram.com/' + who + '/', text: c.text || '',
        context: parent ? 'Reply under @' + (parent.username || '') + ': ' + String(parent.text || '').slice(0, 160) : '',
        postTitle: title, postUrl: url, openUrl: url, when: c.timestamp, postKey: 'ig-' + m.shortcode, tag: true,
        ref: { type: 'igcomment', id: c.id, acct: a.key }
      });
    };
    for (const c of cs) {
      take(c, null);
      const reps = (c.replies && c.replies.data) || [];
      reps.forEach((r, i) => { if (!reps.slice(i + 1).some(x => String(x.username || '').toLowerCase() === me)) take(r, c); });
    }
  }
  // Direct messages. Needs the instagram_business_manage_messages permission.
  try {
    const convs = (await ig('/me/conversations?platform=instagram&fields=id,updated_time,participants&limit=20', a.token)).data || [];
    for (const cv of convs) {
      if (Date.parse(cv.updated_time || 0) < since) continue;
      const ids = ((await ig('/' + cv.id + '?fields=messages.limit(5){id}', a.token)).messages || {}).data || [];
      const msgs = [];
      for (const x of ids) { try { msgs.push(await ig('/' + x.id + '?fields=id,from,message,created_time', a.token)); } catch (e) { } }
      const other = ((cv.participants && cv.participants.data) || []).find(p => String(p.username || '').toLowerCase() !== me) || {};
      if (!msgs.length || !other.id) continue;
      if (String((msgs[0].from || {}).username || '').toLowerCase() === me) continue; // you answered last
      const theirs = [];
      for (const m of msgs) { if (String((m.from || {}).username || '').toLowerCase() === me) break; theirs.unshift(m.message || ''); }
      cards.push({
        key: 'ig:dm:' + msgs[0].id, source: 'instagram', kind: 'dm', account: '@' + a.username,
        who: '@' + (other.username || ''), whoUrl: other.username ? 'https://www.instagram.com/' + other.username + '/' : '',
        text: theirs.filter(Boolean).join('\n'), context: 'Private message', postTitle: 'Direct messages',
        openUrl: 'https://www.instagram.com/direct/inbox/', when: msgs[0].created_time, postKey: 'ig-dms-' + a.username, tag: false,
        ref: { type: 'igdm', id: String(other.id), acct: a.key }
      });
    }
  } catch (e) { out.errors.push('@' + a.username + ' messages: ' + e.message); }
  return cards;
}

async function fbCards(a, since, out) {
  const cards = [];
  const feed = (await fb('/' + a.id + '/feed?fields=id,message,permalink_url,created_time,comments.limit(25){id,message,from,created_time,permalink_url,comments.limit(10){from}}&limit=10', a.token)).data || [];
  for (const p of feed) {
    for (const c of ((p.comments && p.comments.data) || [])) {
      const from = c.from || {};
      if (from.id === a.id) continue;
      if (Date.parse(c.created_time || 0) < since) continue;
      const replied = ((c.comments && c.comments.data) || []).some(r => (r.from || {}).id === a.id);
      if (replied) continue;
      cards.push({
        key: 'fb:c:' + c.id, source: 'facebook', kind: 'comment', account: a.username,
        who: from.name || 'Someone', text: c.message || '',
        postTitle: String(p.message || '').split('\n')[0].slice(0, 120) || 'Your post',
        postUrl: p.permalink_url || '', openUrl: c.permalink_url || p.permalink_url || '', when: c.created_time, postKey: 'fb-' + p.id,
        ref: { type: 'fbcomment', id: c.id, acct: a.key }
      });
    }
  }
  return cards;
}
