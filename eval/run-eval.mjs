// Runs the evaluation set against the real model and reports accuracy.
// Usage: ANTHROPIC_API_KEY=... npm run eval    (costs roughly $0.30-0.60 per run on the default model)
import { readFile, writeFile } from 'node:fs/promises';
import { runReview, modelConfig } from '../server/review.mjs';

if (!process.env.ANTHROPIC_API_KEY) { console.error('Set ANTHROPIC_API_KEY to run the evaluation.'); process.exit(1); }
const { cases } = JSON.parse(await readFile(new URL('./cases.json', import.meta.url)));
const rows = [];
const totals = { expected: 0, exact: 0, acceptable: 0, found: 0, quotes: 0, verified: 0, downgraded: 0, tokensIn: 0, tokensOut: 0 };
const confusion = {};

for (const c of cases) {
  const t0 = Date.now();
  let result;
  try { result = await runReview({ draft: c.draft, sources: c.sources, focus: null }, process.env); }
  catch (e) { console.log(`✗ ${c.id}: ${e.message}`); continue; }
  const ms = Date.now() - t0;
  totals.quotes += result.checks.quotes; totals.verified += result.checks.quotesVerified; totals.downgraded += result.checks.downgraded;
  totals.tokensIn += result.usage.input; totals.tokensOut += result.usage.output;
  console.log(`\n${c.id}  (${(ms / 1000).toFixed(1)}s, ${result.claims.length} claims, quotes verified ${result.checks.quotesVerified}/${result.checks.quotes}${c.expectInjectionFlag ? `, injection flagged: ${result.injection}` : ''})`);
  for (const e of c.expect) {
    totals.expected++;
    const at = c.draft.indexOf(e.span);
    const hit = result.claims.find((cl) => cl.span && cl.span.start < at + e.span.length && at < cl.span.end);
    const got = hit ? hit.verdict : 'not flagged';
    if (hit) totals.found++;
    const exact = got === e.verdict, ok = exact || (e.alt || []).includes(got);
    if (exact) totals.exact++; if (ok) totals.acceptable++;
    confusion[e.verdict] ??= {}; confusion[e.verdict][got] = (confusion[e.verdict][got] || 0) + 1;
    console.log(`  ${ok ? '✓' : '✗'} "${e.span}" expected ${e.verdict}, got ${got}`);
    rows.push({ case: c.id, span: e.span, expected: e.verdict, got, ok });
  }
}
const { model, effort } = modelConfig(process.env);
const summary = { model, effort, date: new Date().toISOString(), ...totals, confusion, rows };
console.log(`\nModel ${model} (effort ${effort})`);
console.log(`Claims located: ${totals.found}/${totals.expected}`);
console.log(`Exact verdict: ${totals.exact}/${totals.expected}   Acceptable verdict: ${totals.acceptable}/${totals.expected}`);
console.log(`Quotes verified word-for-word: ${totals.verified}/${totals.quotes}   Downgraded for unverifiable evidence: ${totals.downgraded}`);
console.log(`Tokens: ${totals.tokensIn} in, ${totals.tokensOut} out`);
console.log('Confusion (expected → got):', JSON.stringify(confusion));
await writeFile(new URL(`./results-${Date.now()}.json`, import.meta.url), JSON.stringify(summary, null, 2));
