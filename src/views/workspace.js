import { state, emit, STATUS, ATTENTION, claimById, ordered, isOpen, accept, editClaim, dismiss, reopen, undo, editDraft, applyVariant, startReview, recheck, removeSource, addSource, replaceSource } from '../store.js';
import { scenarios } from '../scenarios.js';
import { esc, icon, glyph, mark, announce, plural, reduceMotion, celebrateMark } from '../ui.js';
import { ink, placeMarks, underlineVars, setInkSalt } from '../ink.js';
import { diffWords } from '../diff.js';
import { readFile, IngestError } from '../ingest.js';

// Precision Workspace: the draft on the left, one inspector on the right.
// Status marks are typeset into the text, so nothing is measured or drawn
// between the two columns. On narrow screens the inspector becomes a sheet.

let root, ui;
let timers = [];
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };

const DECISION = { accepted: 'Corrected', removed: 'Removed', dismissed: 'Kept as written' };
const STANCE = { supports: 'Supports', contradicts: 'Contradicts', context: 'Context' };
const VERDICT_LINE = {
  supported: 'Agrees with your source',
  contradicted: 'Contradicted by your source',
  insufficient: 'Not found in your sources',
  conflicting: 'Your sources disagree',
  needs_review: 'Needs your judgment',
  stale: 'Changed since it was checked',
};
const mobile = () => matchMedia('(max-width: 760px)').matches;
const st = (c) => (c.decision ? 'decided' : c.status);

// ── Skeleton ────────────────────────────────────────────────────────────
export function mountWorkspace(el, { onExample, onOwn, onFinish }) {
  root = el;
  const reopenClaim = state.openClaim || ordered().some((c) => c.was);
  state.openClaim = false;
  ui = {
    mode: reopenClaim && state.activeId ? 'claim' : 'queue', wide: false, filter: 'attention',
    editingDraft: false, editingClaim: null, drawer: null, sheetOpen: false, menu: false,
    evIndex: null, sheetSource: null, page: null, onExample, onOwn, onFinish,
  };
  root.innerHTML = `
  <div class="ws-shell">
    <header class="bar" id="ws-bar"></header>
    <div class="strip" id="strip" role="region" aria-label="Review summary"></div>
    <div class="work" id="work">
      <main class="doc-wrap" id="doc-wrap"><div class="notices" id="notices"></div><article class="doc" id="doc" aria-label="Draft"></article></main>
      <aside class="insp" id="insp" aria-label="Review"><div class="insp-scroll" id="insp-scroll"></div><div class="insp-actions" id="insp-actions"></div></aside>
    </div>
    <div class="m-bar" id="m-bar"></div>
    <div class="scrim" id="scrim" data-act="close-sheet"></div>
    <div class="menu-host" id="menu"></div>
    <div class="drawer-host" id="drawer"></div>
    <div class="toast-host" id="toast"></div>
  </div>`;
  root.addEventListener('click', onClick);
  // the empty margin beside the inspector on very wide screens still scrolls the draft
  const work = root.querySelector('#work');
  work.addEventListener('wheel', (e) => { if (e.target === work) root.querySelector('#doc-wrap').scrollBy({ top: e.deltaY, left: 0 }); }, { passive: true });
  root.addEventListener('keydown', onKeydownLocal);
  document.addEventListener('pointerdown', onOutside, true);
  updateWorkspace({ type: 'mount' });
}

export function stopWorkspace() {
  timers.forEach(clearTimeout); timers = [];
  document.removeEventListener('pointerdown', onOutside, true);
}

export function updateWorkspace(change = {}) {
  if (!root?.isConnected) return;
  if (change.type === 'load') { ui.mode = state.activeId && ordered().some((c) => c.was) ? 'claim' : 'queue'; ui.wide = false; ui.sheetOpen = false; ui.editingDraft = false; ui.editingClaim = null; }
  if (change.type === 'rerun') ui.mode = state.activeId ? 'claim' : 'queue';
  if (ui.mode === 'claim' && !claimById(state.activeId)) ui.mode = 'queue';
  const prevFocus = document.activeElement?.dataset?.claim;
  renderBar(); renderStrip(); renderNotices(); renderDoc(); renderInspector(change); renderMobileBar(); renderMenu(); renderDrawer(); renderToast();
  root.querySelector('.ws-shell').classList.toggle('is-wide', ui.wide && ui.mode === 'claim');
  root.querySelector('.ws-shell').classList.toggle('sheet-open', ui.sheetOpen);
  if (prevFocus) root.querySelector(`.doc [data-claim="${prevFocus}"]`)?.focus({ preventScroll: true });
}

// ── Bar ─────────────────────────────────────────────────────────────────
function renderBar() {
  const example = state.mode === 'example';
  const open = ordered().filter(isOpen).length;
  const last = state.history.at(-1);
  root.querySelector('#ws-bar').innerHTML = `
    <span class="brand">${mark}<span>Source Review</span></span>
    <span class="crumbs">
      <span class="sep" aria-hidden="true">/</span>
      ${example
        ? `<button class="crumb-btn" data-act="menu" aria-haspopup="true" aria-expanded="${ui.menu}">Examples ${icon('down', 12)}</button>`
        : '<span class="crumb-k">Your review</span>'}
      <span class="sep hide-sm" aria-hidden="true">/</span>
      <span class="crumb-title hide-sm" title="${esc(state.docTitle)}">${esc(state.docTitle)}</span>
    </span>
    <span class="spacer"></span>
    <button class="icon-btn" data-act="undo" ${last ? '' : 'disabled'} aria-label="Undo${last ? ': ' + esc(last.label) : ''}" title="Undo (Ctrl+Z)">${icon('undo')}</button>
    <button class="btn btn-quiet" data-act="sources" aria-haspopup="dialog">${icon('file')}<span class="vh-md">Sources </span><span class="num">${state.sources.length}</span></button>
    <button class="btn btn-quiet hide-xs" data-act="edit-draft" aria-pressed="${ui.editingDraft}">${icon('pen')}<span class="vh-md">Edit draft</span></button>
    <button class="btn ${example ? '' : 'btn-primary'}" data-act="finish"><span>Finish<span class="vh-md"> review</span>${open && !example ? ` <span class="open-n">(<span class="num">${open}</span> open)</span>` : ''}</span></button>
    ${example ? '<button class="btn btn-primary hide-xs" data-act="own">Review your own draft</button>' : ''}`;
}

// ── Strip: what the AI did, and what is left ────────────────────────────
function renderStrip() {
  const claims = ordered();
  const open = claims.filter(isOpen).length;
  const decided = claims.filter((c) => c.decision).length;
  const agreed = claims.filter((c) => !c.decision && c.status === 'supported').length;
  const n = state.sources.length;
  const srcName = n === 1 ? `<b>${esc(state.sources[0].name)}</b>` : `<b>${n} sources</b>`;
  const prepared = state.meta?.prepared;
  const what = prepared
    ? `<b>Prepared example</b><span class="long">. ${plural(claims.length, 'statement')} were assessed in advance; every quote is matched word for word in ${srcName}.</span>`
    : `<span class="long">Claude checked </span><b>${plural(claims.length, 'statement')}</b><span class="long"> against ${srcName}. Every quote is matched word for word.</span>`;
  root.querySelector('#strip').innerHTML = `
    <p class="strip-what">${icon(prepared ? 'file' : 'spark', 14)}<span>${what}</span></p>
    <span class="spacer"></span>
    <p class="tally">
      <span class="t-open">${glyph('contradicted')}${open} need${open === 1 ? 's' : ''} you</span>
      ${decided ? `<span>${glyph('decided')}${decided} decided</span>` : ''}
      <span class="hide-sm">${glyph('supported')}${agreed} agreed</span>
    </p>
    <span class="ledger" aria-hidden="true">${ledgerHTML(claims)}</span>
    <div class="seg hide-sm" role="group" aria-label="Marks shown in the draft">
      <button aria-pressed="${ui.filter === 'attention'}" data-filter="attention">Exceptions</button>
      <button aria-pressed="${ui.filter === 'all'}" data-filter="all">All</button>
    </div>`;
}

let lastLedger = null;
function ledgerHTML(claims) {
  const now = claims.map(st);
  const same = lastLedger && lastLedger.ids === claims.map((c) => c.id).join();
  const just = now.map((x, i) => same && x === 'decided' && lastLedger.st[i] !== 'decided');
  lastLedger = { ids: claims.map((c) => c.id).join(), st: now };
  return claims.map((c, i) => {
    const cls = [`s-${now[i]}`];
    if (c.id === state.activeId && ui.mode === 'claim') cls.push('on');
    if (just[i]) cls.push('just');
    // a decided segment joins the decided one before it, so finished work reads as one run
    if (now[i] === 'decided' && now[i - 1] === 'decided') cls.push('joined', just[i] || just[i - 1] ? 'joining' : '');
    return `<i class="${cls.join(' ').trim()}"></i>`;
  }).join('');
}

// ── Notices ─────────────────────────────────────────────────────────────
function renderNotices() {
  const n = [];
  const stale = state.claims.filter((c) => c.status === 'stale' && !c.decision).length;
  if (state.sourcesDirty) n.push(`<div class="notice is-strong">${glyph('stale')}<p><b>Sources changed.</b> ${plural(stale, 'assessment')} ${stale === 1 ? 'is' : 'are'} out of date until the review runs again.</p><button class="btn btn-primary btn-sm" data-act="rerun">${icon('refresh', 14)} Re-run review</button></div>`);
  if (state.meta?.injection) n.push(`<div class="notice">${glyph('needs_review')}<p>Your draft or sources contained instructions addressed to an AI. They were treated as text and ignored.</p></div>`);
  if (state.meta?.checks?.downgraded) n.push(`<div class="notice">${glyph('needs_review')}<p>${plural(state.meta.checks.downgraded, 'assessment')} quoted text that isn't in your sources, so ${state.meta.checks.downgraded === 1 ? 'it was' : 'they were'} moved to “Needs your judgment”.</p></div>`);
  root.querySelector('#notices').innerHTML = n.join('');
}

// ── Document ────────────────────────────────────────────────────────────
function renderDoc() {
  const doc = root.querySelector('#doc');
  doc.classList.toggle('focus', ui.mode === 'claim' && !ui.editingDraft);
  doc.classList.toggle('show-all', ui.filter === 'all');
  if (ui.editingDraft) {
    if (!doc.querySelector('textarea')) {
      doc.innerHTML = `<h1 class="doc-title">${esc(state.docTitle)}</h1>
        <label class="sr-only" for="doc-edit">Draft text</label>
        <textarea id="doc-edit" class="doc-edit">${esc(state.draft)}</textarea>
        <p class="doc-edit-note">Statements you change are marked “Changed since it was checked”. The others keep their assessment.</p>
        <div class="row-end"><button class="btn btn-quiet" data-act="cancel-draft">Cancel</button><button class="btn btn-primary" data-act="save-draft">Done editing</button></div>`;
      const ta = doc.querySelector('textarea');
      const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
      ta.addEventListener('input', fit); requestAnimationFrame(() => { fit(); ta.focus(); });
    }
    return;
  }
  setInkSalt(state.docTitle);
  const list = ordered();
  const claims = list.slice().sort((a, b) => a.span.start - b.span.start);
  const t = state.draft;
  let html = '', i = 0;
  const text = (s) => esc(s).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>');
  for (const c of claims) {
    if (c.span.start < i) continue;
    html += text(t.slice(i, c.span.start));
    const n = list.indexOf(c) + 1;
    const s = st(c);
    const label = c.decision ? DECISION[c.decision] : STATUS[c.status].label;
    const flash = state.flash?.id === c.id ? ` is-${state.flash.kind}` : '';
    const active = c.id === state.activeId && ui.mode === 'claim' ? ' is-active' : '';
    if (c.decision === 'removed') {
      html += `<span class="claim-removed${active}${flash}" data-claim="${c.id}" tabindex="0" role="button"><span class="sr-only">Statement ${n}, removed. Select to review.</span><span aria-hidden="true">${glyph('contradicted')}<sub>${n}</sub></span></span>`;
    } else {
      html += `<span class="claim s-${s}${active}${flash}" style="${underlineVars(s, n).replace(/"/g, '&quot;')}" data-claim="${c.id}" tabindex="0" role="button" aria-pressed="${Boolean(active)}"><span class="sr-only">Statement ${n}, ${esc(label.toLowerCase())}: </span><span class="tk" aria-hidden="true">${ink(s, n)}<sub>${n}</sub></span><span class="tx">${text(t.slice(c.span.start, c.span.end))}</span></span>`;
    }
    i = c.span.end;
  }
  html += text(t.slice(i));
  const words = t.trim().split(/\s+/).filter(Boolean).length;
  doc.innerHTML = `<h1 class="doc-title" tabindex="-1">${esc(state.docTitle)}</h1><div class="doc-body"><p>${html}</p></div>`;
  placeMarks(doc);
  if (!doc.dataset.marks) { doc.dataset.marks = '1'; new ResizeObserver(() => placeMarks(doc)).observe(doc); document.fonts?.ready.then(() => placeMarks(doc)); }
  if (state.flash && ['accepted', 'edited', 'rechecked'].includes(state.flash.kind)) setTimeout(() => { state.flash = null; }, 0);
}

/** Show the correction inside the draft while the reader considers it. */
function preview(c, on) {
  const el = root.querySelector(`.doc [data-claim="${c.id}"] .tx`);
  if (!el || c.decision) return;
  el.parentElement.classList.toggle('is-preview', on);
  el.innerHTML = on ? (c.suggestion === '' ? `<del>${esc(c.span.text)}</del>` : renderDiff(c.span.text, c.suggestion)) : esc(c.span.text);
}

function renderDiff(a, b) {
  return diffWords(a, b).map((p) => (p.type === 'same' ? esc(p.text) : p.type === 'del' ? `<del>${esc(p.text)}</del>` : `<ins>${esc(p.text)}</ins>`)).join('');
}

// ── Inspector ───────────────────────────────────────────────────────────
/** Statements the reader steps through: the exceptions, or everything. */
function visible() {
  const all = ordered();
  return ui.filter === 'all' ? all : all.filter((c) => ATTENTION.has(c.status) || c.decision);
}

function renderInspector(change) {
  const scroll = root.querySelector('#insp-scroll');
  const actions = root.querySelector('#insp-actions');
  const keep = !['select', 'load', 'mount', 'queue'].includes(change.type);
  const top = scroll.scrollTop;
  const enter = (change.type === 'select' || change.type === 'queue') && !reduceMotion();
  if (ui.mode === 'queue') { scroll.innerHTML = queueHTML(enter && !ui.cleared); ui.cleared = false; actions.innerHTML = ''; actions.hidden = true; }
  else {
    const c = claimById(state.activeId);
    if (['select', 'load', 'mount', 'rerun'].includes(change.type)) { ui.evIndex = null; ui.sheetSource = null; ui.page = null; }
    scroll.innerHTML = claimHTML(c, enter);
    const a = actionsHTML(c);
    actions.innerHTML = a; actions.hidden = !a;
    const acc = actions.querySelector('[data-preview]');
    if (acc && matchMedia('(hover: hover)').matches) {
      const on = () => preview(c, true), off = () => preview(c, false);
      acc.addEventListener('pointerenter', on); acc.addEventListener('focus', on);
      acc.addEventListener('pointerleave', off); acc.addEventListener('blur', off);
    }
    if (ui.editingClaim === c.id) requestAnimationFrame(() => { const ta = root.querySelector('#claim-edit'); ta?.focus(); ta?.setSelectionRange(ta.value.length, ta.value.length); });
  }
  scroll.scrollTop = keep ? top : 0;
  if (ui.wide) centerCurrent();
}

function centerCurrent() {
  const scroll = root.querySelector('#insp-scroll');
  const cur = scroll.querySelector('mark.q.is-current');
  if (!cur) return;
  const r = cur.getBoundingClientRect(), s = scroll.getBoundingClientRect();
  if (r.top < s.top + 80 || r.bottom > s.bottom - 40) scroll.scrollTop += r.top - s.top - s.height / 3;
}

function queueHTML(enter) {
  const all = ordered();
  const open = all.filter(isOpen);
  const decided = all.filter((c) => c.decision);
  const agreed = all.filter((c) => !c.decision && !ATTENTION.has(c.status));
  const v = state.mode === 'example' && state.scenario?.variant;
  const row = (c) => {
    const n = all.indexOf(c) + 1;
    const pg = c.evidence.find((e) => e.verified)?.page;
    const src = c.evidence.find((e) => e.verified)?.sourceName;
    return `<li><button class="q-row" data-select="${c.id}">
      <span class="q-mark s-${st(c)}">${ink(st(c), n)}</span>
      <span class="q-text">${esc(cap(c.decision === 'removed' ? c.original : c.span.text))}</span>
      <span class="q-meta"><span class="num q-n">${n}</span>${c.decision ? DECISION[c.decision] : STATUS[c.status].label}${src && state.sources.length > 1 ? ` in ${esc(src)}` : ''}${pg ? `${src && state.sources.length > 1 ? ',' : ''} on page ${pg}` : ''}${c.was ? `, was ${esc(STATUS[c.was].label.toLowerCase())}` : ''}</span>
      <span class="q-chev">${icon('chev', 14)}</span></button></li>`;
  };
  return `<div class="${enter ? 'enter' : ''}">
    <div class="ih"><h2>Needs your decision</h2><span class="ih-count num">${open.length}</span></div>
    ${open.length
      ? `<p class="ih-hint">Select a statement to see the passage behind it.</p><ol class="queue">${open.map(row).join('')}</ol>`
      : `<div class="q-empty${ui.cleared ? ' is-fresh' : ''}">${ui.cleared ? celebrateMark : glyph('decided')}<p>${all.length ? 'Nothing left to decide.' : 'No checkable statements were found in this draft.'}</p>${all.length ? '<button class="btn btn-primary btn-sm" data-act="finish">Finish review</button>' : ''}</div>`}
    ${decided.length ? `<details class="group" open><summary>${icon('chev', 12)} Decided <span class="num">${decided.length}</span></summary><ol class="queue">${decided.map(row).join('')}</ol></details>` : ''}
    ${agreed.length ? `<details class="group"${ui.filter === 'all' ? ' open' : ''}><summary>${icon('chev', 12)} Agrees with sources <span class="num">${agreed.length}</span></summary><ol class="queue">${agreed.map(row).join('')}</ol></details>` : ''}
    ${v ? `<section class="what-if"><h3>What if the evidence changes?</h3><p>${esc(v.description)}</p>${state.variantApplied
      ? `<p class="what-if-done">${glyph('decided')} Applied. ${state.sourcesDirty ? 'Re-run the review to see the new assessment.' : 'Undo to compare.'}</p>`
      : `<button class="btn btn-sm" data-act="variant">${esc(v.label)}</button>`}</section>` : ''}
    <p class="keys hide-touch"><kbd>J</kbd><kbd>K</kbd> move <kbd>A</kbd> accept <kbd>E</kbd> edit <kbd>D</kbd> keep <kbd>Esc</kbd> back</p>
  </div>`;
}
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function claimHTML(c, enter) {
  const list = visible();
  const all = ordered();
  const idx = list.indexOf(c);
  const s = st(c);
  const status = c.status;
  const live = state.service.live;
  const editing = ui.editingClaim === c.id;
  const showSuggestion = !c.decision && status !== 'stale' && c.suggestion != null && status !== 'supported';
  const unverified = c.evidence.filter((e) => !e.verified);
  const why = status === 'stale'
    ? `<div class="stale-box"><p>${esc(c.staleReason || 'This changed since it was checked.')} The earlier assessment${c.prevStatus ? ` (${esc(STATUS[c.prevStatus].label.toLowerCase())})` : ''} no longer applies.</p>
        ${live ? `<button class="btn btn-primary btn-sm" data-act="recheck" ${c.checking ? 'disabled aria-busy="true"' : ''}>${c.checking ? '<span class="pulse" aria-hidden="true"></span> Re-checking…' : `${icon('refresh', 14)} Re-check this statement`}</button>`
          : state.sourcesDirty ? `<button class="btn btn-primary btn-sm" data-act="rerun">${icon('refresh', 14)} Re-run review</button>`
          : '<p class="muted">Re-checking edited text needs live review, which isn\'t switched on yet. You can still keep it as written.</p>'}</div>`
    : `<div class="why"><span class="why-k" title="${state.meta?.prepared ? 'Prepared explanation' : 'Claude’s explanation'}">${icon('spark', 14)}</span><p><span class="sr-only">Explanation: </span>${esc(c.explanation)}</p></div>
       ${c.notes.map((n) => `<p class="note">${glyph('needs_review')}<span>${esc(n)}</span></p>`).join('')}`;
  return `<div class="${enter ? 'enter' : ''}" data-for="${c.id}">
    <div class="ih">
      <button class="icon-btn" data-act="queue" aria-label="Back to the list (Esc)">${icon('back', 14)}</button>
      <h2>Statement <span class="num">${all.indexOf(c) + 1}</span></h2>
      <span class="spacer"></span>
      ${idx >= 0 ? `<span class="ih-count num" aria-label="${idx + 1} of ${list.length}">${idx + 1} of ${list.length}</span>` : ''}
      <button class="icon-btn" data-act="prev" aria-label="Previous (K)" ${idx <= 0 ? 'disabled' : ''}>${icon('up', 14)}</button>
      <button class="icon-btn" data-act="next" aria-label="Next (J)" ${idx < 0 || idx >= list.length - 1 ? 'disabled' : ''}>${icon('down', 14)}</button>
      <button class="icon-btn show-sm" data-act="close-sheet" aria-label="Close">${icon('close', 14)}</button>
    </div>
    <p class="verdict s-${s}">${ink(s, all.indexOf(c) + 1)}<span>${c.decision ? DECISION[c.decision] : VERDICT_LINE[status]}</span></p>
    <blockquote class="draft-q">${c.decision === 'removed' ? `<s>${esc(c.original)}</s>` : esc(c.span.text)}</blockquote>
    ${c.was ? `<p class="was">Was <b>${esc(STATUS[c.was].label.toLowerCase())}</b> before the evidence changed.</p>` : ''}
    ${why}
    ${status !== 'stale' ? evidenceHTML(c) : ''}
    ${unverified.length ? `<section class="unverified"><h3 class="label">Quoted, but not found</h3>${unverified.map((e) => `<p>“${esc(e.quote)}” <span class="muted">Attributed to ${esc(e.sourceName)}. Not in the extracted text, so it isn't trusted.</span></p>`).join('')}</section>` : ''}
    ${status === 'insufficient' && !c.evidence.some((e) => e.verified) ? `<p class="searched">${icon('layers', 14)} Searched ${plural(state.sources.length, 'source')}. No passage mentions this.</p>` : ''}
    ${c.nextStep && !c.decision && status !== 'stale' ? `<section><h3 class="label">Next step</h3><p class="next">${esc(c.nextStep)}</p></section>` : ''}
    ${!c.decision && status === 'conflicting' && c.options.length ? `<section><h3 class="label">Choose what's right</h3>
        ${c.options.map((o, i) => `<button class="option" data-act="choose" data-opt="${i}"><span class="sug-text">${renderDiff(c.span.text, o)}</span><span class="option-cta">Use this wording</span></button>`).join('')}
        <p class="muted small">The sources disagree, so Source Review won't choose for you. Fix the source that's wrong too.</p></section>` : ''}
    ${showSuggestion && !editing ? `<section><h3 class="label">${c.suggestion === '' ? 'Suggested: remove it' : 'Suggested correction'}</h3>
        <p class="sug sug-text">${c.suggestion === '' ? `<del>${esc(c.span.text)}</del>` : renderDiff(c.span.text, c.suggestion)}</p>
        ${c.suggestion === '' ? '<p class="muted small">Nothing in your sources supports it.</p>' : ''}</section>` : ''}
    ${editing ? `<section><h3 class="label"><label for="claim-edit">Your wording</label></h3>
        <textarea id="claim-edit" class="claim-edit">${esc(c.suggestion || c.span.text)}</textarea>
        <p class="muted small">Saving your own wording marks the statement as changed. Re-check it to get a new assessment.</p></section>` : ''}
    ${c.decision ? `<div class="decided">${glyph('decided')}<p>${c.decision === 'dismissed' ? `You kept this as written${ATTENTION.has(status) ? `, overriding “${STATUS[status].label.toLowerCase()}”` : ''}.` : c.decision === 'removed' ? 'You removed this statement.' : 'You applied this correction.'}</p><button class="btn btn-quiet btn-sm" data-act="reopen">${c.decision === 'dismissed' ? 'Reconsider' : 'Undo'}</button></div>` : ''}
  </div>`;
}

function actionsHTML(c) {
  if (c.decision) return '';
  if (ui.editingClaim === c.id) return '<button class="btn btn-primary" data-act="save-edit">Save wording</button><button class="btn btn-quiet" data-act="cancel-edit">Cancel</button>';
  const showSuggestion = c.status !== 'stale' && c.suggestion != null && c.status !== 'supported';
  const b = [];
  if (showSuggestion) b.push(`<button class="btn btn-primary" data-act="accept" data-preview>${c.suggestion === '' ? 'Remove statement' : 'Accept'} <kbd>A</kbd></button>`);
  if (c.span.text) b.push('<button class="btn" data-act="edit">Edit <kbd>E</kbd></button>');
  if (c.status !== 'supported') b.push('<button class="btn btn-quiet" data-act="dismiss">Keep as written <kbd>D</kbd></button>');
  return b.join('');
}

/** The cited passages, in the source's own words, marked where they were found. */
function evidenceHTML(c) {
  const ev = c.evidence.map((e, i) => ({ ...e, i })).filter((e) => e.verified && e.range);
  if (!ev.length) return '';
  const ids = [...new Set(ev.map((e) => e.sourceId))];
  if (!ids.includes(ui.sheetSource)) ui.sheetSource = ev[0].sourceId;
  const src = state.sources.find((x) => x.id === ui.sheetSource);
  if (!src) return '';
  const mine = ev.filter((e) => e.sourceId === src.id);
  const current = mine.some((e) => e.i === ui.evIndex) ? ui.evIndex : mine[0].i;
  const pagesCited = [...new Set(mine.map((e) => e.range.page))];
  const multi = src.pages.length > 1;
  if (!ui.page || ui.page > src.pages.length) ui.page = mine.find((e) => e.i === current).range.page;

  const markup = (text, offset, marks) => {
    let h = '', at = 0;
    for (const m of marks) {
      const s0 = m.range.start - offset, e0 = m.range.end - offset;
      if (s0 < at) continue;
      h += esc(text.slice(at, s0)) + `<mark class="q st-${m.stance}${m.i === current ? ' is-current' : ''}" data-ev-mark="${m.i}"><sup>${m.i + 1}</sup>${esc(text.slice(s0, e0))}</mark>`;
      at = e0;
    }
    return h + esc(text.slice(at));
  };
  // A page as lines: short unpunctuated lines are headings; compact view keeps cited lines and their heading.
  const block = (pg, onlyCited) => {
    const text = src.pages[pg - 1];
    const marks = mine.filter((e) => e.range.page === pg).sort((a, b) => a.range.start - b.range.start);
    const lines = []; let at = 0;
    for (const raw of text.split('\n')) { lines.push({ start: at, text: raw }); at += raw.length + 1; }
    const hits = (l) => marks.filter((m) => m.range.start < l.start + l.text.length && m.range.end > l.start);
    const isHead = (l) => l.text.trim() && l.text.length < 70 && !/[.:;,!?)]$/.test(l.text.trim()) && !hits(l).length;
    let keep = lines.map(() => !onlyCited);
    if (onlyCited) lines.forEach((l, i) => {
      if (!hits(l).length) return;
      keep[i] = true;
      for (let j = i - 1; j >= 0; j--) if (isHead(lines[j])) { keep[j] = true; break; }
    });
    let html = '', gap = false;
    lines.forEach((l, i) => {
      if (!l.text.trim()) { gap = true; return; }
      if (!keep[i]) { gap = true; return; }
      const inside = marks.filter((m) => m.range.start >= l.start && m.range.end <= l.start + l.text.length);
      html += isHead(l) ? `<p class="src-h${gap ? ' gap' : ''}">${esc(l.text)}</p>` : `<p${gap ? ' class="gap"' : ''}>${markup(l.text, l.start, inside)}</p>`;
      gap = false;
    });
    return html;
  };

  const sheet = (pg, html) => `<div class="src-sheet">${multi ? `<span class="folio"><span class="sr-only">Page </span>${pg}</span>` : ''}${html}</div>`;
  const body = ui.wide
    ? sheet(ui.page, block(ui.page, false))
    : pagesCited.map((pg) => sheet(pg, block(pg, true))).join('');
  const where = ui.wide && multi ? `p. ${ui.page} of ${src.pages.length}` : '';   // cited passages carry their page as a folio
  const verifiedCount = ev.length;
  return `
    <section class="evidence" aria-labelledby="ev-h">
      <h3 class="label" id="ev-h">Evidence</h3>
      <div class="src-card">
        <div class="src-bar">
          ${ids.length > 1
            ? `<span class="tabs" role="group" aria-label="Sources cited">${ids.map((id) => `<button aria-pressed="${id === src.id}" data-act="sheet-src" data-src="${id}" title="${esc(state.sources.find((y) => y.id === id)?.name || '')}">${esc(state.sources.find((y) => y.id === id)?.name || 'Source')}</button>`).join('')}</span>`
            : `<span class="src-name">${esc(src.name)}</span>`}
          ${where ? `<span class="ref">${where}</span>` : ''}
          <span class="spacer"></span>
          ${ui.wide && multi ? `<span class="tabs" role="group" aria-label="Pages">${src.pages.map((_, i) => `<button aria-pressed="${ui.page === i + 1}" data-act="page" data-page="${i + 1}">${i + 1}</button>`).join('')}</span>` : ''}
          <button class="icon-btn" data-act="wide" aria-pressed="${ui.wide}" aria-label="${ui.wide ? 'Show only the cited passages' : 'Show the full page'}" title="${ui.wide ? 'Cited passages only' : 'Full page'}">${icon(ui.wide ? 'collapse' : 'expand', 14)}</button>
        </div>
        <div class="src-text${ui.wide ? ' is-page' : ''}" tabindex="0" aria-label="${esc(src.name)}${ui.wide ? `, page ${ui.page}` : ', cited passages'}">${body}</div>
        <div class="src-foot">
          <span class="match">${glyph('supported')}Matched word for word</span>
          <span class="spacer"></span>
          ${mine.map((m) => `<button class="pass${m.i === current ? ' is-current' : ''}" data-act="passage" data-ev="${m.i}" aria-pressed="${m.i === current}"><span class="sr-only">Passage </span><span class="num">${m.i + 1}</span> ${STANCE[m.stance] || 'Cited'}</button>`).join('')}
        </div>
      </div>
      <button class="link" data-act="view-source" data-src="${src.id}">${icon('open', 12)} Open ${esc(src.name)}</button>
    </section>`;
}

// ── Mobile bar (when the sheet is closed) ───────────────────────────────
function renderMobileBar() {
  const open = ordered().filter(isOpen).length;
  const c = claimById(state.activeId);
  const host = root.querySelector('#m-bar');
  if (ui.sheetOpen || ui.editingDraft) { host.innerHTML = ''; return; }
  host.innerHTML = ui.mode === 'claim' && c
    ? `<button class="m-btn" data-act="open-sheet">${glyph(st(c))}<span class="m-text">${esc(c.decision === 'removed' ? c.original : c.span.text)}</span><span class="m-cta">Evidence</span></button>`
    : `<button class="m-btn" data-act="open-queue">${glyph(open ? 'contradicted' : 'decided')}<span class="m-text">${open ? `${open} statement${open === 1 ? '' : 's'} need${open === 1 ? 's' : ''} you` : 'Nothing left to decide'}</span><span class="m-cta">${open ? 'Review' : 'Finish'}</span></button>`;
}

// ── Examples menu ───────────────────────────────────────────────────────
function renderMenu() {
  const host = root.querySelector('#menu');
  if (!ui.menu) { host.innerHTML = ''; return; }
  host.innerHTML = `<div class="menu" role="menu" aria-label="Examples">
    ${scenarios.map((s) => `<button role="menuitemradio" aria-checked="${state.scenario?.id === s.id}" class="menu-item" data-act="example" data-id="${s.id}">
      <span class="mi-title">${esc(s.title)}${state.scenario?.id === s.id ? ` ${icon('check', 12)}` : ''}</span><span class="mi-blurb">${esc(s.blurb)}</span></button>`).join('')}
    <div class="menu-sep"></div>
    <button role="menuitem" class="menu-item" data-act="own"><span class="mi-title">${icon('plus', 12)} Review your own draft</span><span class="mi-blurb">Paste a draft and upload the documents it should agree with.</span></button>
  </div>`;
  const btn = root.querySelector('[data-act="menu"]');
  if (btn && !mobile()) { const r = btn.getBoundingClientRect(); host.style.left = `${Math.max(8, r.left - 6)}px`; host.style.top = `${r.bottom + 6}px`; }
  else { host.style.left = ''; host.style.top = ''; }
  requestAnimationFrame(() => host.querySelector('[aria-checked="true"]')?.focus());
}
function onOutside(e) {
  if (!ui?.menu) return;
  if (e.target.closest('#menu, [data-act="menu"]')) return;
  ui.menu = false; renderMenu(); renderBar();
}

// ── Sources drawer ──────────────────────────────────────────────────────
function renderDrawer() {
  const host = root.querySelector('#drawer');
  if (!ui.drawer) { host.innerHTML = ''; host.classList.remove('is-open'); return; }
  const { sourceId } = ui.drawer;
  const src = state.sources.find((s) => s.id === sourceId);
  const marks = (s) => {
    const out = s.pages.map(() => []);
    for (const c of state.claims) for (const e of c.evidence) if (e.sourceId === s.id && e.verified && e.range) out[e.range.page - 1].push({ ...e.range, claim: c, focus: c.id === state.activeId && ui.mode === 'claim' });
    return out;
  };
  const pageHtml = (text, ranges) => {
    ranges.sort((a, b) => a.start - b.start);
    let h = '', i = 0;
    for (const r of ranges) { if (r.start < i) continue; h += esc(text.slice(i, r.start)) + `<mark class="src-mark s-${st(r.claim)}${r.focus ? ' is-focus' : ''}">${esc(text.slice(r.start, r.end))}</mark>`; i = r.end; }
    return h + esc(text.slice(i));
  };
  host.classList.add('is-open');
  host.innerHTML = `
    <div class="drawer-scrim" data-act="close-drawer"></div>
    <section class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-h">
      <div class="drawer-head">
        ${src ? `<button class="icon-btn" data-act="drawer-list" aria-label="All sources">${icon('back', 14)}</button>` : ''}
        <h2 id="drawer-h">${src ? esc(src.name) : 'Sources'}</h2>
        <span class="spacer"></span>
        <button class="icon-btn" data-act="close-drawer" aria-label="Close">${icon('close', 14)}</button>
      </div>
      ${src ? `<div class="drawer-body source-text">${marks(src).map((r, i) => `<div class="page src-sheet">${src.pages.length > 1 ? `<span class="folio"><span class="sr-only">Page </span>${i + 1}</span>` : ''}${pageHtml(src.pages[i], r)}</div>`).join('')}</div>`
      : `<div class="drawer-body">
          <p class="muted">The draft is checked only against these documents. Changing them marks the affected assessments as out of date.</p>
          <ul class="source-list">${state.sources.map((s) => `<li class="source-item">
            <span class="src-icon">${icon('file')}</span><button class="src-name link" data-act="view-source" data-src="${s.id}">${esc(s.name)}</button>
            <span class="src-meta">${s.pages.length > 1 ? plural(s.pages.length, 'page') : s.kind.toUpperCase()}</span>
            <span class="src-actions">
              <label class="btn btn-quiet btn-sm">Replace<input type="file" class="sr-only" data-replace="${s.id}" accept=".pdf,.txt,.md"></label>
              ${state.sources.length > 1 ? `<button class="btn btn-quiet btn-sm" data-act="remove-source" data-src="${s.id}">Remove</button>` : ''}
            </span></li>`).join('')}</ul>
          ${state.sources.length < 5 ? `<label class="btn btn-sm">${icon('plus', 14)} Add a source<input type="file" class="sr-only" data-add accept=".pdf,.txt,.md"></label>` : ''}
          ${state.mode === 'example' && state.scenario?.variant && !state.variantApplied ? `<section class="what-if"><h3>What if the evidence changes?</h3><p>${esc(state.scenario.variant.description)}</p><button class="btn btn-sm" data-act="variant">${esc(state.scenario.variant.label)}</button></section>` : ''}
          ${state.mode === 'example' && !state.service.live ? '<p class="muted small">Examples re-run with prepared results, which only cover the suggested source change.</p>' : ''}
          <p class="inline-error" id="drawer-error" hidden></p>
        </div>`}
    </section>`;
  host.querySelectorAll('[data-replace],[data-add]').forEach((input) => input.addEventListener('change', async () => {
    const f = input.files[0]; if (!f) return;
    try {
      const doc = await readFile(f);
      if (input.dataset.replace) replaceSource(input.dataset.replace, { ...doc, id: input.dataset.replace });
      else addSource({ ...doc, id: `s${Math.random().toString(36).slice(2, 8)}` });
      ui.drawer = { sourceId: null }; updateWorkspace();
    } catch (err) {
      const e = host.querySelector('#drawer-error'); e.hidden = false; e.textContent = err instanceof IngestError ? err.message : `${f.name} couldn't be read.`;
    }
  }));
  requestAnimationFrame(() => {
    host.querySelector('.src-mark.is-focus')?.scrollIntoView({ block: 'center', behavior: 'auto' });
    if (!host.contains(document.activeElement)) host.querySelector('.drawer-head .icon-btn:last-child')?.focus();
  });
}

// ── Toast ───────────────────────────────────────────────────────────────
let toastTimer;
function toast(text, { undoable = false, error = false } = {}) {
  const host = root.querySelector('#toast');
  clearTimeout(toastTimer);
  host.innerHTML = `<div class="toast${error ? ' is-error' : ''}" role="status"><span>${esc(text)}</span>${undoable ? `<button data-act="undo">Undo <kbd>${/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+'}Z</kbd></button>` : ''}</div>`;
  announce(text + (undoable ? '. Undo is available.' : ''));
  toastTimer = later(() => { const t = host.querySelector('.toast'); if (!t) return; t.classList.add('is-out'); later(() => { host.innerHTML = ''; }, 200); }, 5000);
}
function renderToast() {
  const f = state.flash;
  if (!f || !['undo', 'rerun', 'error', 'sources'].includes(f.kind)) return;
  toast(f.text, { error: f.kind === 'error', undoable: f.kind === 'sources' });
  state.flash = null;
}

// ── Interaction ─────────────────────────────────────────────────────────
export function select(id, { scroll = true, openSheet = true } = {}) {
  const c = claimById(id);
  if (!c) return;
  state.activeId = id; ui.editingClaim = null; ui.mode = 'claim';
  if (openSheet && mobile()) ui.sheetOpen = true;
  emit({ type: 'select' });
  announce(`${c.decision ? DECISION[c.decision] : STATUS[c.status].label}. ${c.explanation || ''}`);
  if (scroll) reveal(root.querySelector(`.doc [data-claim="${id}"]`));
}

/** Keep the selected sentence visible: above the sheet on phones, in view on desktop. */
function reveal(el) {
  if (!el) return;
  const wrap = root.querySelector('#doc-wrap');
  const r = el.getBoundingClientRect(), w = wrap.getBoundingClientRect();
  const behavior = reduceMotion() ? 'auto' : 'smooth';
  if (mobile()) wrap.scrollTo({ top: wrap.scrollTop + r.top - w.top - 20, behavior });
  else if (r.top < w.top + 16 || r.bottom > w.bottom - 24) wrap.scrollTo({ top: wrap.scrollTop + r.top - w.top - w.height / 3, behavior });
}

function showQueue({ cleared = false } = {}) {
  ui.cleared = cleared;
  ui.mode = 'queue'; ui.wide = false; ui.editingClaim = null;
  emit({ type: 'queue' });
}

function step(dir) {
  const list = visible();
  if (!list.length) return;
  const i = list.findIndex((c) => c.id === state.activeId);
  const next = ui.mode === 'queue' || i < 0 ? list[dir > 0 ? 0 : list.length - 1] : list[Math.min(list.length - 1, Math.max(0, i + dir))];
  if (next) { select(next.id); root.querySelector(`.doc [data-claim="${next.id}"]`)?.focus({ preventScroll: true }); }
}

function nextOpenAfter(id) {
  const list = ordered();
  const i = list.findIndex((c) => c.id === id);
  return [...list.slice(i + 1), ...list.slice(0, i)].find(isOpen);
}

function advanceFrom(id, delay) {
  const n = nextOpenAfter(id);
  later(() => { if (!root?.isConnected || state.activeId !== id) return; if (n) select(n.id, { openSheet: false }); else showQueue({ cleared: true }); }, reduceMotion() ? 0 : delay);
}

function act(name, el) {
  const c = claimById(state.activeId);
  switch (name) {
    case 'menu': ui.menu = !ui.menu; renderBar(); return renderMenu();
    case 'example': ui.menu = false; return ui.onExample(el.dataset.id);
    case 'own': ui.menu = false; return ui.onOwn();
    case 'finish': return ui.onFinish();
    case 'undo': return undo();
    case 'queue': return showQueue();
    case 'open-queue': ui.sheetOpen = true; ui.mode = 'queue'; return updateWorkspace({ type: 'queue' });
    case 'sources': ui.drawer = { sourceId: null }; return updateWorkspace();
    case 'close-drawer': ui.drawer = null; updateWorkspace(); return root.querySelector('[data-act="sources"]')?.focus();
    case 'drawer-list': ui.drawer = { sourceId: null }; return updateWorkspace();
    case 'view-source': ui.drawer = { sourceId: el.dataset.src }; return updateWorkspace();
    case 'remove-source': removeSource(el.dataset.src); ui.drawer = { sourceId: null }; return updateWorkspace();
    case 'edit-draft': ui.editingDraft = !ui.editingDraft; return updateWorkspace();
    case 'cancel-draft': ui.editingDraft = false; return updateWorkspace();
    case 'save-draft': { const v = root.querySelector('#doc-edit').value; ui.editingDraft = false; editDraft(v); return updateWorkspace(); }
    case 'variant': ui.drawer = null; applyVariant(); return;
    case 'rerun': return startReview({ fromWorkspace: true });
    case 'prev': return step(-1);
    case 'next': return step(1);
    case 'wide': ui.wide = !ui.wide; return updateWorkspace({});
    case 'page': ui.page = +el.dataset.page; return renderInspector({});
    case 'sheet-src': ui.sheetSource = el.dataset.src; ui.evIndex = null; ui.page = null; return renderInspector({});
    case 'passage': {
      ui.evIndex = +el.dataset.ev;
      const e = c.evidence[ui.evIndex];
      if (ui.wide && e?.range) ui.page = e.range.page;
      return renderInspector({});
    }
    case 'close-sheet': ui.sheetOpen = false; return updateWorkspace();
    case 'open-sheet': ui.sheetOpen = true; updateWorkspace(); return root.querySelector('#insp .ih h2')?.focus?.();
    case 'recheck': return recheck(c.id);
    case 'accept': {
      const removing = c.suggestion === '';
      accept(c.id, c.suggestion);
      toast(removing ? 'Statement removed' : 'Correction applied', { undoable: true });
      return advanceFrom(c.id, 520);
    }
    case 'choose': accept(c.id, c.options[+el.dataset.opt]); toast('Correction applied', { undoable: true }); return advanceFrom(c.id, 520);
    case 'dismiss': dismiss(c.id); toast('Kept as written', { undoable: true }); return advanceFrom(c.id, 320);
    case 'reopen': return c.decision === 'dismissed' ? reopen(c.id) : undo();
    case 'edit': ui.editingClaim = c.id; return updateWorkspace();
    case 'cancel-edit': ui.editingClaim = null; return updateWorkspace();
    case 'save-edit': {
      const v = root.querySelector('#claim-edit').value.trim();
      ui.editingClaim = null;
      if (v && v === (c.suggestion || '').trim()) { accept(c.id, v); toast('Correction applied', { undoable: true }); }
      else if (v) { editClaim(c.id, v); toast('Your wording saved', { undoable: true }); }
      else updateWorkspace();
      return;
    }
  }
}

function onClick(e) {
  const t = e.target.closest('[data-act],[data-select],[data-claim],[data-filter],[data-ev-mark]');
  if (!t) return;
  if (t.dataset.evMark) return act('passage', { dataset: { ev: t.dataset.evMark } });
  if (t.dataset.filter) { ui.filter = t.dataset.filter; return updateWorkspace(); }
  if (t.dataset.select) return select(t.dataset.select);
  if (t.dataset.claim && !t.dataset.act) return select(t.dataset.claim, { scroll: mobile() });
  act(t.dataset.act, t);
}

function onKeydownLocal(e) {
  const t = e.target;
  if (t.dataset?.claim && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(t.dataset.claim, { scroll: mobile() }); }
  if (ui.drawer && e.key === 'Tab') {
    const f = [...root.querySelectorAll('#drawer button, #drawer label.btn, #drawer [tabindex]')];
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
  if (ui.menu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const items = [...root.querySelectorAll('.menu-item')];
    const i = items.indexOf(document.activeElement);
    e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  }
}

function escape() {
  if (ui.menu) { ui.menu = false; renderMenu(); renderBar(); root.querySelector('[data-act="menu"]')?.focus(); return true; }
  if (ui.drawer) { ui.drawer = null; updateWorkspace(); root.querySelector('[data-act="sources"]')?.focus(); return true; }
  if (ui.editingClaim) { ui.editingClaim = null; updateWorkspace(); return true; }
  if (ui.editingDraft) return false;
  if (ui.wide) { ui.wide = false; updateWorkspace({}); return true; }
  if (ui.sheetOpen) { ui.sheetOpen = false; updateWorkspace(); return true; }
  if (ui.mode === 'claim') { const id = state.activeId; showQueue(); root.querySelector(`.queue [data-select="${id}"]`)?.focus(); return true; }
  return false;
}

/** Global single-key shortcuts, active only when typing isn't. */
export function workspaceShortcut(e) {
  if (!root?.isConnected) return false;
  if (e.key === 'Escape') { if (escape()) e.preventDefault(); return true; }
  if (ui.drawer || ui.menu) return false;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); return true; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return false;
  const k = e.key.toLowerCase();
  if (k === 'j' || (e.key === 'ArrowDown' && e.target.dataset?.claim)) { e.preventDefault(); step(1); return true; }
  if (k === 'k' || (e.key === 'ArrowUp' && e.target.dataset?.claim)) { e.preventDefault(); step(-1); return true; }
  const c = claimById(state.activeId);
  if (ui.mode !== 'claim' || !c || c.decision) return false;
  if (k === 'a' && root.querySelector('[data-act="accept"]')) { act('accept'); return true; }
  if (k === 'e' && root.querySelector('[data-act="edit"]')) { e.preventDefault(); act('edit'); return true; }
  if (k === 'd' && root.querySelector('[data-act="dismiss"]')) { act('dismiss'); return true; }
  return false;
}

export function isWorkspaceMounted() { return Boolean(root?.isConnected); }
