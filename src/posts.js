// Scheduled posting to Instagram accounts and Facebook Pages.
//
// A post: { id, at (ISO time), caption, media: [urls], type: 'image'|'carousel'|'reel'|'text',
//           targets: [account keys], status, results: { [acctKey]: { status, link, error, stage } } }
//
// Instagram publishes in two steps: make a container, wait until Meta has processed it,
// then publish. Videos can take minutes, so each cron run moves every target one step
// forward and saves where it got to. Nothing waits in a loop for long.
//
// Limits: Meta allows 100 API posts per Instagram account per 24 hours. The desk keeps you
// far below that (settings.posting.maxInstagramPostsPerDay, 20 by default).

import { ig, fb, explain } from './meta.js';
import { load, putDoc, addLog } from './store.js';

const isVideo = u => /\.(mp4|mov|m4v)(\?|$)/i.test(u);

export async function runPosts(env, settings) {
  const posts = await load(env, 'posts');
  const due = posts.filter(p => (p.status === 'queued' || p.status === 'posting') && Date.parse(p.at) <= Date.now());
  if (!due.length) return { moved: 0 };
  const accounts = await load(env, 'accounts');
  const max = (settings.posting && settings.posting.maxInstagramPostsPerDay) || 20;
  let moved = 0;
  for (const p of due) {
    p.status = 'posting'; p.results = p.results || {};
    for (const key of p.targets || []) {
      const r = p.results[key] = p.results[key] || { status: 'waiting' };
      if (r.status === 'posted' || r.status === 'failed') continue;
      const a = accounts.find(x => x.key === key);
      if (!a) { r.status = 'failed'; r.error = 'Account not connected anymore'; continue; }
      try {
        if (a.platform === 'instagram') {
          if (r.stage == null && postedToday(posts, key) >= max) { r.error = 'Daily limit reached, trying again later'; continue; }
          await stepInstagram(a, p, r);
        } else {
          await publishFacebook(a, p, r);
        }
        moved++;
      } catch (e) {
        r.tries = (r.tries || 0) + 1; r.error = explain(e);
        if (r.tries >= 2) r.status = 'failed';
      }
      if (r.status === 'posted' || r.status === 'failed') {
        await addLog(env, { what: 'post', status: r.status === 'posted' ? 'posted' : 'failed: ' + r.error, acct: a ? (a.platform === 'instagram' ? '@' : '') + a.username : key, link: r.link || '', caption: String(p.caption || '').slice(0, 60) });
      }
    }
    const all = (p.targets || []).map(k => p.results[k] && p.results[k].status);
    if (all.every(s => s === 'posted' || s === 'failed')) p.status = all.every(s => s === 'posted') ? 'posted' : (all.some(s => s === 'posted') ? 'partly' : 'failed');
  }
  await putDoc(env, 'posts', posts);
  return { moved };
}

function postedToday(posts, key) {
  const since = Date.now() - 86400000;
  return posts.filter(p => p.results && p.results[key] && p.results[key].status === 'posted' && Date.parse(p.results[key].at || 0) > since).length;
}

async function stepInstagram(a, p, r) {
  const media = p.media || [];
  if (r.stage == null) {
    // step 1: create the container (and the carousel children)
    if (!media.length) throw new Error('Instagram needs at least one image or video');
    if (media.length === 1) {
      const u = media[0];
      const body = isVideo(u) ? { media_type: 'REELS', video_url: u, caption: p.caption || '' } : { image_url: u, caption: p.caption || '' };
      r.container = (await ig('/' + a.id + '/media', a.token, { form: body })).id;
    } else {
      const kids = [];
      for (const u of media.slice(0, 10)) kids.push((await ig('/' + a.id + '/media', a.token, { form: isVideo(u) ? { media_type: 'VIDEO', video_url: u, is_carousel_item: 'true' } : { image_url: u, is_carousel_item: 'true' } })).id);
      r.children = kids;
      r.stage = 'children';
      return;
    }
    r.stage = 'container';
    return;
  }
  if (r.stage === 'children') {
    for (const k of r.children) {
      const st = await ig('/' + k + '?fields=status_code', a.token);
      if (st.status_code === 'ERROR') throw new Error('Meta could not process one of the carousel files');
      if (st.status_code !== 'FINISHED') return; // not ready, next run
    }
    r.container = (await ig('/' + a.id + '/media', a.token, { form: { media_type: 'CAROUSEL', children: r.children.join(','), caption: p.caption || '' } })).id;
    r.stage = 'container';
    return;
  }
  if (r.stage === 'container') {
    const st = await ig('/' + r.container + '?fields=status_code,status', a.token);
    if (st.status_code === 'ERROR') throw new Error('Meta could not process the file: ' + (st.status || ''));
    if (st.status_code !== 'FINISHED') return;
    const pub = await ig('/' + a.id + '/media_publish', a.token, { form: { creation_id: r.container } });
    let link = '';
    try { link = (await ig('/' + pub.id + '?fields=permalink', a.token)).permalink || ''; } catch (e) { }
    Object.assign(r, { status: 'posted', link, id: pub.id, at: new Date().toISOString(), error: '' });
  }
}

async function publishFacebook(a, p, r) {
  const media = p.media || [];
  let j;
  if (!media.length) j = await fb('/' + a.id + '/feed', a.token, { form: { message: p.caption || '' } });
  else if (isVideo(media[0])) j = await fb('/' + a.id + '/videos', a.token, { form: { file_url: media[0], description: p.caption || '' } });
  else if (media.length === 1) j = await fb('/' + a.id + '/photos', a.token, { form: { url: media[0], caption: p.caption || '' } });
  else {
    const ids = [];
    for (const u of media.slice(0, 10)) ids.push((await fb('/' + a.id + '/photos', a.token, { form: { url: u, published: 'false' } })).id);
    const form = { message: p.caption || '' };
    ids.forEach((id, i) => { form['attached_media[' + i + ']'] = JSON.stringify({ media_fbid: id }); });
    j = await fb('/' + a.id + '/feed', a.token, { form });
  }
  const id = j.post_id || j.id;
  Object.assign(r, { status: 'posted', id, link: id ? 'https://www.facebook.com/' + id : '', at: new Date().toISOString(), error: '' });
}
