import { state, addSource, removeSource, startReview, set } from '../store.js';
import { readFile, IngestError, wordCount, charCount } from '../ingest.js';
import { esc, icon, wordmark, plural } from '../ui.js';

const LIMIT_DRAFT = 8000, LIMIT_SOURCES = 60000, MAX_SOURCES = 5;
let errors = [];
let pasteOpen = false;
let busy = 0;
let pending = [];   // names of files still being read, shown as placeholder rows
let fresh = new Set(); // sources that just replaced a placeholder
let tried = false;

// What "ready" means, shown while someone works rather than after they press Start.
function checks() {
  const total = state.sources.reduce((n, s) => n + charCount(s.pages), 0);
  const d = state.draft;
  return [
    { key: 'draft', ok: !!d.trim() && d.length <= LIMIT_DRAFT, label: d.length > LIMIT_DRAFT ? `Draft under ${LIMIT_DRAFT.toLocaleString()} characters` : 'A draft to check' },
    { key: 'source', ok: state.sources.length > 0 && total <= LIMIT_SOURCES, label: total > LIMIT_SOURCES ? `Sources under ${LIMIT_SOURCES.toLocaleString()} characters` : 'At least one source' },
  ];
}
const tick = '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="M2.6 6.4 5 8.8 9.6 3.6"/></svg>';
const checklistHTML = () => checks().map((c) => `<li class="req${c.ok ? ' is-met' : ''}" data-req="${c.key}"><span class="req-mark">${tick}</span><span class="req-label">${esc(c.label)}</span><span class="sr-only">${c.ok ? ', done' : ', not yet'}</span></li>`).join('');
function updateChecklist(root) {
  for (const c of checks()) {
    const li = root.querySelector(`[data-req="${c.key}"]`);
    if (!li) continue;
    if (li.classList.contains('is-met') !== c.ok) { li.classList.toggle('is-met', c.ok); li.querySelector('.sr-only').textContent = c.ok ? ', done' : ', not yet'; }
    const l = li.querySelector('.req-label'); if (l.textContent !== c.label) l.textContent = c.label;
  }
}

export function renderPrepare(root, { onBack }) {
  const total = state.sources.reduce((n, s) => n + charCount(s.pages), 0);
  const draftLen = state.draft.length;
  const live = state.service.live;
  const problems = [];
  if (!state.draft.trim()) problems.push('Add a draft to review.');
  if (draftLen > LIMIT_DRAFT) problems.push(`Shorten the draft to ${LIMIT_DRAFT.toLocaleString()} characters.`);
  if (!state.sources.length) problems.push('Add at least one source.');
  if (total > LIMIT_SOURCES) problems.push(`Sources total ${total.toLocaleString()} characters; the limit is ${LIMIT_SOURCES.toLocaleString()}.`);
  if (state.service.checked && !live) problems.unshift('Live review isn\'t switched on yet.');
  const ready = problems.length === 0 && busy === 0;

  root.innerHTML = `
  <main class="prepare">
    <header class="bar">
      <button class="btn btn-ghost" data-back>${icon('back')} Back</button>
      ${wordmark}
      <span class="bar-spacer"></span>
    </header>
    <div class="prepare-head">
      <h1>What are you checking?</h1>
      <p>Paste the draft, then add the documents it should agree with. Source Review checks the draft only against these sources, never against the model's own knowledge.</p>
    </div>
    <div class="prepare-grid">
      <section class="prep-col" aria-labelledby="draft-h">
        <div class="prep-label"><h2 id="draft-h">Draft</h2><span class="count ${draftLen > LIMIT_DRAFT ? 'over' : ''}" id="draft-count">${draftLen.toLocaleString()} / ${LIMIT_DRAFT.toLocaleString()}</span></div>
        <input class="title-input" id="doc-title" placeholder="Title (optional)" value="${esc(state.docTitle)}" maxlength="120" aria-label="Document title">
        <label class="sr-only" for="draft">Draft text</label><textarea id="draft" class="draft-input" placeholder="Paste AI-generated text, or your own writing." aria-describedby="draft-count">${esc(state.draft)}</textarea>
      </section>
      <section class="prep-col" aria-labelledby="src-h">
        <div class="prep-label"><h2 id="src-h">Sources</h2><span class="count ${total > LIMIT_SOURCES ? 'over' : ''}">${total.toLocaleString()} / ${LIMIT_SOURCES.toLocaleString()}</span></div>
        <label class="drop ${state.sources.length >= MAX_SOURCES ? 'is-disabled' : ''}" id="drop">
          <input type="file" id="file" accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown" multiple ${state.sources.length >= MAX_SOURCES ? 'disabled' : ''}>
          ${icon('upload', 18)}
          <span><strong>Drop files</strong> or choose from your computer</span>
          <span class="drop-hint">PDF with selectable text, TXT or Markdown, up to ${MAX_SOURCES} sources</span>
        </label>
        ${busy ? `<p class="sr-only" role="status">Extracting text from ${plural(busy, 'file')}…</p>` : ''}
        ${errors.map((e, i) => `<p class="inline-error" role="alert">${esc(e)} <button class="link-btn" data-clear-error="${i}">Dismiss</button></p>`).join('')}
        <ul class="source-list">
          ${state.sources.map((s) => `
            <li class="source-item${fresh.has(s.id) ? ' is-fresh' : ''}">
              <span class="src-icon">${icon('file')}</span>
              <span class="src-name">${esc(s.name)}</span>
              <span class="src-meta mono">${s.kind === 'pdf' ? plural(s.pages.length, 'page') + ', ' : ''}${wordCount(s.pages).toLocaleString()} words</span>
              <button class="icon-btn" data-remove="${s.id}" aria-label="Remove ${esc(s.name)}">${icon('x')}</button>
              <details class="src-preview"><summary>Preview extracted text</summary><pre>${esc(s.pages.join('\n\n— page break —\n\n').slice(0, 3000))}${charCount(s.pages) > 3000 ? '\n…' : ''}</pre></details>
            </li>`).join('')}
          ${pending.map((name, i) => `
            <li class="source-item is-skel" aria-hidden="true" style="--i:${i}">
              <span class="src-icon">${icon('file')}</span>
              <span class="src-name">${esc(name)}</span>
              <span class="skel-bar"></span>
              <span class="skel-btn"></span>
              <span class="skel-line"><span class="skel-bar"></span></span>
            </li>`).join('')}
        </ul>
        ${pasteOpen ? `
          <div class="paste">
            <label class="field-label" for="paste-name">Source name</label><input id="paste-name" class="title-input" placeholder="Source name, e.g. Release plan" maxlength="100" aria-label="Source name">
            <label class="field-label" for="paste-text">Source text</label><textarea id="paste-text" class="paste-input" placeholder="Paste the source text"></textarea>
            <div class="row-end"><button class="btn btn-ghost" data-paste-cancel>Cancel</button><button class="btn" data-paste-add>Add source</button></div>
          </div>` : `<button class="btn btn-ghost" data-paste-open ${state.sources.length >= MAX_SOURCES ? 'disabled' : ''}>${icon('plus')} Paste text as a source</button>`}
      </section>
    </div>
    <footer class="prepare-foot">
      <p class="privacy">Your draft and sources are sent to Anthropic's Claude API for this review only. Source Review doesn't store them. Don't upload confidential documents to a public demo.</p>
      <div class="prepare-go">
        <ul class="reqs" aria-label="Ready to start">${checklistHTML()}</ul>
        ${tried && problems.length ? `<div class="why-disabled" id="why" role="alert" tabindex="-1"><strong>Before you start:</strong><ul>${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>${state.service.checked && !live ? '<button class="link-btn" data-back>Try an example instead</button>' : ''}</div>` : ''}
        <button class="btn btn-primary btn-lg" data-start ${busy ? 'disabled aria-busy="true"' : ''}>Start review</button>
      </div>
    </footer>
  </main>`;

  const q = (s) => root.querySelector(s);
  root.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', onBack));
  q('#draft').addEventListener('input', (e) => {
    state.draft = e.target.value;
    const c = q('#draft-count');
    c.textContent = `${state.draft.length.toLocaleString()} / ${LIMIT_DRAFT.toLocaleString()}`;
    c.classList.toggle('over', state.draft.length > LIMIT_DRAFT);
    updateChecklist(root);
    clearTimeout(q('#draft')._t);
    q('#draft')._t = setTimeout(() => rerenderKeepingFocus(root, onBack, '#draft'), 500);
  });
  q('#doc-title').addEventListener('input', (e) => (state.docTitle = e.target.value));
  q('#file').addEventListener('change', (e) => ingest([...e.target.files], root, onBack));
  const drop = q('#drop');
  // Several files dragged in at once gather into one stack, so the drop reads as a single action.
  const leave = () => { drop.classList.remove('is-over'); drop.querySelector('.drag-stack')?.remove(); };
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('is-over');
    const n = [...(e.dataTransfer?.items || [])].filter((it) => it.kind === 'file').length;
    if (n > 1 && !drop.querySelector('.drag-stack')) {
      drop.insertAdjacentHTML('beforeend', `<span class="drag-stack" aria-hidden="true">${Array.from({ length: Math.min(n, 3) }, (_, i) => `<span class="sheet-card" style="--k:${i}"></span>`).join('')}<span class="drag-n">${n} files</span></span>`);
    }
  });
  drop.addEventListener('dragleave', (e) => { if (!drop.contains(e.relatedTarget)) leave(); });
  drop.addEventListener('drop', (e) => { e.preventDefault(); leave(); ingest([...e.dataTransfer.files], root, onBack); });
  root.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => removeSource(b.dataset.remove)));
  root.querySelectorAll('[data-clear-error]').forEach((b) => b.addEventListener('click', () => { errors.splice(+b.dataset.clearError, 1); renderPrepare(root, { onBack }); }));
  q('[data-paste-open]')?.addEventListener('click', () => { pasteOpen = true; renderPrepare(root, { onBack }); q('#paste-name')?.focus(); });
  q('[data-paste-cancel]')?.addEventListener('click', () => { pasteOpen = false; renderPrepare(root, { onBack }); });
  q('[data-paste-add]')?.addEventListener('click', () => {
    const text = q('#paste-text').value.trim();
    if (!text) { q('#paste-text').focus(); return; }
    pasteOpen = false;
    addSource({ id: newId(), name: q('#paste-name').value.trim() || `Pasted source ${state.sources.length + 1}`, kind: 'txt', pages: [text] });
  });
  q('[data-start]').addEventListener('click', () => {
    if (!ready) { tried = true; renderPrepare(root, { onBack }); root.querySelector('#why')?.focus(); return; }
    if (!state.docTitle.trim()) state.docTitle = firstWords(state.draft);
    set({ mode: 'live' });
    startReview();
  });
}

function rerenderKeepingFocus(root, onBack, sel) {
  const el = root.querySelector(sel);
  const pos = el && document.activeElement === el ? [el.selectionStart, el.selectionEnd, el.scrollTop] : null;
  renderPrepare(root, { onBack });
  if (pos) { const n = root.querySelector(sel); n.focus(); n.setSelectionRange(pos[0], pos[1]); n.scrollTop = pos[2]; }
}

const newId = () => `s${Math.random().toString(36).slice(2, 8)}`;
const firstWords = (t) => t.trim().split(/\s+/).slice(0, 7).join(' ') + (t.trim().split(/\s+/).length > 7 ? '…' : '');

async function ingest(files, root, onBack) {
  const room = MAX_SOURCES - state.sources.length;
  if (files.length > room) errors.push(`Only ${room} more source${room === 1 ? '' : 's'} can be added.`);
  const take = files.slice(0, Math.max(0, room));
  busy += take.length; pending.push(...take.map((f) => f.name)); fresh = new Set(); renderPrepare(root, { onBack });
  for (const f of take) {
    let doc = null;
    try { doc = await readFile(f); }
    catch (err) { errors.push(err instanceof IngestError ? err.message : `${f.name} couldn't be read.`); }
    busy--; pending.splice(pending.indexOf(f.name), 1);
    if (doc) { const id = newId(); fresh = new Set([id]); addSource({ id, ...doc }); } // the placeholder becomes this row
    else renderPrepare(root, { onBack });
  }
  fresh = new Set();
}

export function resetPrepare() { errors = []; pasteOpen = false; tried = false; pending = []; fresh = new Set(); }
