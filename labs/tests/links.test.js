import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LinkService, LIMITS, LIFETIME_DAYS, sha256 } from '../links.js';

const DAY = 86_400_000;
const setup = async () => {
  const clock = { t: 1_000_000 };
  let n = 0;
  const s = new LinkService({ now: () => clock.t, token: () => `token-${++n}` });
  const { token } = await s.share();
  const call = async (action, t = token) => (await s.request(action, t)).status;
  return { clock, s, token, call };
};

test('the token itself is never kept', async () => {
  const { s, token } = await setup();
  assert.equal(s.link.hash, await sha256(token));
  assert.ok(!JSON.stringify(s.link).includes(token));
});

test('unknown, malformed and replaced tokens get the same answer, and write nothing', async () => {
  const { s, token } = await setup();
  await s.share();
  for (const t of ['nope', undefined, token]) {
    assert.deepEqual(await s.request('comment', t), { status: 404, note: 'no such link' });
  }
  assert.equal(s.comments, 0);
});

test('a link expires on time, and a new one works', async () => {
  const { clock, s, call } = await setup();
  clock.t += LIFETIME_DAYS * DAY - 1;
  assert.equal(await call('open'), 200);
  clock.t += 1;
  assert.equal(await call('open'), 410);
  assert.equal(await call('comment'), 410);
  const { token } = await s.share();
  assert.equal(await call('open', token), 200);
  assert.equal(s.comments, 0);
});

test('each action has its own limit, and the window resets', async () => {
  const { clock, s, call } = await setup();
  for (let i = 0; i < LIMITS.comment; i++) assert.equal(await call('comment'), 201);
  assert.equal(await call('comment'), 429);
  assert.equal(await call('open'), 200);                // the other action is unaffected
  clock.t += 60_000;
  assert.equal(await call('comment'), 201);
  assert.equal(s.comments, LIMITS.comment + 1);
});

test('a burst is cut off at the limit', async () => {
  const { call } = await setup();
  const got = await Promise.all(Array.from({ length: 25 }, () => call('open')));
  assert.equal(got.filter(s => s === 200).length, LIMITS.open);
  assert.equal(got.filter(s => s === 429).length, 25 - LIMITS.open);
});
