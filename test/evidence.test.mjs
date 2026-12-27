import test from 'node:test';
import assert from 'node:assert/strict';
import { locate, reconcile } from '../server/evidence.mjs';
import { scenarios } from '../src/scenarios.js';

test('locate tolerates whitespace, case, curly quotes and dashes', () => {
  const h = 'It is   available only to “Early Access” workspaces — in the US.';
  assert.ok(locate(h, 'available only to "early access" workspaces - in the us'));
  assert.equal(locate(h, 'available to everyone'), null);
});

test('locate supports one ellipsis gap', () => {
  assert.ok(locate('Alpha beta gamma delta epsilon zeta.', 'alpha beta … epsilon zeta'));
});

test('fabricated quote downgrades a verdict to needs_review', () => {
  const sources = [{ id: 's1', name: 'a', pages: ['The beta is for US users only.'] }];
  const { claims, checks } = reconcile({ claims: [{ draft_span: 'available everywhere', claim: 'x', verdict: 'contradicted', evidence: [{ source_id: 's1', quote: 'The beta is for European users only.', stance: 'contradicts' }], explanation: 'e', suggestion: 'available in the US', resolutions: [], next_step: null }] }, 'It is available everywhere.', sources);
  assert.equal(claims[0].verdict, 'needs_review');
  assert.equal(checks.downgraded, 1);
});

test('conflicting needs two verified passages', () => {
  const sources = [{ id: 's1', name: 'a', pages: ['Capacity: 1.7 L'] }];
  const { claims } = reconcile({ claims: [{ draft_span: 'holds 1.7', claim: 'x', verdict: 'conflicting', evidence: [{ source_id: 's1', quote: 'Capacity: 1.7 L', stance: 'supports' }, { source_id: 's9', quote: 'Capacity: 1.5 L', stance: 'contradicts' }], explanation: '', suggestion: null, resolutions: [], next_step: null }] }, 'It holds 1.7 litres.', sources);
  assert.equal(claims[0].verdict, 'needs_review');
});

test('page numbers come from the search, not the model', () => {
  const sources = [{ id: 's1', name: 'a', pages: ['Page one text here.', 'Offline editing is not included.'] }];
  const { claims } = reconcile({ claims: [{ draft_span: 'works offline', claim: 'x', verdict: 'contradicted', evidence: [{ source_id: 's1', quote: 'Offline editing is not included.', stance: 'contradicts' }], explanation: '', suggestion: null, resolutions: [], next_step: null }] }, 'It works offline.', sources);
  assert.equal(claims[0].evidence[0].page, 2);
});

for (const s of scenarios) {
  for (const which of ['base', 'variant']) {
    test(`scenario ${s.id}/${which}: every span and quote verifies`, () => {
      let sources = s.sources.map((x) => ({ ...x }));
      if (which === 'variant') {
        if (s.variant.add) sources.push(s.variant.add);
        else sources = sources.map((x) => (x.id === s.variant.sourceId ? s.variant.source : x));
      }
      const { claims, checks } = reconcile(s.prepared[which], s.draft, sources);
      assert.equal(checks.spansLocated, checks.spans, 'all spans located');
      assert.equal(checks.quotesVerified, checks.quotes, 'all quotes verified');
      assert.equal(checks.downgraded, 0);
      assert.equal(claims.length, s.prepared[which].claims.length);
    });
  }
}
