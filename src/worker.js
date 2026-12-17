// Reply Desk: the server part. One Cloudflare Worker serves the desk page (public/),
// answers the desk's /api calls, and runs on a timer for comment-to-DM, scheduled posts
// and the hourly inbox refresh.

import settings from '../settings.json';
import { load, putDoc, addItems, addLog, cleanItem, newId } from './store.js';
import { identify, refreshIfDue, sendReply, explain } from './meta.js';
import { refreshInbox } from './inbox.js';
import { runKeywords } from './keywords.js';
import { runPosts } from './posts.js';

const json = (data, status) => new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const bad = (msg, status) => json({ ok: false, error: msg }, status || 400);

// ---- login: one password (DESK_PASSWORD secret), kept in a signed cookie for 30 days
async function sign(env) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.DESK_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('reply-desk-session-v1'));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function authed(req, env) {
  if (!env.DESK_PASSWORD) return false;
  const m = /(?:^|;\s*)desk=([a-f0-9]{64})/.exec(req.headers.get('Cookie') || '');
  return !!m && m[1] === await sign(env);
}
function publicAccount(a) {
  const { token, ...rest } = a; return rest;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const p = url.pathname;

    // uploaded media must be public: Meta fetches it from this address when it posts
    if (p.startsWith('/media/')) {
      const key = decodeURIComponent(p.slice(7));
      if (env.MEDIA) {
        const obj = await env.MEDIA.get(key);
        if (obj) return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata && obj.httpMetadata.contentType || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000' } });
      }
      const kv = await env.DESK.getWithMetadata('media:' + key, 'stream');
      if (!kv.value) return new Response('Not found', { status: 404 });
      return new Response(kv.value, { headers: { 'Content-Type': (kv.metadata && kv.metadata.type) || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000' } });
    }
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);

    if (p === '/api/me') {
      const signedIn = await authed(req, env);
      return json({ ok: true, demo: !env.DESK_PASSWORD, signedIn, settings: publicSettings(), uploads: true, appearance: signedIn ? await env.DESK.get('appearance', 'json') : null });
    }
    if (p === '/api/login' && req.method === 'POST') {
      if (!env.DESK_PASSWORD) return bad('No password set yet. Add DESK_PASSWORD in the Cloudflare dashboard.', 400);
      const body = await req.json().catch(() => ({}));
      if (String(body.password || '') !== env.DESK_PASSWORD) { await new Promise(r => setTimeout(r, 800)); return bad('That password is not right', 401); }
      return new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'desk=' + await sign(env) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000' } });
    }
    if (p === '/api/logout') return new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'desk=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' } });

    if (!await authed(req, env)) return bad('Please sign in', 401);
    try { return await api(req, env, ctx, url); }
    catch (e) { return bad(explain(e), 500); }
  },

  async scheduled(event, env, ctx) {
    const minute = new Date(event.scheduledTime).getUTCMinutes();
    const status = { t: new Date().toISOString() };
    try { status.keywords = await runKeywords(env, settings); } catch (e) { status.keywordsError = e.message; }
    try { status.posts = await runPosts(env, settings); } catch (e) { status.postsError = e.message; }
    try { status.replies = await sendApproved(env); } catch (e) { status.repliesError = e.message; }
    if (minute < 5) {
      try { status.tokens = await refreshTokens(env); } catch (e) { status.tokensError = e.message; }
      try { status.inbox = await refreshInbox(env, settings); } catch (e) { status.inboxError = e.message; }
    }
    // write the status at most once an hour, or when something happened (keeps KV writes low)
    const happened = (status.keywords && status.keywords.sent) || (status.posts && status.posts.moved) || (status.replies && status.replies.sent) || status.keywordsError || status.postsError;
    if (minute < 5 || happened) await putDoc(env, 'status', status);
  }
};

async function sendCard(env, it, accounts) {
  const a = (accounts || await load(env, 'accounts')).find(x => x.key === it.ref.acct);
  if (!a) { it.lastError = 'The account for this card is not connected'; return { ok: false, error: it.lastError }; }
  it.sentParts = it.sentParts || {};
  try {
    // 1. the public reply (or the answer in their DMs)
    if (String(it.draft || '').trim() && !it.sentParts.reply) {
      const text = it.tag !== false && it.kind === 'comment' && it.ref.type === 'igcomment' && !/^@/.test(it.draft) ? it.who + ' ' + it.draft : it.draft;
      await sendReply(a, it.ref, text); it.sentParts.reply = true;
    }
    // 2. the one private message for this person, sent as a private reply to their comment
    if (String(it.dm || '').trim() && !it.sentParts.dm && it.kind === 'comment') {
      const type = it.ref.type === 'igcomment' ? 'igprivate' : it.ref.type === 'fbcomment' ? 'fbprivate' : '';
      if (type) { await sendReply(a, { type, id: it.ref.id }, it.dm); it.sentParts.dm = true; }
    }
    it.status = 'sent'; it.sentAt = new Date().toISOString(); it.lastError = '';
    await addLog(env, { what: 'reply', status: 'sent' + (it.sentParts.dm ? ' with a private message' : ''), who: it.who, acct: it.account });
    return { ok: true };
  } catch (e) {
    it.lastError = explain(e);
    await addLog(env, { what: 'reply', status: 'failed: ' + it.lastError, who: it.who, acct: it.account });
    return { ok: false, error: it.lastError };
  }
}

// Approved cards that came through Meta (after "Approve all") go out a few per run.
async function sendApproved(env) {
  const items = await load(env, 'items');
  const due = items.filter(i => i.status === 'approved' && i.ref && i.ref.type && !i.lastError).slice(0, 15);
  if (!due.length) return { sent: 0 };
  const accounts = await load(env, 'accounts');
  let sent = 0;
  for (const it of due) { if ((await sendCard(env, it, accounts)).ok) sent++; }
  await putDoc(env, 'items', items);
  return { sent };
}

function publicSettings() {
  return { owner: settings.owner, brand: settings.brand, sources: settings.sources, posting: settings.posting, sweep: settings.sweep };
}

async function refreshTokens(env) {
  const accounts = await load(env, 'accounts');
  let changed = false;
  for (const a of accounts) { try { if (await refreshIfDue(a)) changed = true; } catch (e) { a.lastError = e.message; changed = true; } }
  if (changed) await putDoc(env, 'accounts', accounts);
  return { checked: accounts.length };
}

async function api(req, env, ctx, url) {
  const p = url.pathname, m = req.method;
  const body = (m === 'POST' || m === 'PUT' || m === 'PATCH') && (req.headers.get('Content-Type') || '').includes('json') ? await req.json().catch(() => ({})) : null;

  // ---- cards
  if (p === '/api/items' && m === 'GET') {
    const view = url.searchParams.get('view') || 'open';
    const items = await load(env, 'items');
    const open = ['waiting', 'approved'];
    const counts = { waiting: 0, approved: 0, sent: 0 };
    for (const i of items) { if (i.status === 'waiting') counts.waiting++; else if (i.status === 'approved') counts.approved++; else if (i.status === 'sent' || i.status === 'done') counts.sent++; }
    return json({ ok: true, counts, items: items.filter(i => view === 'all' || (view === 'open' ? open.includes(i.status) : !open.includes(i.status))).slice(0, 600) });
  }
  if (p === '/api/items' && m === 'POST') {
    // Claude's sweep adds cards here (from Chrome, signed in to the desk). Same key = skipped.
    const list = Array.isArray(body) ? body : (body && body.items) || [];
    if (!list.length || list.length > 200) return bad('Send between 1 and 200 cards');
    const added = await addItems(env, list);
    return json({ ok: true, added: added.length });
  }
  if (p === '/api/items/approve-all' && m === 'POST') {
    // everything waiting that has a draft becomes approved. Meta cards go out on the next
    // timer run (a few at a time), Chrome cards are posted by Claude at the next check.
    const items = await load(env, 'items');
    let n = 0;
    const src = body && body.source && body.source !== 'all' ? body.source : '';
    for (const i of items) if (i.status === 'waiting' && (!src || i.source === src) && (String(i.draft || '').trim() || String(i.dm || '').trim())) { i.status = 'approved'; i.approvedAt = new Date().toISOString(); n++; }
    if (n) await putDoc(env, 'items', items);
    return json({ ok: true, approved: n });
  }
  let mm = /^\/api\/items\/([\w-]+)(\/approve)?$/.exec(p);
  if (mm) {
    const items = await load(env, 'items');
    const it = items.find(i => i.id === mm[1]);
    if (!it) return bad('Card not found', 404);
    if (!mm[2] && (m === 'PATCH' || m === 'POST')) {
      for (const k of ['draft', 'dm', 'status', 'note']) if (body && body[k] != null) it[k] = cleanItem(Object.assign({}, it, { [k]: body[k] }))[k];
      if (body && body.status === 'approved') { it.approvedAt = new Date().toISOString(); it.lastError = ''; }
      await putDoc(env, 'items', items);
      return json({ ok: true, item: it });
    }
    if (mm[2] && m === 'POST') {
      // Approve. A card that came through Meta goes out now. A card from Chrome waits as
      // "approved" until Claude posts it at the next check.
      const text = String((body && body.text) || it.draft || '').trim();
      if (!text) return bad('Write a reply first');
      it.draft = text;
      if (!it.ref || !it.ref.type) {
        it.status = 'approved'; it.approvedAt = new Date().toISOString();
        await putDoc(env, 'items', items);
        return json({ ok: true, item: it });
      }
      const r = await sendCard(env, it);
      await putDoc(env, 'items', items);
      if (!r.ok) return bad(r.error, 502);
      return json({ ok: true, item: it });
    }
  }
  if (p === '/api/refresh' && m === 'POST') return json({ ok: true, result: await refreshInbox(env, settings) });

  // ---- reply templates: quick replies, private message templates, welcome messages
  if (p === '/api/templates' && m === 'GET') return json({ ok: true, templates: await load(env, 'templates') });
  if (p === '/api/templates' && m === 'PUT') {
    const t = body || {};
    const clean = {
      quick: (t.quick || []).map(x => String(x).slice(0, 300)).filter(Boolean).slice(0, 12),
      dm: (t.dm || []).map(x => ({ name: String(x.name || '').slice(0, 40), text: String(x.text || '').slice(0, 1500) })).filter(x => x.name && x.text).slice(0, 12),
      welcome: { instagram: String((t.welcome || {}).instagram || '').slice(0, 1000), facebook: String((t.welcome || {}).facebook || '').slice(0, 1000) }
    };
    await putDoc(env, 'templates', clean);
    return json({ ok: true, templates: clean });
  }

  // ---- accounts
  if (p === '/api/accounts' && m === 'GET') return json({ ok: true, accounts: (await load(env, 'accounts')).map(publicAccount) });
  if (p === '/api/accounts' && m === 'POST') {
    const token = String((body && body.token) || '').trim();
    if (token.length < 20) return bad('Paste the whole token');
    const who = await identify(token);
    const accounts = await load(env, 'accounts');
    const key = who.platform + ':' + who.id;
    const a = Object.assign(accounts.find(x => x.key === key) || {}, who, { key, token, refreshed: Date.now(), lastError: '' });
    if (!accounts.includes(a)) accounts.push(a);
    await putDoc(env, 'accounts', accounts);
    await addLog(env, { what: 'account', status: 'connected', acct: (who.platform === 'instagram' ? '@' : '') + who.username });
    return json({ ok: true, account: publicAccount(a) });
  }
  mm = /^\/api\/accounts\/(.+)$/.exec(p);
  if (mm && m === 'DELETE') {
    const key = decodeURIComponent(mm[1]);
    await putDoc(env, 'accounts', (await load(env, 'accounts')).filter(a => a.key !== key));
    return json({ ok: true });
  }

  // ---- keyword rules
  if (p === '/api/rules' && m === 'GET') return json({ ok: true, rules: await load(env, 'rules') });
  if (p === '/api/rules' && m === 'PUT') {
    const r = body || {};
    const clean = {
      on: !!r.on,
      list: (r.list || []).slice(0, 50).map(x => ({
        id: String(x.id || newId('r')).slice(0, 40),
        on: x.on !== false,
        keywords: (x.keywords || []).map(k => String(k).trim()).filter(Boolean).slice(0, 10),
        message: String(x.message || '').slice(0, 900),
        link: String(x.link || '').slice(0, 500),
        publicReply: (x.publicReply || []).map(String).filter(Boolean).slice(0, 6),
        posts: (x.posts || []).map(String).filter(Boolean).slice(0, 20),
        repeat: !!x.repeat
      }))
    };
    await putDoc(env, 'rules', clean);
    return json({ ok: true, rules: clean });
  }
  if (p === '/api/rules/test' && m === 'POST') return json({ ok: true, result: await runKeywords(env, settings, { dryRun: true }) });

  // ---- scheduled posts
  if (p === '/api/posts' && m === 'GET') return json({ ok: true, posts: await load(env, 'posts') });
  if (p === '/api/posts' && m === 'POST') {
    const x = body || {};
    const posts = await load(env, 'posts');
    const at = Date.parse(x.at);
    if (!at) return bad('Pick a date and time');
    if (!(x.targets || []).length) return bad('Pick at least one account');
    const igTarget = (x.targets || []).some(k => k.startsWith('instagram:'));
    if (igTarget && !(x.media || []).length) return bad('Instagram needs an image or a video');
    const post = Object.assign(posts.find(q => q.id === x.id && q.status === 'queued') || { id: newId('p'), results: {} }, {
      at: new Date(at).toISOString(), caption: String(x.caption || '').slice(0, 2200),
      media: (x.media || []).map(String).slice(0, 10), targets: (x.targets || []).map(String), status: 'queued'
    });
    if (!posts.includes(post)) posts.push(post);
    posts.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    await putDoc(env, 'posts', posts.slice(-400));
    return json({ ok: true, post });
  }
  mm = /^\/api\/posts\/([\w-]+)$/.exec(p);
  if (mm && m === 'DELETE') {
    await putDoc(env, 'posts', (await load(env, 'posts')).filter(q => !(q.id === mm[1] && q.status === 'queued')));
    return json({ ok: true });
  }
  if (p === '/api/upload' && m === 'POST') {
    // Photos and videos for scheduled posts. Meta fetches them from /media/... when it posts.
    // Kept in R2 if the bucket is set up, otherwise in the desk's own store (up to 25 MB each).
    const type = req.headers.get('Content-Type') || 'application/octet-stream';
    if (!/^(image\/(jpeg|png)|video\/(mp4|quicktime))$/.test(type)) return bad('Use a JPEG or PNG photo, or an MP4 or MOV video');
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/quicktime': 'mov' }[type];
    const key = new Date().toISOString().slice(0, 10) + '/' + newId('m') + '.' + ext;
    if (env.MEDIA) await env.MEDIA.put(key, req.body, { httpMetadata: { contentType: type } });
    else {
      const buf = await req.arrayBuffer();
      if (buf.byteLength > 25 * 1024 * 1024) return bad('That file is over 25 MB. Make it smaller, or ask Claude to turn on the media bucket.');
      await env.DESK.put('media:' + key, buf, { metadata: { type }, expirationTtl: 60 * 86400 });
    }
    return json({ ok: true, url: url.origin + '/media/' + key });
  }

  // ---- look and feel, set with the gear on the desk
  if (p === '/api/appearance' && m === 'PUT') {
    const v = body || {};
    const color = c => /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c) : null;
    const image = String(v.image || '');
    if (image && (!/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > 3000000)) return bad('That image is too big. Try a smaller one.');
    const THEMES = ['classic', 'emerald', 'sapphire', 'amethyst', 'night', 'pearl'];
    const look = { theme: THEMES.includes(v.theme) ? v.theme : 'classic', bg: color(v.bg) || '', accent: color(v.accent) || '', image, dim: Math.max(0, Math.min(90, Number(v.dim) || 0)), title: String(v.title || settings.brand.deskTitle).slice(0, 40) };
    await putDoc(env, 'appearance', look);
    return json({ ok: true, appearance: look });
  }

  // ---- status and history, for you and for Claude's checks
  if (p === '/api/log') return json({ ok: true, log: await load(env, 'log') });
  if (p === '/api/status') {
    const [items, accounts, rules, posts, status] = await Promise.all([load(env, 'items'), load(env, 'accounts'), load(env, 'rules'), load(env, 'posts'), env.DESK.get('status', 'json')]);
    return json({
      ok: true, lastRun: status,
      waiting: items.filter(i => i.status === 'waiting').length,
      accounts: accounts.map(a => ({ key: a.key, name: a.username, error: a.lastError || '' })),
      keywordSwitch: rules.on, keywordRules: rules.list.length,
      queuedPosts: posts.filter(q => q.status === 'queued').length
    });
  }
  return bad('Unknown request', 404);
}
