// Reply Desk page. Talks to /api on your own Worker. In demo mode (no password set yet,
// or ?demo in the address) it uses made-up data from demo.json and sends nothing.
//
// One flow for every card: read it, change the draft if you like, press Approve.
//   Instagram and Facebook Page cards go out through Meta right away.
//   Cards that came in through Chrome (groups, YouTube, followers) are posted by Claude
//   at the next check, slowly, the way a person would.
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
  const OPEN = ['waiting', 'approved'];

  let state = { demo: false, settings: {}, items: [], counts: {}, view: 'inbox', source: 'all', status: 'open', accounts: [], rules: { on: false, list: [] }, posts: [], media: [], log: [], schedAcct: 'all', selPost: null, openRule: null };

  // ---------- API (or the demo stand-in)
  let demoData = null;
  async function loadDemo() {
    const d = await (await fetch('demo.json')).json();
    // move demo times so the newest card is from a few minutes ago, whatever today is
    const shift = Date.now() - Date.parse('2026-12-17T02:00:00Z');
    const mv = v => new Date(Date.parse(v) + shift).toISOString();
    d.items.forEach(i => i.when = mv(i.when)); d.posts.forEach(p => p.at = mv(p.at)); d.log.forEach(l => l.t = mv(l.t));
    return d;
  }
  async function api(path, opts) {
    opts = opts || {};
    if (state.demo) return demoApi(path, opts);
    const headers = opts.raw ? { 'Content-Type': opts.type || 'application/octet-stream' } : (opts.body ? { 'Content-Type': 'application/json' } : {});
    const r = await fetch(path, { method: opts.method || 'GET', headers, body: opts.raw ? opts.body : (opts.body ? JSON.stringify(opts.body) : undefined), credentials: 'same-origin' });
    const j = await r.json().catch(() => ({ ok: false, error: 'No answer from the desk' }));
    if (r.status === 401 && path !== '/api/login') { showLogin(); throw new Error('Please sign in'); }
    if (!j.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }
  function countsOf(items) { const c = { waiting: 0, approved: 0, sent: 0 }; items.forEach(i => { if (i.status === 'waiting') c.waiting++; else if (i.status === 'approved') c.approved++; else if (i.status === 'sent' || i.status === 'done') c.sent++; }); return c; }
  async function demoApi(path, opts) {
    if (!demoData) demoData = await loadDemo();
    const d = demoData, m = opts.method || 'GET', b = opts.body || {};
    await new Promise(r => setTimeout(r, 200));
    if (path.startsWith('/api/items?')) { const v = new URLSearchParams(path.split('?')[1]).get('view'); return { ok: true, items: d.items.filter(i => v === 'open' ? OPEN.includes(i.status) : !OPEN.includes(i.status)), counts: countsOf(d.items) }; }
    if (path === '/api/items/approve-all') { let n = 0; d.items.forEach(i => { if (i.status === 'waiting' && i.draft) { i.status = i.ref ? 'sent' : 'approved'; n++; } }); return { ok: true, approved: n }; }
    let mm = /^\/api\/items\/([\w-]+)(\/approve)?$/.exec(path);
    if (mm) { const it = d.items.find(i => i.id === mm[1]); if (mm[2]) { it.draft = b.text || it.draft; it.status = it.ref ? 'sent' : 'approved'; return { ok: true, item: it }; } Object.assign(it, b); return { ok: true, item: it }; }
    if (path === '/api/refresh') return { ok: true, result: { added: 0, errors: [] } };
    if (path === '/api/accounts' && m === 'GET') return { ok: true, accounts: d.accounts };
    if (path === '/api/accounts') throw new Error('In the demo the accounts are made up. Connect real ones on your own desk.');
    if (path.startsWith('/api/accounts/')) return { ok: true };
    if (path === '/api/rules' && m === 'GET') return { ok: true, rules: d.rules };
    if (path === '/api/rules') { d.rules = b; return { ok: true, rules: b }; }
    if (path === '/api/rules/test') return { ok: true, result: { checked: 37, sent: 0, on: d.rules.on } };
    if (path === '/api/posts' && m === 'GET') return { ok: true, posts: d.posts };
    if (path === '/api/posts') { const p = Object.assign({ id: 'p' + Date.now(), status: 'queued', results: {} }, b); d.posts.push(p); d.posts.sort((x, y) => Date.parse(x.at) - Date.parse(y.at)); return { ok: true, post: p }; }
    if (path.startsWith('/api/posts/')) { d.posts = d.posts.filter(p => p.id !== path.split('/').pop()); return { ok: true }; }
    if (path === '/api/upload') { return { ok: true, url: URL.createObjectURL(opts.body) }; }
    if (path === '/api/log') return { ok: true, log: d.log };
    return { ok: true };
  }

  // ---------- start
  async function boot() {
    let me = { demo: true, settings: {} };
    const forceDemo = /[?&]demo\b/.test(location.search);
    try { if (!forceDemo) me = await (await fetch('/api/me', { credentials: 'same-origin' })).json(); } catch (e) { me = { demo: true }; }
    state.settings = me.settings || {};
    if (forceDemo || me.demo || !me.settings) {
      state.demo = true;
      if (!demoData) demoData = await loadDemo();
      state.settings = Object.keys(state.settings || {}).length ? state.settings : demoData.settings;
    }
    applyBrand(state.settings);
    look.base = brandLook(state.settings);
    look.apply(look.cached() || look.base);
    if (!state.demo && !me.signedIn) return showLogin();
    if (!state.demo && me.appearance) { look.apply(Object.assign({}, look.base, me.appearance)); look.cache(me.appearance); }
    showApp();
  }

  function applyBrand(s) {
    const b = (s && s.brand) || {}, o = (s && s.owner) || {};
    const fams = [b.headingFont, b.bodyFont].filter(f => f && !/^(Fraunces|Inter|Cormorant Garamond)$/.test(f));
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
    try { history.replaceState(null, '', '#' + view); } catch (e) { /* sandboxed */ }
    if (view === 'keywords') loadRules();
    if (view === 'schedule') loadSchedule();
    if (view === 'accounts') loadAccounts();
    if (view === 'activity') loadLog();
    window.scrollTo(0, 0);
  }
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.view); });
  window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v && v !== state.view) go(v); });

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2800); }

  // ---------- inbox
  async function loadItems() {
    try {
      const j = await api('/api/items?view=' + state.status);
      state.items = j.items || []; state.counts = j.counts || countsOf(state.items);
      renderCounts(); renderInbox();
    } catch (e) { $('#cards').innerHTML = `<div class="empty"><b>Could not load the desk</b>${esc(e.message)}</div>`; }
  }
  function renderCounts() {
    const c = state.counts;
    $('#nWait').textContent = c.waiting || 0; $('#nAppr').textContent = c.approved || 0; $('#nSent').textContent = c.sent || 0;
    $('#cInbox').textContent = c.waiting || '';
    $('#approveAll').hidden = !(c.waiting > 1) || state.status !== 'open';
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
        : `<div class="empty"><b>Nothing here yet</b>Replies that went out and cards you skipped land here.</div>`;
      return;
    }
    $('#cards').innerHTML = list.map(card).join('');
    $$('#cards textarea').forEach(grow);
  }
  function card(i) {
    const S = SOURCES[i.source] || SOURCES.other;
    const viaMeta = !!(i.ref && i.ref.type);
    const who = i.whoUrl ? `<a href="${esc(i.whoUrl)}" target="_blank" rel="noopener">${esc(i.who)}</a>` : esc(i.who);
    const post = i.postTitle ? (i.postUrl ? `on <a href="${esc(i.postUrl)}" target="_blank" rel="noopener">${esc(i.postTitle)}</a>` : esc(i.postTitle)) : '';
    let foot;
    if (i.status === 'waiting') {
      foot = `<div class="c-acts"><button class="btn" data-act="approve">${icon('u-check')}Approve</button><button class="btn ghost" data-act="skip">Skip</button>
        <span class="hint">${viaMeta ? 'Goes out right away from ' + esc(i.account || 'your account') : (i.source === 'followers' ? 'Claude sends this message at the next check' : 'Claude posts it at the next check')}</span></div>`;
    } else if (i.status === 'approved') {
      foot = `<div class="c-acts"><span class="state approved">${icon('u-check')}Approved</span><span class="hint">Claude posts it at the next check</span><button class="linkbtn" data-act="undo">Undo</button></div>`;
    } else {
      const lab = i.status === 'skip' ? 'Skipped' : 'Sent';
      foot = `<div class="c-acts"><span class="state ${i.status === 'skip' ? 'skip' : 'sent'}">${icon(i.status === 'skip' ? 'u-x' : 'u-check')}${lab}</span><button class="linkbtn" data-act="undo">Back to answer</button></div>`;
    }
    const editable = i.status === 'waiting';
    return `<article class="card ${i.status === 'approved' ? 'approved' : ''}" data-id="${esc(i.id)}" data-source="${esc(i.source)}" style="--src:var(--c-${esc(i.source)})">
      <div class="c-head">${icon(S.icon, 'src')}<div><div class="who">${who}</div><div class="c-meta">${post ? `<span>${post}</span>` : ''}<span>${esc(ago(i.when))}</span>${i.account ? `<span>${esc(i.account)}</span>` : ''}</div></div>
      <span class="kind">${esc(KINDS[i.kind] || i.kind)}</span></div>
      ${i.context && i.context !== 'Private message' ? `<div class="ctx">${esc(i.context)}</div>` : ''}
      ${i.text ? `<p class="said">${esc(i.text)}</p>` : ''}
      ${i.note ? `<div class="ctx">${esc(i.note)}</div>` : ''}
      ${i.status !== 'skip' ? `<div class="reply"><label>Your reply <span>${editable && i.draft ? 'drafted by Claude, edit freely' : ''}</span></label><textarea rows="2" placeholder="Write a reply" ${editable ? '' : 'readonly'}>${esc(i.draft)}</textarea></div>` : ''}
      ${foot}
    </article>`;
  }
  function grow(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }
  $('#cards').addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') { grow(e.target); saveDraftSoon(e.target); } });
  const draftTimers = {};
  function saveDraftSoon(t) {
    const id = t.closest('.card').dataset.id;
    clearTimeout(draftTimers[id]);
    draftTimers[id] = setTimeout(() => api('/api/items/' + id, { method: 'PATCH', body: { draft: t.value } }).catch(() => { }), 800);
  }
  function setItem(it) {
    const n = state.items.findIndex(x => x.id === it.id);
    const stays = state.status === 'open' ? OPEN.includes(it.status) : !OPEN.includes(it.status);
    if (n >= 0) { if (stays) state.items[n] = Object.assign(state.items[n], it); else state.items.splice(n, 1); }
  }
  async function refreshCounts() { try { const j = await api('/api/items?view=' + state.status); state.counts = j.counts || state.counts; renderCounts(); } catch (e) { } }
  function leaveOrRerender(el, it) {
    const stays = state.status === 'open' ? OPEN.includes(it.status) : !OPEN.includes(it.status);
    if (!stays) { el.classList.add('leaving'); setTimeout(() => { setItem(it); renderInbox(); }, 280); }
    else { setItem(it); renderInbox(); }
    refreshCounts();
  }
  $('#cards').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const el = b.closest('.card'), id = el.dataset.id, ta = el.querySelector('textarea'), text = ta ? ta.value.trim() : '';
    const act = b.dataset.act;
    b.disabled = true;
    try {
      if (act === 'approve') {
        if (!text) { toast('Write a reply first'); return; }
        const j = await api('/api/items/' + id + '/approve', { method: 'POST', body: { text } });
        toast(j.item.status === 'sent' ? 'Sent' : 'Approved. Claude posts it at the next check.');
        leaveOrRerender(el, j.item);
      } else if (act === 'skip') {
        const j = await api('/api/items/' + id, { method: 'PATCH', body: { status: 'skip', draft: text } });
        leaveOrRerender(el, j.item);
      } else if (act === 'undo') {
        const j = await api('/api/items/' + id, { method: 'PATCH', body: { status: 'waiting' } });
        leaveOrRerender(el, j.item);
      }
    } catch (err) { toast(err.message); }
    finally { if (b.isConnected) b.disabled = false; }
  });
  $('#approveAll').addEventListener('click', async () => {
    const n = state.items.filter(i => i.status === 'waiting' && i.draft).length;
    if (!n) return toast('Nothing with a draft to approve');
    if (!confirm(`Approve all ${n} drafts as they are?`)) return;
    try { const j = await api('/api/items/approve-all', { method: 'POST', body: {} }); toast(j.approved + ' approved'); loadItems(); }
    catch (e) { toast(e.message); }
  });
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
    $('#kwMaster').checked = !!r.on; $('#kwMasterLabel').textContent = r.on ? 'On' : 'Off';
    $('#rules').innerHTML = (r.list || []).length ? r.list.map((x, n) => `
      <div class="kw" data-n="${n}">
        <div class="kw-row">
          <label class="tog" title="This word on or off"><input type="checkbox" data-f="on" ${x.on !== false ? 'checked' : ''}><span class="track"></span></label>
          <div class="kw-words">${(x.keywords || []).map(k => `<span class="kwchip">${esc(k)}</span>`).join('') || '<span class="muted">no word yet</span>'}</div>
          <span class="kw-arrow">→</span>
          <span class="kw-link">${x.link ? esc(x.link.replace(/^https?:\/\//, '')) : '<span class="muted">no link yet</span>'}</span>
          <button class="btn ghost sm" data-edit="${n}">${state.openRule === n ? 'Close' : 'Edit'}</button>
        </div>
        ${state.openRule === n ? `<div class="kw-edit">
          <div class="two"><label><em>Words (separate with commas)</em><input type="text" data-f="keywords" value="${esc((x.keywords || []).join(', '))}"></label>
          <label><em>Link they get</em><input type="url" data-f="link" value="${esc(x.link)}" placeholder="https://"></label></div>
          <label><em>Their message. {link} is the link, {name} their username</em><textarea data-f="message">${esc(x.message)}</textarea></label>
          <label><em>Reply under their comment, one per line (picked at random)</em><textarea data-f="publicReply" rows="3">${esc((x.publicReply || []).join('\n'))}</textarea></label>
          <div class="row-btns"><button class="btn" data-save="${n}">Save</button><button class="linkbtn" data-del="${n}">Remove this word</button></div>
        </div>` : ''}
      </div>`).join('') : `<div class="empty" style="padding:30px"><b>No words yet</b>Add one, like GUIDE with the link to your free guide.</div>`;
  }
  function readOpenRule() {
    const el = $('#rules .kw-edit'); if (!el) return;
    const n = +el.closest('.kw').dataset.n, x = state.rules.list[n];
    const f = k => el.querySelector(`[data-f=${k}]`);
    Object.assign(x, { keywords: f('keywords').value.split(',').map(s => s.trim()).filter(Boolean), link: f('link').value.trim(), message: f('message').value, publicReply: f('publicReply').value.split('\n').map(s => s.trim()).filter(Boolean) });
  }
  async function saveRules(msg) {
    try { state.rules = (await api('/api/rules', { method: 'PUT', body: state.rules })).rules; renderRules(); toast(msg || 'Saved'); }
    catch (e) { toast(e.message); }
  }
  $('#rules').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]'), sv = e.target.closest('[data-save]'), dl = e.target.closest('[data-del]');
    if (ed) { readOpenRule(); const n = +ed.dataset.edit; state.openRule = state.openRule === n ? null : n; renderRules(); }
    if (sv) { readOpenRule(); state.openRule = null; saveRules(); }
    if (dl && confirm('Remove this word?')) { state.rules.list.splice(+dl.dataset.del, 1); state.openRule = null; saveRules('Removed'); }
  });
  $('#rules').addEventListener('change', e => {
    if (e.target.dataset.f !== 'on' || e.target.closest('.kw-edit')) return;
    readOpenRule();
    state.rules.list[+e.target.closest('.kw').dataset.n].on = e.target.checked;
    saveRules(e.target.checked ? 'Word on' : 'Word off');
  });
  $('#addRule').addEventListener('click', () => {
    readOpenRule();
    state.rules.list.push({ id: 'r' + Date.now().toString(36), on: true, keywords: ['GUIDE'], link: '', message: 'Hi {name}! Here is the link you asked for:\n{link}\n\nEnjoy, and tell me how it goes 🙏', publicReply: ['Sent you a DM 🙏', 'Just sent it to your DMs!', 'Check your messages, the link is there'] });
    state.openRule = state.rules.list.length - 1; renderRules();
  });
  $('#kwMaster').addEventListener('change', async e => {
    if (e.target.checked && !confirm('Turn comment to DM on? From the next check, matching comments get your message.')) { e.target.checked = false; return; }
    readOpenRule(); state.rules.on = e.target.checked; $('#kwMasterLabel').textContent = e.target.checked ? 'On' : 'Off';
    saveRules(e.target.checked ? 'Comment to DM is on' : 'Comment to DM is off');
  });
  $('#testRules').addEventListener('click', async () => {
    $('#rulesMsg').textContent = 'Checking your latest posts...';
    try { const j = await api('/api/rules/test', { method: 'POST' }); $('#rulesMsg').textContent = `Looked at ${j.result.checked} comments. Nothing was sent. Matches show on the Activity tab as "would send".`; }
    catch (e) { $('#rulesMsg').textContent = e.message; }
  });

  // ---------- schedule: a grid of what's coming up, like your profile
  const isVid = u => /\.(mp4|mov|m4v)(\?|$)/i.test(u);
  function acctLabel(a) { return (a.platform === 'instagram' ? '@' : '') + a.username; }
  function acctIcon(key) { return icon(String(key).startsWith('instagram') ? 'i-instagram' : 'i-facebook'); }
  async function loadSchedule() {
    try {
      const [a, p] = await Promise.all([api('/api/accounts'), api('/api/posts')]);
      state.accounts = a.accounts; state.posts = p.posts; renderSchedule();
    } catch (e) { toast(e.message); }
  }
  function schedList() {
    const now = Date.now();
    const mine = state.posts.filter(p => state.schedAcct === 'all' || (p.targets || []).includes(state.schedAcct));
    const coming = mine.filter(p => p.status === 'queued' || p.status === 'posting').sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const past = mine.filter(p => !(p.status === 'queued' || p.status === 'posting') && Date.parse(p.at) > now - 14 * 86400000).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 9);
    return { coming, past };
  }
  function whenLabel(at) {
    const d = new Date(at), today = new Date(), tm = new Date(Date.now() + 86400000);
    const day = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === tm.toDateString() ? 'Tomorrow' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    return day + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  function tile(p, first) {
    const th = (p.media || [])[0];
    const pill = first ? '<span class="pill next">Next</span>' : (p.status === 'posted' ? '<span class="pill posted">Posted</span>' : (p.status === 'failed' || p.status === 'partly') ? '<span class="pill failed">' + (p.status === 'partly' ? 'Partly' : 'Failed') + '</span>' : '');
    const bg = th && !isVid(th) ? `style="background-image:url('${esc(th)}')"` : '';
    return `<button class="tile ${p.status === 'posted' ? 'posted' : ''} ${p.status === 'failed' ? 'failed' : ''} ${state.selPost === p.id ? 'sel' : ''}" data-post="${esc(p.id)}" ${bg}>
      ${!th || isVid(th) ? `<span class="cap">${esc((p.caption || '').slice(0, 90) || 'Text post')}</span>` : ''}
      ${(p.media || []).length > 1 ? `<span class="vid">${icon('u-copy')}</span>` : (th && isVid(th) ? `<span class="vid">${icon('u-image')}</span>` : '')}
      <span class="acc">${(p.targets || []).map(acctIcon).join('')}</span>
      <span class="ov"><b>${esc(whenLabel(p.at))}</b>${pill}</span></button>`;
  }
  function renderSchedule() {
    $('#schedChips').innerHTML = [`<button class="chip ${state.schedAcct === 'all' ? 'on' : ''}" data-acct="all">${icon('i-all')}All</button>`]
      .concat(state.accounts.map(a => `<button class="chip ${state.schedAcct === a.key ? 'on' : ''}" data-acct="${esc(a.key)}">${acctIcon(a.key)}${esc(acctLabel(a))}</button>`)).join('');
    const { coming, past } = schedList();
    if (!state.selPost && coming.length) state.selPost = coming[0].id;
    $('#pgrid').innerHTML = coming.length || past.length
      ? coming.map((p, n) => tile(p, n === 0)).join('') + past.map(p => tile(p, false)).join('')
      : `<div class="empty" style="grid-column:1/-1;padding:30px 10px"><b>Nothing coming up</b>Send Claude your next post and it shows up here.</div>`;
    renderDetail();
  }
  function renderDetail() {
    const p = state.posts.find(x => x.id === state.selPost);
    if (!p) { $('#pdetail').innerHTML = '<p class="muted">Tap a post to see it here.</p>'; return; }
    const th = (p.media || [])[0];
    const results = Object.entries(p.results || {}).map(([k, r]) => `<div class="small">${acctIcon(k)} ${esc(r.status || '')}${r.link ? ` · <a href="${esc(r.link)}" target="_blank" rel="noopener">open</a>` : ''}${r.error ? ' · ' + esc(r.error) : ''}</div>`).join('');
    $('#pdetail').innerHTML = `${th ? (isVid(th) ? `<video class="big" src="${esc(th)}" controls muted style="width:100%"></video>` : `<div class="big" style="background-image:url('${esc(th)}')"></div>`) : ''}
      <div class="when">${esc(whenLabel(p.at))}</div>
      <div class="chips" style="margin:8px 0">${(p.targets || []).map(k => { const a = state.accounts.find(x => x.key === k); return `<span class="chip">${acctIcon(k)}${esc(a ? acctLabel(a) : k)}</span>`; }).join('')}</div>
      <p>${esc(p.caption || '')}</p>${results}
      ${p.status === 'queued' ? `<div class="row-btns"><button class="linkbtn" data-delpost="${esc(p.id)}">Remove from the schedule</button></div>` : ''}`;
  }
  $('#schedChips').addEventListener('click', e => { const b = e.target.closest('[data-acct]'); if (!b) return; state.schedAcct = b.dataset.acct; state.selPost = null; renderSchedule(); });
  $('#pgrid').addEventListener('click', e => { const b = e.target.closest('[data-post]'); if (!b) return; state.selPost = b.dataset.post; renderSchedule(); if (innerWidth < 860) $('#pdetail').scrollIntoView({ behavior: 'smooth' }); });
  $('#pdetail').addEventListener('click', async e => { const b = e.target.closest('[data-delpost]'); if (!b || !confirm('Remove this post from the schedule?')) return; await api('/api/posts/' + b.dataset.delpost, { method: 'DELETE' }); state.selPost = null; loadSchedule(); });

  // add a post yourself (Claude uses this same box when you send it something to post)
  function openAdd(on) {
    $('#addDlg').hidden = !on;
    if (!on) return;
    $('#targets').innerHTML = state.accounts.length ? state.accounts.map(a => `<label class="target"><input type="checkbox" value="${esc(a.key)}">${acctIcon(a.key)}${esc(acctLabel(a))}</label>`).join('') : `<span class="muted small">Connect an account on the Accounts tab first.</span>`;
    if (!$('#when').value) { const d = new Date(Date.now() + 86400000); const [h, m] = ((state.settings.posting || {}).defaultTime || '09:00').split(':'); d.setHours(+h, +m, 0, 0); $('#when').value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
    renderThumbs();
  }
  $('#openAdd').addEventListener('click', () => openAdd(true));
  $('#addClose').addEventListener('click', () => openAdd(false));
  $('#addDlg').addEventListener('click', e => { if (e.target.id === 'addDlg') openAdd(false); });
  function renderThumbs() {
    $('#thumbs').innerHTML = state.media.map((u, n) => `<div class="thumb">${isVid(u) ? `<video src="${esc(u)}" muted></video>` : `<img src="${esc(u)}" alt="">`}<button data-rm="${n}" title="Remove">${icon('u-x')}</button></div>`).join('');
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
      const j = await api('/api/posts', { method: 'POST', body: { at, targets, caption: $('#caption').value, media: state.media } });
      state.media = []; $('#caption').value = ''; $('#capCount').textContent = '0 / 2200';
      openAdd(false); toast('Scheduled'); state.selPost = j.post.id; loadSchedule();
    } catch (e) { $('#postMsg').textContent = e.message; }
  });

  // ---------- accounts
  async function loadAccounts() {
    try { state.accounts = (await api('/api/accounts')).accounts; } catch (e) { toast(e.message); }
    $('#accts').innerHTML = state.accounts.length ? state.accounts.map(a => `<div class="acct">${a.picture ? `<img src="${esc(a.picture)}" alt="">` : icon(a.platform === 'instagram' ? 'i-instagram' : 'i-facebook', 'src')}
      <div><b>${esc(acctLabel(a))}</b><small class="${a.lastError ? 'err' : ''}">${a.lastError ? esc(a.lastError) : (a.platform === 'instagram' ? 'Instagram · comments, messages, keywords, posting' : 'Facebook Page · comments, posting')}</small></div>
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
      : `<div class="empty" style="padding:24px"><b>Quiet so far</b>Replies, keyword messages and posts are listed here.</div>`;
  }

  // ---------- look and feel (the gear): theme, background color or image, button color, desk name.
  // Saved on the desk for every device (/api/appearance). The demo keeps it in this browser.
  const THEMES = [['classic', 'Classic'], ['emerald', 'Emerald'], ['sapphire', 'Sapphire'], ['amethyst', 'Amethyst'], ['night', 'Night'], ['pearl', 'Pearl']];
  const BG_DOTS = ['', '#f3ead9', '#fbf8f2', '#e9eef5', '#e6efe6', '#f6e4e4', '#ece6f5', '#06181f', '#1f2328'];
  const ACC_DOTS = ['', '#f4ae22', '#e3b977', '#e8836b', '#d62976', '#7c5cff', '#1877f2', '#2f9e8f', '#1d1d1b'];
  function brandLook(st) { const b = (st && st.brand) || {}; return { theme: b.theme || 'classic', bg: '', accent: '', image: '', dim: 50, title: b.deskTitle || 'Reply Desk', brandBg: b.background || '', brandAccent: b.accent || '' }; }
  function onAccent(hex) { const h = String(hex || '').replace('#', ''); if (h.length !== 6) return null; const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return (r * 299 + g * 587 + b * 114) / 1000 < 140 ? '#ffffff' : '#1d1d1b'; }
  const look = {
    base: null, cur: null,
    cached() { try { return JSON.parse(localStorage.getItem('desk-look') || 'null'); } catch (e) { return null; } },
    cache(v) { try { localStorage.setItem('desk-look', JSON.stringify(v)); } catch (e) { /* storage full or off */ } },
    apply(v) {
      v = Object.assign({}, look.base || {}, v || {}); look.cur = v;
      const root = document.documentElement, r = root.style;
      root.dataset.theme = v.theme || 'classic';
      // brand colors from settings.json apply to the classic theme; picks from the gear apply to any theme
      const bg = v.bg || (v.theme === 'classic' ? v.brandBg : ''), acc = v.accent || (v.theme === 'classic' ? v.brandAccent : '');
      if (bg) { r.setProperty('--bg', bg); r.setProperty('--paint', 'none'); } else { r.removeProperty('--bg'); r.removeProperty('--paint'); }
      if (acc) { r.setProperty('--accent', acc); r.setProperty('--on-accent', onAccent(acc) || '#1d1d1b'); } else { r.removeProperty('--accent'); r.removeProperty('--on-accent'); }
      if (v.image) { r.setProperty('--bgimg', `url("${v.image}")`); r.setProperty('--dim', String((v.dim == null ? 50 : v.dim) / 100)); document.body.classList.add('has-img'); }
      else { r.removeProperty('--bgimg'); document.body.classList.remove('has-img'); }
      const tc = getComputedStyle(root).getPropertyValue('--bg').trim(); const m = document.querySelector('meta[name=theme-color]'); if (m && tc) m.content = tc;
      if (v.title) { $('#deskTitle').textContent = v.title; $('#loginTitle').textContent = v.title; document.title = v.title; }
    }
  };
  const dots = (list, cur, attr) => list.map(c => `<button class="dot ${c ? '' : 'none'}" ${c ? `style="background:${c}"` : ''} data-${attr}="${c}" title="${c || 'Theme default'}" aria-label="${c || 'Theme default'}" aria-pressed="${String(c).toLowerCase() === String(cur || '').toLowerCase()}"></button>`).join('');
  function renderLook() {
    const v = look.cur;
    $('#themes').innerHTML = THEMES.map(([k, n]) => `<button class="theme" data-theme-pick="${k}" aria-pressed="${v.theme === k}"><span class="sphere ${k}"></span>${n}</button>`).join('');
    $('#bgSwatches').innerHTML = dots(BG_DOTS, v.bg, 'bg');
    $('#accSwatches').innerHTML = dots(ACC_DOTS, v.accent, 'acc');
    const cs = getComputedStyle(document.documentElement);
    const hex = x => /^#[0-9a-f]{6}$/i.test(x) ? x : null;
    $('#bgColor').value = hex(v.bg) || hex(cs.getPropertyValue('--bg').trim()) || '#f3ead9';
    $('#accColor').value = hex(v.accent) || hex(cs.getPropertyValue('--accent').trim()) || '#f4ae22';
    $('#bgDim').value = v.dim == null ? 50 : v.dim;
    $('#lookTitle').value = v.title || '';
    const pv = $('#bgImgPrev'); pv.style.backgroundImage = v.image ? `url("${v.image}")` : ''; pv.classList.toggle('on', !!v.image);
  }
  function openLook(on) {
    $('#look').hidden = !on; $('#scrim').hidden = !on; $('#gear').setAttribute('aria-expanded', String(on));
    if (on) { look.before = Object.assign({}, look.cur); renderLook(); }
  }
  function change(patch) { look.apply(Object.assign({}, look.cur, patch)); renderLook(); }
  const cancelLook = () => { look.apply(look.before); openLook(false); };
  $('#gear').addEventListener('click', () => $('#look').hidden ? openLook(true) : cancelLook());
  $('#lookClose').addEventListener('click', cancelLook);
  $('#scrim').addEventListener('click', cancelLook);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#look').hidden) cancelLook(); if (!$('#addDlg').hidden) openAdd(false); } });
  $('#themes').addEventListener('click', e => { const b = e.target.closest('[data-theme-pick]'); if (b) change({ theme: b.dataset.themePick, bg: '', accent: '' }); });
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
    const v = { theme: look.cur.theme, bg: look.cur.bg || '', accent: look.cur.accent || '', image: look.cur.image || '', dim: look.cur.dim, title: look.cur.title };
    try {
      if (!state.demo) await api('/api/appearance', { method: 'PUT', body: v });
      look.cache(v); look.before = Object.assign({}, look.cur); toast(state.demo ? 'Saved in this browser' : 'Saved'); openLook(false);
    } catch (err) { $('#lookMsg').textContent = err.message; }
  });

  boot();
})();
