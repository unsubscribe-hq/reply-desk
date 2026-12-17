// Reply Desk page. Talks to /api on your own Worker. In demo mode (no password set yet,
// or ?demo in the address) it uses made-up data from demo.json and sends nothing.
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (id, cls) => `<svg${cls ? ` class="${cls}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;

  const SOURCES = {
    instagram: { label: 'Instagram', icon: 'i-instagram' },
    facebook: { label: 'Facebook', icon: 'i-facebook' },
    fbgroup: { label: 'Groups', icon: 'i-fbgroup' },
    youtube: { label: 'YouTube', icon: 'i-youtube' },
    tiktok: { label: 'TikTok', icon: 'i-tiktok' },
    followers: { label: 'Followers', icon: 'i-followers' },
    community: { label: 'Community', icon: 'i-community' },
    email: { label: 'Email', icon: 'i-email' },
    other: { label: 'Other', icon: 'i-other' }
  };
  const KINDS = { comment: 'Comment', dm: 'Message', follow: 'New follower', request: 'Friend request', mention: 'Mention', post: 'Post' };

  let state = { demo: false, settings: {}, items: [], view: 'inbox', source: 'all', status: 'open', accounts: [], rules: { on: false, list: [] }, posts: [], media: [], log: [] };

  // ---------- API (or the demo stand-in)
  let demoData = null;
  async function api(path, opts) {
    opts = opts || {};
    if (state.demo) return demoApi(path, opts);
    const r = await fetch(path, { method: opts.method || 'GET', headers: opts.body && !(opts.raw) ? { 'Content-Type': 'application/json' } : (opts.type ? { 'Content-Type': opts.type } : {}), body: opts.raw ? opts.body : (opts.body ? JSON.stringify(opts.body) : undefined), credentials: 'same-origin' });
    const j = await r.json().catch(() => ({ ok: false, error: 'No answer from the desk' }));
    if (r.status === 401 && path !== '/api/login') { showLogin(); throw new Error('Please sign in'); }
    if (!j.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }
  async function demoApi(path, opts) {
    if (!demoData) demoData = await loadDemo();
    const d = demoData, m = opts.method || 'GET', b = opts.body || {};
    await new Promise(r => setTimeout(r, 250));
    if (path.startsWith('/api/items?')) { const v = new URLSearchParams(path.split('?')[1]).get('view'); const open = ['waiting', 'approved']; return { ok: true, items: d.items.filter(i => v === 'open' ? open.includes(i.status) : !open.includes(i.status)) }; }
    let mm = /^\/api\/items\/([\w-]+)(\/send)?$/.exec(path);
    if (mm) { const it = d.items.find(i => i.id === mm[1]); if (mm[2]) { if (!it.ref) return { ok: true, manual: true, openUrl: it.openUrl || '' }; it.status = 'sent'; it.draft = b.text || it.draft; return { ok: true, item: it }; } Object.assign(it, b); return { ok: true, item: it }; }
    if (path === '/api/refresh') return { ok: true, result: { added: 0, errors: [] } };
    if (path === '/api/accounts' && m === 'GET') return { ok: true, accounts: d.accounts };
    if (path === '/api/accounts') throw new Error('In the demo, accounts are made up. Connect real ones on your own desk.');
    if (path.startsWith('/api/accounts/')) return { ok: true };
    if (path === '/api/rules' && m === 'GET') return { ok: true, rules: d.rules };
    if (path === '/api/rules') { d.rules = b; return { ok: true, rules: b }; }
    if (path === '/api/rules/test') return { ok: true, result: { checked: 37, sent: 0, on: d.rules.on } };
    if (path === '/api/posts' && m === 'GET') return { ok: true, posts: d.posts };
    if (path === '/api/posts') { const p = Object.assign({ id: 'p' + Date.now(), status: 'queued', results: {} }, b); d.posts.push(p); d.posts.sort((x, y) => Date.parse(x.at) - Date.parse(y.at)); return { ok: true, post: p }; }
    if (path.startsWith('/api/posts/')) { d.posts = d.posts.filter(p => p.id !== path.split('/').pop()); return { ok: true }; }
    if (path === '/api/upload') throw new Error('Uploads are off in the demo. Paste a link instead.');
    if (path === '/api/log') return { ok: true, log: d.log };
    return { ok: true };
  }

  // demo times are moved so the newest card is from a few minutes ago, whatever today is
  async function loadDemo() {
    const d = await (await fetch('demo.json')).json();
    const shift = Date.now() - Date.parse('2026-12-17T02:00:00Z');
    const mv = v => new Date(Date.parse(v) + shift).toISOString();
    d.items.forEach(i => i.when = mv(i.when)); d.posts.forEach(p => p.at = mv(p.at)); d.log.forEach(l => l.t = mv(l.t));
    return d;
  }

  // ---------- start
  async function boot() {
    let me = { demo: true, settings: {} };
    const forceDemo = /[?&]demo\b/.test(location.search);
    try { if (!forceDemo) me = await (await fetch('/api/me', { credentials: 'same-origin' })).json(); } catch (e) { }
    state.settings = me.settings || {};
    state.uploads = !!me.uploads;
    if (forceDemo || me.demo || !me.settings) {
      state.demo = true;
      if (!demoData) demoData = await loadDemo();
      state.settings = Object.keys(state.settings || {}).length ? state.settings : demoData.settings;
    }
    applyBrand(state.settings);
    look.base = brandLook(state.settings);
    look.apply(look.cached() || look.base);
    if (!state.demo && !me.signedIn) return showLogin();
    if (state.demo) look.apply(look.cached() || look.base);
    else if (me.appearance) { look.apply(Object.assign({}, look.base, me.appearance)); look.cache(me.appearance); }
    showApp();
  }

  function applyBrand(s) {
    const b = (s && s.brand) || {}, o = (s && s.owner) || {};
    const r = document.documentElement.style;
    if (b.accent) r.setProperty('--accent', b.accent);
    if (b.ink) r.setProperty('--ink', b.ink);
    if (b.paper) r.setProperty('--paper', b.paper);
    if (b.background) { r.setProperty('--bg', b.background); document.querySelector('meta[name=theme-color]').content = b.background; }
    if (b.headingFont) r.setProperty('--head', `'${b.headingFont}',Georgia,serif`);
    if (b.bodyFont) r.setProperty('--body', `'${b.bodyFont}',system-ui,sans-serif`);
    const fams = [b.headingFont, b.bodyFont].filter(f => f && !/^(Fraunces|Inter)$/.test(f));
    if (fams.length) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + fams.map(f => 'family=' + encodeURIComponent(f) + ':wght@400;600;700;800').join('&') + '&display=swap'; document.head.appendChild(l); }
    const title = b.deskTitle || 'Reply Desk';
    const initials = (o.name || title).split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    $('#deskTitle').textContent = title; $('#loginTitle').textContent = title; document.title = title;
    $('#ownerName').textContent = o.name || '';
    $$('.badge').forEach(x => x.textContent = initials);
  }

  function showLogin() { $('#app').hidden = true; $('#login').hidden = false; $('#pw').focus(); }
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault(); $('#loginMsg').textContent = '';
    try { await api('/api/login', { method: 'POST', body: { password: $('#pw').value } }); location.reload(); }
    catch (err) { $('#loginMsg').textContent = err.message; }
  });

  function showApp() {
    $('#login').hidden = true; $('#app').hidden = false;
    $('#demoBar').hidden = !state.demo;
    go(location.hash.slice(1) || 'inbox');
    loadItems();
  }

  // ---------- navigation
  function go(view) {
    if (!document.getElementById('v-' + view)) view = 'inbox';
    state.view = view;
    $$('.view').forEach(v => v.hidden = v.id !== 'v-' + view);
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
    history.replaceState(null, '', '#' + view);
    if (view === 'keywords') loadRules();
    if (view === 'schedule') loadSchedule();
    if (view === 'accounts') loadAccounts();
    if (view === 'activity') loadLog();
    window.scrollTo(0, 0);
  }
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.view); });
  window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v && v !== state.view) go(v); });

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2600); }

  // ---------- inbox
  async function loadItems() {
    try {
      const j = await api('/api/items?view=' + state.status);
      state.items = j.items || [];
      if (state.status === 'open') $('#cInbox').textContent = state.items.length || '';
      renderInbox();
    } catch (e) { $('#cards').innerHTML = `<div class="empty"><b>Could not load the desk</b>${esc(e.message)}</div>`; }
  }
  function ago(when) {
    const t = Date.parse(when); if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
    const h = Math.round(m / 60); if (h < 24) return h + 'h ago';
    const d = Math.round(h / 24); return d < 8 ? d + 'd ago' : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }
  function renderInbox() {
    const enabled = state.settings.sources || {};
    const counts = {};
    state.items.forEach(i => counts[i.source] = (counts[i.source] || 0) + 1);
    const srcs = Object.keys(SOURCES).filter(k => counts[k] || enabled[k]);
    $('#sourceChips').innerHTML = [`<button class="chip ${state.source === 'all' ? 'on' : ''}" data-src="all">${icon('i-all')}All <i>${state.items.length}</i></button>`]
      .concat(srcs.map(k => `<button class="chip ${state.source === k ? 'on' : ''}" data-src="${k}">${icon(SOURCES[k].icon)}${SOURCES[k].label} <i>${counts[k] || 0}</i></button>`)).join('');
    const list = state.items.filter(i => state.source === 'all' || i.source === state.source);
    if (!list.length) {
      $('#cards').innerHTML = state.status === 'open'
        ? `<div class="empty"><b>All answered</b>Nothing waiting${state.source !== 'all' ? ' here' : ''}. New comments and messages show up after the next check.</div>`
        : `<div class="empty"><b>Nothing here yet</b>Cards you send or mark done land here.</div>`;
      return;
    }
    $('#cards').innerHTML = list.map(card).join('');
    $$('#cards textarea').forEach(grow);
  }
  function card(i) {
    const S = SOURCES[i.source] || SOURCES.other;
    const open = i.status === 'waiting' || i.status === 'approved';
    const canSend = !!(i.ref && i.ref.type);
    const who = i.whoUrl ? `<a href="${esc(i.whoUrl)}" target="_blank" rel="noopener">${esc(i.who)}</a>` : esc(i.who);
    const post = i.postTitle ? (i.postUrl ? `on <a href="${esc(i.postUrl)}" target="_blank" rel="noopener">${esc(i.postTitle)}</a>` : esc(i.postTitle)) : '';
    const sendBtn = canSend
      ? `<button class="btn" data-act="send">${icon('u-send')}Send</button>`
      : `<button class="btn" data-act="copy">${icon('u-copy')}Copy and open</button>`;
    const hint = canSend ? `Goes out from ${esc(i.account || 'your account')}` : (i.source === 'followers' ? 'Opens their profile, paste and send' : 'Opens the post, paste your reply there');
    return `<article class="card" data-id="${esc(i.id)}" data-source="${esc(i.source)}" style="--src:var(--c-${esc(i.source)})">
      <div class="c-head">${icon(S.icon, 'src')}<div><div class="who">${who}</div><div class="c-meta">${post ? `<span>${post}</span>` : ''}<span>${esc(ago(i.when))}</span>${i.account ? `<span>${esc(i.account)}</span>` : ''}</div></div>
      <span class="kind ${esc(i.kind)}">${esc(KINDS[i.kind] || i.kind)}</span></div>
      ${i.context && i.context !== 'Private message' ? `<div class="ctx">${esc(i.context)}</div>` : ''}
      ${i.text ? `<p class="said">${esc(i.text)}</p>` : ''}
      ${i.note ? `<div class="ctx">${esc(i.note)}</div>` : ''}
      ${open ? `<div class="reply"><label>Your reply <span>${i.draft ? 'drafted by Claude' : ''}</span></label><textarea rows="2" placeholder="Write a reply">${esc(i.draft)}</textarea></div>
      <div class="c-acts">${sendBtn}<button class="btn ghost" data-act="done">${icon('u-check')}Done</button><button class="btn ghost" data-act="skip" title="No reply needed">${icon('u-x')}Skip</button><span class="hint">${hint}</span></div>`
        : `<div class="c-acts"><span class="state ${i.status === 'skip' ? 'skip' : 'sent'}">${icon(i.status === 'skip' ? 'u-x' : 'u-check')}${i.status === 'sent' ? 'Sent' : i.status === 'skip' ? 'Skipped' : 'Done'}</span>${i.draft && i.status !== 'skip' ? `<span class="hint">${esc(i.draft.slice(0, 90))}</span>` : ''}<button class="btn ghost sm" data-act="reopen">Back to answer</button></div>`}
    </article>`;
  }
  function grow(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }
  $('#cards').addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') { grow(e.target); saveDraftSoon(e.target); } });
  const draftTimers = {};
  function saveDraftSoon(t) {
    const id = t.closest('.card').dataset.id;
    clearTimeout(draftTimers[id]);
    draftTimers[id] = setTimeout(() => api('/api/items/' + id, { method: 'PATCH', body: { draft: t.value } }).catch(() => { }), 900);
  }
  function leave(el) { el.classList.add('leaving'); setTimeout(() => { state.items = state.items.filter(i => i.id !== el.dataset.id); $('#cInbox').textContent = state.items.length || ''; renderInbox(); }, 300); }
  $('#cards').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const el = b.closest('.card'), id = el.dataset.id, ta = el.querySelector('textarea'), text = ta ? ta.value.trim() : '';
    const act = b.dataset.act;
    b.disabled = true;
    try {
      if (act === 'send') {
        if (!text) { toast('Write a reply first'); return; }
        const j = await api('/api/items/' + id + '/send', { method: 'POST', body: { text } });
        if (j.manual) { await copyOpen(text, j.openUrl); return; }
        toast('Sent'); leave(el);
      } else if (act === 'copy') {
        const it = state.items.find(i => i.id === id);
        await copyOpen(text, it.openUrl || it.postUrl || it.whoUrl);
        b.outerHTML = `<button class="btn" data-act="done">${icon('u-check')}I sent it</button>`;
        api('/api/items/' + id, { method: 'PATCH', body: { draft: text } }).catch(() => { });
      } else if (act === 'done' || act === 'skip') {
        await api('/api/items/' + id, { method: 'PATCH', body: { status: act === 'done' ? 'done' : 'skip', draft: text } });
        leave(el);
      } else if (act === 'reopen') {
        await api('/api/items/' + id, { method: 'PATCH', body: { status: 'waiting' } });
        leave(el);
      }
    } catch (err) { toast(err.message); }
    finally { if (b.isConnected) b.disabled = false; }
  });
  async function copyOpen(text, url) {
    try { await navigator.clipboard.writeText(text); toast('Reply copied. Paste it there and send.'); } catch (e) { toast('Copy your reply, then send it there'); }
    if (url) window.open(url, '_blank', 'noopener');
  }
  $('#sourceChips').addEventListener('click', e => { const b = e.target.closest('[data-src]'); if (!b) return; state.source = b.dataset.src; renderInbox(); });
  $('#statusSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state.status = b.dataset.s; $$('#statusSeg button').forEach(x => x.classList.toggle('on', x === b)); loadItems(); });
  $('#refresh').addEventListener('click', async () => {
    const b = $('#refresh'); b.classList.add('spin');
    try { const j = await api('/api/refresh', { method: 'POST' }); toast(j.result.added ? j.result.added + ' new' : (j.result.errors && j.result.errors.length ? j.result.errors[0] : 'Nothing new from Instagram and your Pages')); await loadItems(); }
    catch (e) { toast(e.message); } finally { b.classList.remove('spin'); }
  });

  // ---------- keywords
  async function loadRules() {
    try { state.rules = (await api('/api/rules')).rules; renderRules(); } catch (e) { toast(e.message); }
  }
  function renderRules() {
    const r = state.rules;
    $('#kwMaster').checked = !!r.on; $('#kwMasterLabel').textContent = r.on ? 'On, sending' : 'Off';
    $('#rules').innerHTML = (r.list || []).length ? r.list.map((x, n) => `
      <div class="rule" data-n="${n}">
        <div class="full"><label class="switch"><input type="checkbox" data-f="on" ${x.on !== false ? 'checked' : ''}><span></span></label>
          <div class="kwchips"><span class="kwlbl">Words</span><input type="text" class="kwinput" data-f="keywords" value="${esc((x.keywords || []).join(', '))}" placeholder="Words, separated by commas"></div>
          <button class="del" data-del="${n}" title="Remove">${icon('u-trash')}</button></div>
        <label><span>Link they get</span><input type="url" data-f="link" value="${esc(x.link)}" placeholder="https://"></label>
        <label><span>Public reply under the comment (one per line, picked at random)</span><textarea data-f="publicReply" rows="3">${esc((x.publicReply || []).join('\n'))}</textarea></label>
        <label class="full" style="display:block"><span>Private message (use {link} for the link and {name} for their username)</span><textarea data-f="message">${esc(x.message)}</textarea></label>
      </div>`).join('') : `<div class="empty"><b>No keywords yet</b>Add one, like GUIDE with the link to your free guide.</div>`;
  }
  function readRules() {
    const list = $$('#rules .rule').map(el => {
      const n = +el.dataset.n, old = state.rules.list[n] || {};
      const f = k => el.querySelector(`[data-f=${k}]`);
      return Object.assign({}, old, {
        on: f('on').checked,
        keywords: f('keywords').value.split(',').map(s => s.trim()).filter(Boolean),
        link: f('link').value.trim(), message: f('message').value,
        publicReply: f('publicReply').value.split('\n').map(s => s.trim()).filter(Boolean)
      });
    });
    return { on: $('#kwMaster').checked, list };
  }
  $('#rules').addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (!d) return; state.rules = readRules(); state.rules.list.splice(+d.dataset.del, 1); renderRules(); });
  $('#addRule').addEventListener('click', () => {
    state.rules = readRules();
    state.rules.list.push({ id: 'r' + Date.now().toString(36), on: true, keywords: ['GUIDE'], link: '', message: 'Hi {name}! Here is the link you asked for:\n{link}\n\nEnjoy, and tell me how it goes 🙏', publicReply: ['Sent you a DM 🙏', 'Just sent it to your DMs!', 'Check your messages, the link is there'] });
    renderRules();
  });
  $('#kwMaster').addEventListener('change', async e => {
    if (e.target.checked && !confirm('Turn comment-to-DM on? From the next check, matching comments get your message.')) { e.target.checked = false; return; }
    state.rules = readRules(); await saveRules();
  });
  async function saveRules() {
    try { state.rules = (await api('/api/rules', { method: 'PUT', body: readRules() })).rules; renderRules(); toast('Saved'); }
    catch (e) { toast(e.message); }
  }
  $('#saveRules').addEventListener('click', saveRules);
  $('#testRules').addEventListener('click', async () => {
    $('#rulesMsg').textContent = 'Checking your latest posts...';
    try { const j = await api('/api/rules/test', { method: 'POST' }); $('#rulesMsg').textContent = `Looked at ${j.result.checked} comments. Nothing was sent. Matches are listed on the Activity tab as "would send".`; }
    catch (e) { $('#rulesMsg').textContent = e.message; }
  });

  // ---------- schedule
  async function loadSchedule() {
    try {
      const [a, p] = await Promise.all([api('/api/accounts'), api('/api/posts')]);
      state.accounts = a.accounts; state.posts = p.posts;
      renderTargets(); renderQueue(); renderThumbs();
      if (!$('#when').value) { const d = new Date(Date.now() + 86400000); const [h, m] = ((state.settings.posting || {}).defaultTime || '09:00').split(':'); d.setHours(+h, +m, 0, 0); $('#when').value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
      $('#uploadLbl').hidden = !state.uploads && !state.demo;
    } catch (e) { toast(e.message); }
  }
  function acctLabel(a) { return (a.platform === 'instagram' ? '@' : '') + a.username; }
  function renderTargets() {
    $('#targets').innerHTML = state.accounts.length ? state.accounts.map(a => `<label class="target"><input type="checkbox" value="${esc(a.key)}">${icon(a.platform === 'instagram' ? 'i-instagram' : 'i-facebook')}${esc(acctLabel(a))}</label>`).join('')
      : `<span class="muted small">Connect an Instagram account or Facebook Page on the Accounts tab first.</span>`;
  }
  const isVid = u => /\.(mp4|mov|m4v)(\?|$)/i.test(u);
  function renderThumbs() {
    $('#thumbs').innerHTML = state.media.map((u, n) => `<div class="thumb">${isVid(u) ? `<video src="${esc(u)}" muted></video>` : `<img src="${esc(u)}" alt="">`}<span class="n">${n + 1}</span><button data-rm="${n}" title="Remove">${icon('u-x')}</button></div>`).join('');
  }
  $('#thumbs').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { state.media.splice(+b.dataset.rm, 1); renderThumbs(); } });
  $('#addMediaUrl').addEventListener('click', () => { const u = $('#mediaUrl').value.trim(); if (!/^https:\/\//.test(u)) return toast('Paste a link that starts with https://'); state.media.push(u); $('#mediaUrl').value = ''; renderThumbs(); });
  $('#upload').addEventListener('change', async e => {
    for (const f of e.target.files) {
      toast('Uploading ' + f.name + '...');
      try { const j = await api('/api/upload', { method: 'POST', raw: true, body: f, type: f.type }); state.media.push(j.url); renderThumbs(); }
      catch (err) { toast(err.message); }
    }
    e.target.value = '';
  });
  $('#caption').addEventListener('input', e => $('#capCount').textContent = e.target.value.length + ' / 2200');
  $('#queuePost').addEventListener('click', async () => {
    const targets = $$('#targets input:checked').map(i => i.value);
    const at = $('#when').value ? new Date($('#when').value).toISOString() : '';
    $('#postMsg').textContent = '';
    try {
      await api('/api/posts', { method: 'POST', body: { at, targets, caption: $('#caption').value, media: state.media } });
      state.media = []; $('#caption').value = ''; $('#capCount').textContent = '0 / 2200'; renderThumbs();
      toast('Scheduled'); state.posts = (await api('/api/posts')).posts; renderQueue();
    } catch (e) { $('#postMsg').textContent = e.message; }
  });
  function renderQueue() {
    const upcoming = state.posts.filter(p => p.status !== 'posted' || Date.parse(p.at) > Date.now() - 3 * 86400000).slice(-30);
    if (!upcoming.length) { $('#queue').innerHTML = `<div class="empty" style="padding:30px 10px"><b>Nothing scheduled</b>Your next posts show up here.</div>`; return; }
    let day = '';
    $('#queue').innerHTML = upcoming.map(p => {
      const d = new Date(p.at), dl = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
      const head = dl !== day ? `<div class="qday">${esc(day = dl)}</div>` : '';
      const th = (p.media || [])[0];
      const icons = (p.targets || []).map(k => icon(k.startsWith('instagram') ? 'i-instagram' : 'i-facebook')).join('');
      return head + `<div class="qitem"><div class="qt" style="${th && !isVid(th) ? `background-image:url('${esc(th)}')` : ''}">${th && isVid(th) ? icon('u-image') : ''}</div>
        <div class="qb"><b>${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</b> <span class="pill ${esc(p.status)}">${esc(p.status)}</span><p>${esc(p.caption || '(no caption)')}</p></div>
        <div class="qa">${icons}${p.status === 'queued' ? `<button class="icon-btn" style="width:30px;height:30px" data-delpost="${esc(p.id)}" title="Remove">${icon('u-trash')}</button>` : ''}</div></div>`;
    }).join('');
  }
  $('#queue').addEventListener('click', async e => { const b = e.target.closest('[data-delpost]'); if (!b) return; if (!confirm('Remove this scheduled post?')) return; await api('/api/posts/' + b.dataset.delpost, { method: 'DELETE' }); state.posts = (await api('/api/posts')).posts; renderQueue(); });

  // ---------- accounts
  async function loadAccounts() {
    try { state.accounts = (await api('/api/accounts')).accounts; } catch (e) { toast(e.message); }
    $('#accts').innerHTML = state.accounts.length ? state.accounts.map(a => `<div class="acct">${a.picture ? `<img src="${esc(a.picture)}" alt="">` : icon(a.platform === 'instagram' ? 'i-instagram' : 'i-facebook', 'src')}
      <div><b>${esc(acctLabel(a))}</b><small class="${a.lastError ? 'err' : ''}">${a.lastError ? esc(a.lastError) : (a.platform === 'instagram' ? 'Instagram · comments, DMs, keywords, posting' : 'Facebook Page · comments, posting')}</small></div>
      <button class="icon-btn" style="width:32px;height:32px" data-rmacct="${esc(a.key)}" title="Disconnect">${icon('u-trash')}</button></div>`).join('')
      : `<div class="empty" style="padding:24px"><b>No accounts yet</b>Paste a token below. Claude helps you make one.</div>`;
  }
  $('#accts').addEventListener('click', async e => { const b = e.target.closest('[data-rmacct]'); if (!b || !confirm('Disconnect this account from the desk?')) return; await api('/api/accounts/' + encodeURIComponent(b.dataset.rmacct), { method: 'DELETE' }); loadAccounts(); });
  $('#connect').addEventListener('click', async () => {
    $('#acctMsg').textContent = 'Checking with Meta...';
    try { const j = await api('/api/accounts', { method: 'POST', body: { token: $('#token').value } }); $('#token').value = ''; $('#acctMsg').textContent = 'Connected ' + acctLabel(j.account) + '.'; loadAccounts(); }
    catch (e) { $('#acctMsg').textContent = e.message; }
  });

  // ---------- activity
  async function loadLog() {
    try { state.log = (await api('/api/log')).log; } catch (e) { toast(e.message); }
    $('#log').innerHTML = state.log.length ? state.log.map(l => `<div class="logrow"><time>${esc(new Date(l.t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</time><span class="w">${esc(l.what)}</span>
      <span class="${/fail/.test(l.status) ? 'bad' : ''}">${esc(l.status)}${l.who ? ' · ' + esc(l.who) : ''}${l.acct ? ' · ' + esc(l.acct) : ''}${l.link ? ` · <a href="${esc(l.link)}" target="_blank" rel="noopener">open</a>` : ''}</span></div>`).join('')
      : `<div class="empty" style="padding:24px"><b>Quiet so far</b>Sent replies, keyword DMs and posts are listed here.</div>`;
  }

  // ---------- look and feel (the gear): background color or image, button color, desk name.
  // Saved on the desk for every device (/api/appearance). The demo keeps it in this browser.
  const BG_SWATCHES = ['#f3ead9', '#fbf8f2', '#e9eef5', '#e6efe6', '#f6e4e4', '#ece6f5', '#1f2328'];
  const ACC_SWATCHES = ['#f4ae22', '#e8836b', '#d62976', '#7c5cff', '#1877f2', '#2f9e8f', '#1d1d1b'];
  function brandLook(st) { const b = (st && st.brand) || {}; return { bg: b.background || '#f3ead9', accent: b.accent || '#f4ae22', image: '', dim: 50, title: b.deskTitle || 'Reply Desk' }; }
  function isDark(hex) { const h = String(hex || '').replace('#', ''); if (h.length !== 6) return false; const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return (r * 299 + g * 587 + b * 114) / 1000 < 110; }
  const look = {
    base: null, cur: null,
    cached() { try { return JSON.parse(localStorage.getItem('desk-look') || 'null'); } catch (e) { return null; } },
    cache(v) { try { localStorage.setItem('desk-look', JSON.stringify(v)); } catch (e) { /* storage full or off */ } },
    apply(v) {
      v = Object.assign({}, look.base || {}, v || {}); look.cur = v;
      const r = document.documentElement.style;
      r.setProperty('--bg', v.bg); r.setProperty('--accent', v.accent);
      document.querySelector('meta[name=theme-color]').content = v.bg;
      if (v.image) { r.setProperty('--bgimg', `url("${v.image}")`); r.setProperty('--dim', String((v.dim == null ? 50 : v.dim) / 100)); document.body.classList.add('has-img'); }
      else { r.removeProperty('--bgimg'); document.body.classList.remove('has-img'); }
      // a dark background gets light text around the cards
      document.body.classList.toggle('dark-bg', isDark(v.bg) && !v.image);
      if (v.title) { $('#deskTitle').textContent = v.title; $('#loginTitle').textContent = v.title; document.title = v.title; }
    }
  };
  function sw(list, cur, attr) { return list.map(c => `<button class="sw" style="background:${c}" data-${attr}="${c}" aria-label="${c}" aria-pressed="${String(c).toLowerCase() === String(cur).toLowerCase()}"></button>`).join(''); }
  function renderLook() {
    const v = look.cur;
    $('#bgSwatches').innerHTML = sw(BG_SWATCHES, v.bg, 'bg');
    $('#accSwatches').innerHTML = sw(ACC_SWATCHES, v.accent, 'acc');
    $('#bgColor').value = /^#[0-9a-f]{6}$/i.test(v.bg) ? v.bg : '#f3ead9';
    $('#accColor').value = /^#[0-9a-f]{6}$/i.test(v.accent) ? v.accent : '#f4ae22';
    $('#bgDim').value = v.dim == null ? 50 : v.dim;
    $('#lookTitle').value = v.title || '';
    const pv = $('#bgImgPrev'); pv.style.backgroundImage = v.image ? `url("${v.image}")` : ''; pv.classList.toggle('on', !!v.image);
  }
  function openLook(on) {
    $('#look').hidden = !on; $('#scrim').hidden = !on; $('#gear').setAttribute('aria-expanded', String(on));
    if (on) { look.before = Object.assign({}, look.cur); renderLook(); }
  }
  function change(patch) { look.apply(Object.assign({}, look.cur, patch)); renderLook(); }
  $('#gear').addEventListener('click', () => openLook($('#look').hidden));
  $('#lookClose').addEventListener('click', () => { look.apply(look.before); openLook(false); });
  $('#scrim').addEventListener('click', () => { look.apply(look.before); openLook(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#look').hidden) { look.apply(look.before); openLook(false); } });
  $('#bgSwatches').addEventListener('click', e => { const b = e.target.closest('[data-bg]'); if (b) change({ bg: b.dataset.bg }); });
  $('#accSwatches').addEventListener('click', e => { const b = e.target.closest('[data-acc]'); if (b) change({ accent: b.dataset.acc }); });
  $('#bgColor').addEventListener('input', e => change({ bg: e.target.value }));
  $('#accColor').addEventListener('input', e => change({ accent: e.target.value }));
  $('#bgDim').addEventListener('input', e => change({ dim: +e.target.value }));
  $('#lookTitle').addEventListener('input', e => change({ title: e.target.value || 'Reply Desk' }));
  $('#bgRemove').addEventListener('click', () => change({ image: '' }));
  $('#bgFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { change({ image: await shrink(f, 1920, 0.8) }); } catch (err) { toast('Could not read that image'); }
  });
  // make the image light enough to keep: longest side 1920px, JPEG
  function shrink(file, max, q) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q)); };
      img.onerror = rej; img.src = url;
    });
  }
  $('#lookReset').addEventListener('click', () => change(Object.assign({}, look.base)));
  $('#lookSave').addEventListener('click', async () => {
    const v = { bg: look.cur.bg, accent: look.cur.accent, image: look.cur.image || '', dim: look.cur.dim, title: look.cur.title };
    try {
      if (!state.demo) await api('/api/appearance', { method: 'PUT', body: v });
      look.cache(v); look.before = Object.assign({}, look.cur); toast(state.demo ? 'Saved in this browser' : 'Saved'); openLook(false);
    } catch (err) { $('#lookMsg').textContent = err.message; }
  });

  boot();
})();
