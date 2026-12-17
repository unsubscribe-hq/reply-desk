// Comment-to-DM: someone comments a keyword, they get one private message with your link.
// Your own ManyChat. Runs every few minutes (cron).
//
// Safety, all built in:
//   - master switch, off until you turn it on
//   - each comment handled once, each person gets one DM per rule per account
//   - nothing older than 7 days (Meta's limit for private replies)
//   - a short public reply under the comment ("Sent you a DM"), picked from a few variants
//     so the replies on one post are never all the same (Instagram reads that as spam)

import { ig } from './meta.js';
import { load, putDoc, addLog } from './store.js';

const WEEK = 7 * 86400000;

export function matches(rule, text) {
  const t = String(text || '').toLowerCase();
  return (rule.keywords || []).some(k => new RegExp('(^|[^a-z0-9])' + String(k).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').test(t));
}
function fill(tpl, vars) { return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => vars[k] != null ? vars[k] : m); }
function pick(list, seed) {
  const v = (list || []).filter(Boolean); if (!v.length) return '';
  let h = 0; for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return v[h % v.length];
}

export async function runKeywords(env, settings, opts) {
  opts = opts || {};
  const rules = await load(env, 'rules');
  const live = (rules.list || []).filter(r => r.on !== false && (r.keywords || []).length);
  const out = { on: !!rules.on, checked: 0, sent: 0, errors: [] };
  if (!live.length) return out;
  const accounts = (await load(env, 'accounts')).filter(a => a.platform === 'instagram');
  const st = await load(env, 'kwstate');
  let changed = false;
  const postsToWatch = (settings.keywords && settings.keywords.postsToWatch) || 8;

  for (const a of accounts) {
    let media = [];
    try { media = (await ig('/me/media?fields=id,shortcode,timestamp&limit=' + postsToWatch, a.token)).data || []; }
    catch (e) { out.errors.push('@' + a.username + ': ' + e.message); continue; }
    for (const m of media) {
      const rs = live.filter(r => !r.posts || !r.posts.length || r.posts.includes(m.shortcode));
      if (!rs.length) continue;
      let cs = [];
      try { cs = (await ig('/' + m.id + '/comments?fields=id,text,timestamp,username,from&limit=50', a.token)).data || []; }
      catch (e) { out.errors.push('@' + a.username + ' ' + m.shortcode + ': ' + e.message); continue; }
      for (const c of cs) {
        out.checked++;
        if (st.done[c.id]) continue;
        const who = c.username || '';
        if (who.toLowerCase() === String(a.username).toLowerCase()) continue;
        if (Date.now() - Date.parse(c.timestamp || 0) > WEEK - 3600000) continue;
        const rule = rs.find(r => matches(r, c.text));
        if (!rule) continue;
        const person = rule.id + ':' + a.id + ':' + ((c.from && c.from.id) || who);
        if (!rule.repeat && st.sent[person]) { st.done[c.id] = 'dup'; changed = true; continue; }
        if (!rules.on || opts.dryRun) {
          if (!st.done[c.id]) await addLog(env, { what: 'keyword', status: 'would send (switch is off)', who: '@' + who, rule: rule.id, acct: '@' + a.username });
          st.done[c.id] = 'off'; changed = true; continue;
        }
        const text = fill(rule.message, { link: rule.link || '', name: who, account: a.username });
        try {
          await ig('/me/messages', a.token, { json: { recipient: { comment_id: c.id }, message: { text } } });
          st.done[c.id] = 'sent'; st.sent[person] = Date.now(); changed = true; out.sent++;
          await addLog(env, { what: 'keyword', status: 'sent', who: '@' + who, rule: rule.id, acct: '@' + a.username });
          const pub = pick(rule.publicReply, c.id);
          if (pub) { try { await ig('/' + c.id + '/replies', a.token, { form: { message: '@' + who + ' ' + pub } }); } catch (e) { } }
        } catch (e) {
          st.done[c.id] = 'failed'; changed = true;
          out.errors.push('@' + who + ': ' + e.message);
          await addLog(env, { what: 'keyword', status: 'failed: ' + e.message.slice(0, 160), who: '@' + who, rule: rule.id, acct: '@' + a.username });
        }
      }
    }
  }
  if (changed) {
    // keep the document small: forget who got a DM after a year, and old handled comments
    const yearAgo = Date.now() - 365 * 86400000;
    for (const k of Object.keys(st.sent)) if (st.sent[k] < yearAgo) delete st.sent[k];
    if (Object.keys(st.done).length > 5000) st.done = Object.fromEntries(Object.entries(st.done).slice(-3000));
    await putDoc(env, 'kwstate', st);
  }
  return out;
}
