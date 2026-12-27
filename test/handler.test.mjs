import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, validate, resetLimits } from '../server/handler.mjs';

const req = (body, headers = {}) => new Request('http://x.test/api/review', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const good = { draft: 'It works offline.', sources: [{ id: 's1', name: 'Plan', pages: ['Offline is not included.'] }] };

test('status reports live=false without a key and never leaks config', async () => {
  const r = await handle(new Request('http://x.test/api/status'), {});
  const j = await r.json();
  assert.equal(j.live, false); assert.equal(j.model, undefined);
});
test('review refuses without server credentials', async () => {
  const r = await handle(req(good), {});
  assert.equal(r.status, 503);
});
test('validation: limits and shapes', () => {
  assert.match(validate({ draft: '', sources: [] }), /draft/);
  assert.match(validate({ draft: 'x'.repeat(8001), sources: good.sources }), /longer/);
  assert.match(validate({ draft: 'x', sources: [] }), /source/);
  assert.match(validate({ draft: 'x', sources: Array.from({ length: 6 }, (_, i) => ({ id: 's' + i, name: 'n', pages: ['t'] })) }), /up to 5/);
  assert.match(validate({ draft: 'x', sources: [{ id: 's1', name: 'n', pages: ['x'.repeat(60001)] }] }), /longer/);
  assert.match(validate({ draft: 'x', sources: [{ id: 'bad id!', name: 'n', pages: ['t'] }] }), /id/);
  assert.equal(validate(good), null);
});
test('cross-site POST is rejected', async () => {
  const r = await handle(req(good, { origin: 'https://evil.example' }), { ANTHROPIC_API_KEY: 'k' });
  assert.equal(r.status, 403);
});
test('rate limit kicks in per visitor', async () => {
  resetLimits();
  const env = { ANTHROPIC_API_KEY: 'k', SOURCE_REVIEW_RATE_LIMIT: '0' };
  const r = await handle(req(good), env, '1.2.3.4');
  assert.equal(r.status, 429);
  assert.ok(r.headers.get('retry-after'));
});
test('daily cap protects spend', async () => {
  resetLimits();
  const r = await handle(req(good), { ANTHROPIC_API_KEY: 'k', SOURCE_REVIEW_DAILY_CAP: '0' }, '5.6.7.8');
  assert.equal(r.status, 429);
  assert.match((await r.json()).error, /today/);
});
test('upstream auth failure becomes a clear, non-leaky error', async () => {
  resetLimits();
  const r = await handle(req(good), { ANTHROPIC_API_KEY: 'invalid-key-for-test' }, '9.9.9.9');
  const j = await r.json();
  assert.ok([503, 502].includes(r.status), `status ${r.status}`);
  assert.ok(!/invalid-key/.test(JSON.stringify(j)));
});
