import { state, set, STATUS, ordered, isOpen } from '../store.js';
import { esc, icon, wordmark, glyph, plural, download, announce, celebrateMark } from '../ui.js';
import { diffWords } from '../diff.js';

let compare = 'tracked';

export function renderFinal(root, { onBack, onHome }) {
  const claims = ordered();
  const removedOrCorrected = state.claims.filter((c) => c.decision === 'accepted' || c.decision === 'removed');
  const kept = state.claims.filter((c) => c.decision === 'dismissed');
  const open = state.claims.filter(isOpen);
  const supported = state.claims.filter((c) => c.status === 'supported' && !c.decision);
  const changed = state.draft !== state.originalDraft;
  const headline = open.length
    ? `${plural(open.length, 'statement')} still ${open.length === 1 ? 'needs' : 'need'} a decision.`
    : 'Every flagged statement has a decision.';

  const row = (c, note) => `<li class="f-row">
    ${c.decision ? `<span class="glyph-done">${icon('check', 12)}</span>` : glyph(c.status)}
    <div><p class="f-text">${c.decision === 'removed' ? `<s>${esc(c.original)}</s>` : esc(c.span?.text ?? c.claim)}</p>
    <p class="f-note">${note(c)}</p></div>
    ${c.span && c.decision !== 'removed' || !c.decision ? `<button class="link-btn" data-goto="${c.id}">Review</button>` : ''}
  </li>`;

  const diff = diffWords(state.originalDraft, state.draft);
  root.innerHTML = `
  <main class="final">
    <header class="bar">
      <button class="btn btn-ghost" data-back>${icon('back')} Back to review</button>
      ${wordmark}<span class="bar-spacer"></span>
      <button class="btn btn-ghost hide-xs" data-home>New review</button>
    </header>
    <div class="final-body">
      <div class="final-head">
        <h1>${open.length ? '' : celebrateMark}${esc(headline)}</h1>
        <p class="lede">${plural(claims.length, 'statement')} in “${esc(state.docTitle)}”, checked against ${plural(state.sources.length, 'source')}.${state.mode === 'example' && !state.service.live ? ' This is a prepared example.' : ''}</p>
      </div>

      <div class="final-grid">
        <section class="f-groups" aria-label="Decisions">
          ${open.length ? `<div class="f-group is-open"><h2>Still open <span class="mono">${open.length}</span></h2><ul>${open.map((c) => row(c, (c) => `${STATUS[c.status].label}. ${esc(c.status === 'stale' ? c.staleReason : c.nextStep || c.explanation)}`)).join('')}</ul></div>` : ''}
          ${removedOrCorrected.length ? `<div class="f-group"><h2>Corrected <span class="mono">${removedOrCorrected.length}</span></h2><ul>${removedOrCorrected.map((c) => row(c, (c) => `${c.decision === 'removed' ? 'Removed' : 'Was'}: ${c.decision === 'removed' ? STATUS[c.verdict].label.toLowerCase() : `“${esc(c.original)}”`}`)).join('')}</ul></div>` : ''}
          ${kept.length ? `<div class="f-group"><h2>Kept as written <span class="mono">${kept.length}</span></h2><ul>${kept.map((c) => row(c, (c) => `You overrode: ${STATUS[c.status].label.toLowerCase()}`)).join('')}</ul></div>` : ''}
          ${supported.length ? `<div class="f-group"><h2>Supported by sources <span class="mono">${supported.length}</span></h2><ul>${supported.map((c) => row(c, (c) => esc(c.evidence[0]?.sourceName || ''))).join('')}</ul></div>` : ''}
          <p class="p-muted small">Statements Source Review didn't flag weren't necessarily checked: it looks for factual claims, not tone, structure or omissions.</p>
        </section>

        <section class="f-compare" aria-labelledby="cmp-h">
          <div class="cmp-head">
            <h2 id="cmp-h">${changed ? 'Before and after' : 'No changes yet'}</h2>
            ${changed ? `<div class="seg" role="tablist" aria-label="Comparison view">
              <button role="tab" aria-selected="${compare === 'tracked'}" data-cmp="tracked">Tracked</button>
              <button role="tab" aria-selected="${compare === 'side'}" data-cmp="side">Side by side</button>
              <button role="tab" aria-selected="${compare === 'clean'}" data-cmp="clean">Clean</button>
            </div>` : ''}
          </div>
          ${!changed ? `<div class="doc doc-sm"><p>${esc(state.draft).replace(/\n{2,}/g, '</p><p>')}</p></div>`
          : compare === 'side' ? `<div class="side"><div class="doc doc-sm"><p class="side-label">Before</p><p>${diff.filter((p) => p.type !== 'ins').map((p) => p.type === 'del' ? `<del>${esc(p.text)}</del>` : esc(p.text)).join('').replace(/\n{2,}/g, '</p><p>')}</p></div><div class="doc doc-sm"><p class="side-label">After</p><p>${diff.filter((p) => p.type !== 'del').map((p) => p.type === 'ins' ? `<ins>${esc(p.text)}</ins>` : esc(p.text)).join('').replace(/\n{2,}/g, '</p><p>')}</p></div></div>`
          : compare === 'clean' ? `<div class="doc doc-sm"><p>${esc(state.draft).replace(/\n{2,}/g, '</p><p>')}</p></div>`
          : `<div class="doc doc-sm"><p>${diff.map((p) => p.type === 'same' ? esc(p.text) : p.type === 'del' ? `<del>${esc(p.text)}</del>` : `<ins>${esc(p.text)}</ins>`).join('').replace(/\n{2,}/g, '</p><p>')}</p></div>`}
          <div class="export">
            <button class="btn btn-primary" data-copy>${icon('copy')} Copy revised text</button>
            <button class="btn" data-md>${icon('download')} Download with review notes</button>
            <button class="btn btn-ghost" data-txt>${icon('download')} Plain text</button>
          </div>
          ${open.length ? `<p class="p-muted small">${plural(open.length, 'statement')} ${open.length === 1 ? 'is' : 'are'} unresolved. You can still export, and the review notes will list ${open.length === 1 ? 'it' : 'them'}.</p>` : ''}
        </section>
      </div>
    </div>
  </main>`;

  root.querySelector('[data-back]').addEventListener('click', onBack);
  root.querySelector('[data-home]').addEventListener('click', onHome);
  root.querySelectorAll('[data-cmp]').forEach((b) => b.addEventListener('click', () => { compare = b.dataset.cmp; renderFinal(root, { onBack, onHome }); root.querySelector(`[data-cmp="${compare}"]`).focus(); }));
  root.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => { state.activeId = b.dataset.goto; state.openClaim = true; onBack(); }));
  root.querySelector('[data-copy]').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(state.draft); e.currentTarget.innerHTML = `${icon('check')} Copied`; announce('Revised text copied.'); }
    catch { e.currentTarget.textContent = 'Copy failed. Use Plain text instead.'; }
  });
  const slug = (state.docTitle || 'review').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'review';
  root.querySelector('[data-txt]').addEventListener('click', () => download(`${slug}.txt`, state.draft));
  root.querySelector('[data-md]').addEventListener('click', () => download(`${slug}-reviewed.md`, notes(), 'text/markdown'));
}

function notes() {
  const line = (c) => {
    const ev = c.evidence.filter((e) => e.verified).map((e) => `  - ${e.sourceName}${e.page ? `, p. ${e.page}` : ''}: “${e.quote}”`).join('\n');
    const d = c.decision === 'accepted' ? `Corrected (was: “${c.original}”)` : c.decision === 'removed' ? `Removed: “${c.original}”` : c.decision === 'dismissed' ? 'Kept as written by reviewer' : isOpen(c) ? 'OPEN' : 'No change needed';
    return `- **${STATUS[c.status].label}** — ${c.decision === 'removed' ? c.original : c.span?.text}\n  - Decision: ${d}\n  - Why: ${c.status === 'stale' ? c.staleReason : c.explanation}${ev ? `\n${ev}` : ''}`;
  };
  return `# ${state.docTitle}\n\n${state.draft}\n\n---\n\n## Review notes\n\nChecked against: ${state.sources.map((s) => s.name).join(', ')}.\nAssessed by ${state.mode === 'example' && !state.service.live ? 'a prepared example (not live inference)' : `Claude (${state.meta?.model || 'model'})`} in Source Review. Quotes were verified word for word against the sources. AI assessments can be wrong.\n\n${state.claims.map(line).join('\n')}\n`;
}
