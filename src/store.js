// Everything lives in a few JSON documents in one KV namespace (binding DESK).
// One document per collection keeps the Cloudflare free plan happy: reads are cheap,
// and we only write when something actually changed.
//
//   items     the cards on the desk (comments, DMs, followers), newest first, capped
//   accounts  connected Instagram accounts and Facebook Pages, with their tokens
//   rules     comment-to-DM keyword rules, plus the master on/off switch
//   kwstate   which comments were already handled and who already got a DM
//   posts     scheduled posts
//   log       the last 300 things the desk did (sent, posted, failed)

const MAX_ITEMS = 1500;
const MAX_LOG = 300;

export async function getDoc(env, name, fallback) {
  const v = await env.DESK.get(name, 'json');
  return v == null ? structuredClone(fallback) : v;
}
export async function putDoc(env, name, value) {
  await env.DESK.put(name, JSON.stringify(value));
}

export const DEFAULTS = {
  items: [],
  accounts: [],
  rules: { on: false, list: [] },
  kwstate: { done: {}, sent: {} },
  posts: [],
  log: []
};

export async function load(env, name) { return getDoc(env, name, DEFAULTS[name]); }

export function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Add cards, skipping any whose `key` is already on the desk (so a sweep can run twice safely).
export async function addItems(env, incoming) {
  const items = await load(env, 'items');
  const seen = new Set(items.map(i => i.key).filter(Boolean));
  const added = [];
  for (const raw of incoming) {
    const it = cleanItem(raw);
    if (it.key && seen.has(it.key)) continue;
    if (it.key) seen.add(it.key);
    added.push(it);
  }
  if (!added.length) return [];
  const next = added.concat(items).slice(0, MAX_ITEMS);
  await putDoc(env, 'items', next);
  return added;
}

const SOURCES = ['instagram', 'facebook', 'fbgroup', 'youtube', 'followers', 'tiktok', 'community', 'email', 'other'];
const KINDS = ['comment', 'dm', 'follow', 'request', 'mention', 'post'];
const STATUSES = ['waiting', 'approved', 'sent', 'done', 'skip'];

function s(v, max) { return String(v == null ? '' : v).slice(0, max || 2000); }

export function cleanItem(raw) {
  raw = raw || {};
  const source = SOURCES.includes(raw.source) ? raw.source : 'other';
  return {
    id: raw.id || newId('i'),
    key: s(raw.key, 300),
    source,
    kind: KINDS.includes(raw.kind) ? raw.kind : 'comment',
    account: s(raw.account, 120),
    who: s(raw.who, 120),
    whoUrl: s(raw.whoUrl, 500),
    text: s(raw.text, 4000),
    context: s(raw.context, 600),
    postTitle: s(raw.postTitle, 300),
    postUrl: s(raw.postUrl, 500),
    openUrl: s(raw.openUrl, 500),
    when: s(raw.when || new Date().toISOString(), 40),
    draft: s(raw.draft, 4000),
    note: s(raw.note, 600),
    status: STATUSES.includes(raw.status) ? raw.status : 'waiting',
    // ref: what the desk needs to send the reply itself through Meta. Without it, the card is
    // answered by hand (or by Claude in Chrome): the desk copies the draft and opens openUrl.
    ref: raw.ref && typeof raw.ref === 'object' ? {
      type: s(raw.ref.type, 40),          // igcomment | igdm | fbcomment
      id: s(raw.ref.id, 200),             // comment id, or the person's Instagram-scoped id for a DM
      acct: s(raw.ref.acct, 120)          // which connected account answers
    } : null,
    added: raw.added || new Date().toISOString()
  };
}

export async function addLog(env, entry) {
  const log = await load(env, 'log');
  log.unshift(Object.assign({ t: new Date().toISOString() }, entry));
  await putDoc(env, 'log', log.slice(0, MAX_LOG));
}
