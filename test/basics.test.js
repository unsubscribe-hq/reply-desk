import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matches } from '../src/keywords.js';
import { cleanItem } from '../src/store.js';
import { explain } from '../src/meta.js';

test('keyword matches whole words, any case', () => {
  const r = { keywords: ['GUIDE'] };
  assert.ok(matches(r, 'guide please 🙏'));
  assert.ok(matches(r, 'Can I get the GUIDE?'));
  assert.ok(!matches(r, 'guidebook'));
  assert.ok(!matches(r, 'misguided'));
});

test('cards are cleaned and limited', () => {
  const c = cleanItem({ source: 'weird', kind: 'x', text: 'a'.repeat(9000), status: 'nope' });
  assert.equal(c.source, 'other');
  assert.equal(c.kind, 'comment');
  assert.equal(c.status, 'waiting');
  assert.equal(c.text.length, 4000);
});

test('Meta errors become plain words', () => {
  assert.match(explain(new Error('This message is sent outside of allowed window')), /24 hours/);
  assert.match(explain(new Error('Error validating access token: Session has expired')), /expired/);
});

import { readFileSync } from 'node:fs';
test('light/ matches public/ (run node scripts/build-light.mjs after changes)', () => {
  for (const f of ['desk.css', 'desk.js']) assert.equal(readFileSync('light/' + f, 'utf8'), readFileSync('public/' + f, 'utf8'), f);
  assert.match(readFileSync('light/index.html', 'utf8'), /DESK_MODE = 'light'/);
});
