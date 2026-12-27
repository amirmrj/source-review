import { reconcile } from '../server/evidence.mjs';
import { scenarios } from './scenarios.js';

export const STATUS = {
  supported: { label: 'Supported', line: 'A source states this.' },
  contradicted: { label: 'Contradicted', line: 'A source says otherwise.' },
  insufficient: { label: 'Not in sources', line: 'No source establishes this.' },
  conflicting: { label: 'Sources disagree', line: 'Your sources say different things.' },
  needs_review: { label: 'Needs your judgment', line: 'The evidence is ambiguous or unverified.' },
  stale: { label: 'Changed, re-check', line: 'Edited since it was checked.' },
};
export const ATTENTION = new Set(['contradicted', 'insufficient', 'conflicting', 'needs_review', 'stale']);

const listeners = new Set();
export const state = {
  view: 'start', // start | prepare | processing | workspace | final
  service: { checked: false, live: false, model: null },
  mode: null, // 'example' | 'live'
  scenario: null,
  variantApplied: false,
  docTitle: '',
  originalDraft: '',
  draft: '',
  sources: [],
  claims: [],
  activeId: null,
  history: [],
  run: null, // { stage, error, startedAt, checks, controller, kind }
  meta: null, // { injection, model, prepared }
  sourcesDirty: false,
  flash: null,
};

export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export function emit(change = {}) { for (const fn of listeners) fn(change); }
export function set(patch, change) { Object.assign(state, patch); emit(change); }

const clone = (x) => structuredClone(x);
function snapshot(label) {
  state.history.push({ label, draft: state.draft, claims: clone(state.claims), sources: clone(state.sources), sourcesDirty: state.sourcesDirty, variantApplied: state.variantApplied });
  if (state.history.length > 50) state.history.shift();
}

export function undo() {
  const last = state.history.pop();
  if (!last) return;
  Object.assign(state, { draft: last.draft, claims: last.claims, sources: last.sources, sourcesDirty: last.sourcesDirty, variantApplied: last.variantApplied, flash: { kind: 'undo', text: `Undid: ${last.label}` } });
  emit({ type: 'undo' });
}

export const claimById = (id) => state.claims.find((c) => c.id === id);
export const ordered = () => state.claims.filter((c) => c.span);
export const isOpen = (c) => ATTENTION.has(c.status) && !c.decision;

function toClaims(result, previous = []) {
  return result.claims.map((c, i) => {
    const before = previous.find((p) => p.span && c.span && p.span.text === c.span.text);
    const keep = before && before.decision === 'dismissed' && before.verdict === c.verdict;
    return {
      ...c,
      id: `c${Date.now().toString(36)}${i}`,
      status: c.verdict,
      decision: keep ? 'dismissed' : null,
      was: before && before.verdict !== c.verdict ? before.verdict : null,
      original: c.span ? c.span.text : null,
    };
  });
}

// ── Example mode ─────────────────────────────────────────────────────────
export function loadScenario(id) {
  const s = scenarios.find((x) => x.id === id);
  const sources = clone(s.sources);
  const result = reconcile(s.prepared.base, s.draft, sources);
  const claims = toClaims(result);
  set({
    view: 'workspace', mode: 'example', scenario: s, variantApplied: false,
    docTitle: s.docTitle, originalDraft: s.draft, draft: s.draft, sources, claims,
    activeId: (claims.find(isOpen) || claims[0]).id, history: [], sourcesDirty: false,
    meta: { prepared: true, checks: result.checks, injection: false }, run: null, flash: null,
  }, { type: 'load' });
}

export function applyVariant() {
  const v = state.scenario.variant;
  snapshot(v.label);
  if (v.add) state.sources = [...state.sources, clone(v.add)];
  else state.sources = state.sources.map((x) => (x.id === v.sourceId ? clone(v.source) : x));
  state.variantApplied = true;
  invalidateForSource(v.add ? null : v.sourceId, v.add ? 'A new source was added.' : 'This source was replaced.');
}

// ── Editing & decisions ──────────────────────────────────────────────────
function replaceRange(start, end, text) {
  const delta = text.length - (end - start);
  state.draft = state.draft.slice(0, start) + text + state.draft.slice(end);
  for (const c of state.claims) {
    if (!c.span) continue;
    if (c.span.start >= end) { c.span.start += delta; c.span.end += delta; }
    else if (c.span.end > start && c.span.start < end && !(c.span.start === start && c.span.end === end)) {
      c.span.end = Math.max(c.span.start, c.span.end + delta);
      markStale(c, 'The text around this statement changed.');
    }
  }
}

function markStale(c, reason) {
  if (c.status !== 'stale') c.prevStatus = c.status;
  c.status = 'stale';
  c.staleReason = reason;
  if (c.decision === 'accepted') c.decision = null;
}

/** Replace a claim's text with a correction the user accepted. */
export function accept(id, text) {
  const c = claimById(id);
  if (!c?.span) return;
  snapshot('accept correction');
  let start = c.span.start, end = c.span.end;
  let replacement = text;
  if (text === '') {
    // Removing a statement: take the sentence-joining space with it.
    if (state.draft[end] === ' ') end++;
    else if (state.draft[start - 1] === ' ') start--;
    replacement = '';
  }
  replaceRange(start, end, replacement);
  c.span = { start, end: start + replacement.length, text: replacement };
  c.decision = text === '' ? 'removed' : 'accepted';
  c.resolvedText = replacement;
  state.flash = { kind: 'accepted', id };
  emit({ type: 'decision', id });
}

/** The user rewrote the statement themselves: the old assessment no longer applies. */
export function editClaim(id, text) {
  const c = claimById(id);
  if (!c?.span || text === c.span.text) return;
  snapshot('edit statement');
  const { start, end } = c.span;
  replaceRange(start, end, text);
  c.span = { start, end: start + text.length, text };
  c.decision = null;
  markStale(c, 'You edited this statement.');
  state.flash = { kind: 'edited', id };
  emit({ type: 'decision', id });
}

export function dismiss(id) {
  const c = claimById(id);
  snapshot('keep as written');
  c.decision = 'dismissed';
  emit({ type: 'decision', id });
}

export function reopen(id) {
  const c = claimById(id);
  snapshot('reopen');
  c.decision = null;
  emit({ type: 'decision', id });
}

/** Whole-draft edit: find the changed region, shift or invalidate claims. */
export function editDraft(next) {
  const prev = state.draft;
  if (next === prev) return;
  snapshot('edit draft');
  let a = 0;
  while (a < prev.length && a < next.length && prev[a] === next[a]) a++;
  let b = 0;
  while (b < prev.length - a && b < next.length - a && prev[prev.length - 1 - b] === next[next.length - 1 - b]) b++;
  const oldEnd = prev.length - b, newEnd = next.length - b, delta = newEnd - oldEnd;
  for (const c of state.claims) {
    if (!c.span) continue;
    if (c.span.start >= oldEnd) { c.span.start += delta; c.span.end += delta; }
    else if (c.span.end > a) {
      c.span.end = Math.max(c.span.start, Math.min(c.span.end + delta, newEnd + (c.span.end > oldEnd ? c.span.end - oldEnd : 0)));
      c.span.text = next.slice(c.span.start, c.span.end);
      markStale(c, 'You edited this statement.');
    }
    c.span.text = next.slice(c.span.start, c.span.end);
  }
  state.draft = next;
  emit({ type: 'draft' });
}

// ── Sources ──────────────────────────────────────────────────────────────
function invalidateForSource(sourceId, reason) {
  let n = 0;
  for (const c of state.claims) {
    if (c.decision === 'accepted' || c.decision === 'removed') continue;
    const cites = c.evidence.some((e) => e.sourceId === sourceId);
    if (sourceId === null || cites || c.status === 'insufficient' || c.status === 'needs_review' || c.status === 'conflicting') {
      markStale(c, reason); n++;
    }
  }
  state.sourcesDirty = true;
  state.flash = { kind: 'sources', text: `${n} assessment${n === 1 ? '' : 's'} out of date` };
  emit({ type: 'sources' });
}

export function addSource(src) {
  snapshot('add source');
  state.sources = [...state.sources, src];
  if (state.view === 'workspace') invalidateForSource(null, 'A new source was added.'); else emit({ type: 'sources' });
}
export function replaceSource(id, src) {
  snapshot('replace source');
  state.sources = state.sources.map((s) => (s.id === id ? { ...src, id } : s));
  if (state.view === 'workspace') invalidateForSource(id, 'This source was replaced.'); else emit({ type: 'sources' });
}
export function removeSource(id) {
  snapshot('remove source');
  state.sources = state.sources.filter((s) => s.id !== id);
  if (state.view === 'workspace') invalidateForSource(id, 'A source was removed.'); else emit({ type: 'sources' });
}

// ── Live review ──────────────────────────────────────────────────────────
export async function checkService() {
  try {
    const r = await fetch('api/status', { headers: { accept: 'application/json' } });
    const j = await r.json();
    state.service = { checked: true, live: Boolean(j.live), model: j.model || null, limits: j.limits };
  } catch {
    state.service = { checked: true, live: false, model: null };
  }
  emit({ type: 'service' });
}

async function callApi(body, signal) {
  let r;
  try {
    r = await fetch('api/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (err) {
    if (err.name === 'AbortError') throw Object.assign(new Error('Review cancelled.'), { code: 'cancelled' });
    throw Object.assign(new Error('Could not reach Source Review. Check your connection and try again.'), { code: 'network' });
  }
  let j = {};
  try { j = await r.json(); } catch { /* non-JSON */ }
  if (!r.ok) throw Object.assign(new Error(j.error || `The review failed (${r.status}).`), { code: j.code || 'error', retryAfter: j.retryAfter });
  return j;
}

const payloadSources = () => state.sources.map(({ id, name, pages }) => ({ id, name, pages }));

/** Full review. Used for first runs (live) and re-runs (live or prepared). */
export async function startReview({ fromWorkspace = false } = {}) {
  const preparedRerun = state.mode === 'example' && !state.service.live;
  if (preparedRerun) {
    const s = state.scenario;
    snapshot('re-run review');
    const result = reconcile(state.variantApplied ? s.prepared.variant : s.prepared.base, state.draft, state.sources);
    const claims = toClaims(result, state.claims);
    set({ claims, sourcesDirty: false, meta: { prepared: true, checks: result.checks }, activeId: (claims.find((c) => c.was) || claims.find(isOpen) || claims[0])?.id, flash: { kind: 'rerun', text: `Re-checked against ${state.sources.length} source${state.sources.length > 1 ? 's' : ''}` } }, { type: 'rerun' });
    return;
  }
  const controller = new AbortController();
  const previous = state.claims;
  set({ view: 'processing', run: { stage: 'reading', startedAt: Date.now(), controller, error: null, fromWorkspace } });
  try {
    await new Promise((r) => requestAnimationFrame(r));
    state.run.stage = 'assessing'; emit({ type: 'run' });
    const result = await callApi({ draft: state.draft, sources: payloadSources() }, controller.signal);
    state.run.stage = 'verified';
    state.run.checks = result.checks;
    emit({ type: 'run' });
    const claims = toClaims(result, fromWorkspace ? previous : []);
    if (!fromWorkspace) { state.originalDraft = state.draft; state.history = []; }
    else snapshot('re-run review');
    set({
      view: 'workspace', mode: state.mode === 'example' ? 'example' : 'live', claims, sourcesDirty: false,
      meta: { prepared: false, checks: result.checks, injection: result.injection, model: result.model },
      activeId: (claims.find((c) => c.was) || claims.find(isOpen) || claims[0])?.id ?? null, run: null,
      flash: fromWorkspace ? { kind: 'rerun', text: 'Review updated' } : null,
    }, { type: 'load' });
  } catch (err) {
    if (err.code === 'cancelled') { set({ view: fromWorkspace ? 'workspace' : 'prepare', run: null }); return; }
    state.run.error = err; emit({ type: 'run' });
  }
}

export async function recheck(id) {
  const c = claimById(id);
  if (!c?.span || !c.span.text.trim()) return;
  c.checking = true; emit({ type: 'decision', id });
  try {
    const result = await callApi({ draft: state.draft, focus: c.span.text, sources: payloadSources() });
    const fresh = result.claims.find((x) => x.span) || result.claims[0];
    c.checking = false;
    if (!fresh) throw Object.assign(new Error('The model found nothing checkable in this statement.'), { code: 'empty' });
    snapshot('re-check statement');
    const base = c.span.start;
    Object.assign(c, {
      ...fresh, id: c.id, status: fresh.verdict, decision: null, was: c.prevStatus && c.prevStatus !== fresh.verdict ? c.prevStatus : null,
      span: { start: base, end: base + c.span.text.length, text: c.span.text }, staleReason: null, original: c.original,
    });
    state.flash = { kind: 'rechecked', id };
    emit({ type: 'decision', id });
  } catch (err) {
    c.checking = false;
    state.flash = { kind: 'error', text: err.message };
    emit({ type: 'decision', id });
  }
}
