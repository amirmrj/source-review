// Runtime-agnostic HTTP handler: (Request, env, clientIp) -> Response.
// Used by the Node server, Cloudflare Pages Functions and tests alike.
import { LIMITS, ReviewError, configured, modelConfig, runReview } from './review.mjs';

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

// Best-effort, per-instance limits. For a public deployment also add a
// platform rate-limit rule (see README) because instances do not share memory.
const windows = new Map();
let day = { key: '', count: 0 };

function allow(ip, env, now = Date.now()) {
  const perWindow = Number(env.SOURCE_REVIEW_RATE_LIMIT || 6);
  const windowMs = 10 * 60 * 1000;
  const hits = (windows.get(ip) || []).filter((t) => now - t < windowMs);
  if (hits.length >= perWindow) {
    windows.set(ip, hits);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - hits[0])) / 1000), scope: 'visitor' };
  }
  const today = new Date(now).toISOString().slice(0, 10);
  if (day.key !== today) day = { key: today, count: 0 };
  const cap = Number(env.SOURCE_REVIEW_DAILY_CAP || 200);
  if (day.count >= cap) return { ok: false, retryAfter: 3600, scope: 'daily' };
  hits.push(now);
  windows.set(ip, hits);
  day.count++;
  if (windows.size > 5000) windows.clear();
  return { ok: true };
}

export function resetLimits() { windows.clear(); day = { key: '', count: 0 }; }

export function validate(body) {
  if (!body || typeof body !== 'object') return 'Request body must be JSON.';
  const { draft, sources, focus } = body;
  if (typeof draft !== 'string' || !draft.trim()) return 'Add the draft you want to review.';
  if (draft.length > LIMITS.draftChars) return `The draft is longer than ${LIMITS.draftChars.toLocaleString()} characters.`;
  if (focus != null && (typeof focus !== 'string' || focus.length > LIMITS.focusChars || !focus.trim())) return 'The statement to re-check is invalid.';
  if (!Array.isArray(sources) || sources.length === 0) return 'Add at least one source to check against.';
  if (sources.length > LIMITS.sources) return `Use up to ${LIMITS.sources} sources.`;
  let total = 0;
  for (const s of sources) {
    if (!s || typeof s.id !== 'string' || !/^[A-Za-z0-9_-]{1,24}$/.test(s.id)) return 'A source is missing its id.';
    if (typeof s.name !== 'string' || s.name.length > 120) return 'A source name is invalid.';
    if (!Array.isArray(s.pages) || s.pages.length === 0 || s.pages.length > 400 || s.pages.some((p) => typeof p !== 'string')) return `"${s.name}" has no readable text.`;
    total += s.pages.reduce((n, p) => n + p.length, 0);
  }
  if (total > LIMITS.sourceChars) return `Sources are longer than ${LIMITS.sourceChars.toLocaleString()} characters in total. Remove a source or trim it to the relevant sections.`;
  if (!sources.some((s) => s.pages.some((p) => p.trim()))) return 'Your sources contain no readable text.';
  return null;
}

export async function handle(request, env, ip = 'unknown') {
  const url = new URL(request.url);
  if (url.pathname === '/api/status' && request.method === 'GET') {
    const live = configured(env);
    return json({ live, ...(live ? { model: modelConfig(env).model } : {}), limits: { draftChars: 8000, sourceChars: 60000, sources: 5 } });
  }
  if (url.pathname !== '/api/review') return json({ error: 'Not found' }, 404);
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { allow: 'POST' });

  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== url.host && !(env.SOURCE_REVIEW_ALLOWED_ORIGINS || '').split(',').includes(origin)) {
    return json({ error: 'Cross-site requests are not allowed.' }, 403);
  }
  if (!configured(env)) {
    return json({ error: 'Live review is not switched on yet. Explore the examples instead.', code: 'not_configured' }, 503);
  }
  const len = Number(request.headers.get('content-length') || 0);
  if (len > 400_000) return json({ error: 'Request is too large.' }, 413);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Request body must be JSON.' }, 400); }
  const problem = validate(body);
  if (problem) return json({ error: problem, code: 'invalid' }, 400);

  const gate = allow(ip, env);
  if (!gate.ok) {
    const msg = gate.scope === 'daily'
      ? 'This public demo has reached its review limit for today. The examples still work.'
      : 'You have run several reviews in a short time. Please wait a few minutes.';
    return json({ error: msg, code: 'rate_limited', retryAfter: gate.retryAfter }, 429, { 'retry-after': String(gate.retryAfter) });
  }

  try {
    const result = await runReview(
      { draft: body.draft, sources: body.sources, focus: body.focus ?? null },
      env,
      request.signal,
    );
    return json(result);
  } catch (err) {
    const e = err instanceof ReviewError ? err : new ReviewError('Something went wrong while reviewing.');
    if (!(err instanceof ReviewError)) console.error(err);
    return json({ error: e.message, code: e.code }, e.status);
  }
}
