import { state, set, startReview } from '../store.js';
import { esc, icon, wordmark, plural, glyph } from '../ui.js';
import { wordCount } from '../ingest.js';

let timer;
let lastDone = -1; // stages already shown as done, so only a newly finished one draws its connector

export function renderProcessing(root) {
  clearInterval(timer);
  const run = state.run;
  if (!run) return;
  const words = state.sources.reduce((n, s) => n + wordCount(s.pages), 0);
  const pages = state.sources.reduce((n, s) => n + s.pages.length, 0);
  const stages = [
    { key: 'reading', title: `Reading ${plural(state.sources.length, 'source')}`, detail: `${words.toLocaleString()} words${pages > state.sources.length ? `, ${pages} pages` : ''}, extracted in your browser` },
    { key: 'assessing', title: 'Finding checkable statements and comparing them with your sources', detail: 'Claude reads the draft and the sources together. This usually takes 20 to 60 seconds.' },
    { key: 'verified', title: 'Checking every quoted passage word for word', detail: run.checks ? `${run.checks.quotesVerified} of ${plural(run.checks.quotes, 'quote')} found in your sources` : 'Quotes that can\'t be found are flagged, not trusted' },
  ];
  const order = stages.map((s) => s.key);
  const at = order.indexOf(run.stage);
  const err = run.error;
  const doneUpTo = stages.reduce((n, s, i) => (i < at || (i === at && s.key === 'verified') ? i : n), -1);
  if (run.stage === 'reading' && !err) lastDone = -1;

  root.innerHTML = `
  <main class="processing">
    <header class="bar">${wordmark}<span class="bar-spacer"></span></header>
    <div class="proc-body" aria-live="polite">
      <h1>${err ? 'The review didn\'t finish' : 'Reviewing'} <span class="proc-title">${esc(state.docTitle)}</span></h1>
      <ol class="stages">
        ${stages.map((s, i) => {
          const st = err && i === at ? 'failed' : i < at || (i === at && s.key === 'verified') ? 'done' : i === at ? 'active' : 'waiting';
          const fresh = st === 'done' && i > lastDone;
          return `<li class="pstage is-${st}${fresh ? ' just' : ''}${i < stages.length - 1 ? ' has-next' : ''}">
            <span class="stage-mark">${st === 'done' ? icon('check', 14) : st === 'failed' ? icon('x', 14) : '<span class="dot"></span>'}</span>
            <span class="stage-title">${esc(s.title)}</span>
            <span class="stage-detail">${esc(s.detail)}${st === 'active' && s.key === 'assessing' ? ` <span class="mono elapsed" id="elapsed"></span>` : ''}</span>
          </li>`;
        }).join('')}
      </ol>
      ${err ? `
        <div class="proc-error" role="alert">
          ${glyph('needs_review')}<p>${esc(err.message)}${err.retryAfter ? ` Try again in about ${Math.ceil(err.retryAfter / 60)} min.` : ''}</p>
        </div>
        <div class="proc-actions">
          <button class="btn btn-ghost" data-edit>${icon('back')} ${run.fromWorkspace ? 'Back to the review' : 'Edit inputs'}</button>
          ${['not_configured', 'invalid', 'refusal'].includes(err.code) ? '' : `<button class="btn btn-primary" data-retry>${icon('refresh')} Try again</button>`}
        </div>` : `
        <div class="proc-actions"><button class="btn btn-ghost" data-cancel>Cancel</button></div>`}
    </div>
  </main>`;

  lastDone = Math.max(lastDone, doneUpTo);
  root.querySelector('[data-cancel]')?.addEventListener('click', () => run.controller.abort());
  root.querySelector('[data-retry]')?.addEventListener('click', () => startReview({ fromWorkspace: run.fromWorkspace }));
  root.querySelector('[data-edit]')?.addEventListener('click', () => set({ view: run.fromWorkspace ? 'workspace' : 'prepare', run: null }));
  const el = root.querySelector('#elapsed');
  if (el) {
    const tick = () => (el.textContent = `${Math.round((Date.now() - run.startedAt) / 1000)}s`);
    tick(); timer = setInterval(tick, 1000);
  }
}
export const stopProcessing = () => clearInterval(timer);
