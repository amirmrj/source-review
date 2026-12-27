import '@fontsource-variable/source-serif-4/opsz.css';
import '@fontsource-variable/source-serif-4/opsz-italic.css';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import '@fontsource/jetbrains-mono/400.css';
import './styles.css';
import { state, set, subscribe, checkService, loadScenario } from './store.js';
import { scenarios } from './scenarios.js';
import { renderPrepare, resetPrepare } from './views/prepare.js';
import { renderProcessing, stopProcessing } from './views/processing.js';
import { mountWorkspace, updateWorkspace, workspaceShortcut, isWorkspaceMounted, stopWorkspace } from './views/workspace.js';
import { renderFinal } from './views/final.js';
import { installUnderlines } from './ink.js';

installUnderlines();

const app = document.getElementById('app');
let current = null;
const DEFAULT = scenarios[0].id;

// There is no landing page: the product opens on a review that is already loaded.
const go = {
  example: (id = DEFAULT) => { loadScenario(id); history.replaceState(null, '', `#example-${id}`); },
  back: () => go.example(state.mode === 'example' && state.scenario ? state.scenario.id : DEFAULT),
  own: () => {
    resetPrepare();
    history.replaceState(null, '', '#review');
    set({ view: 'prepare', mode: 'live', scenario: null, draft: '', docTitle: '', sources: [], claims: [], history: [], meta: null, sourcesDirty: false });
  },
  workspace: () => set({ view: 'workspace' }),
  final: () => set({ view: 'final' }),
};

function render(change = {}) {
  const view = state.view;
  if (view !== 'processing') stopProcessing();
  if (view !== 'workspace') stopWorkspace();
  if (view === 'workspace') {
    if (current !== 'workspace' || !isWorkspaceMounted()) swap(() => mountWorkspace(app, { onExample: go.example, onOwn: go.own, onFinish: go.final }));
    else updateWorkspace(change);
  } else if (view === 'prepare') swap(() => renderPrepare(app, { onBack: go.back }), current === 'prepare');
  else if (view === 'processing') swap(() => renderProcessing(app), current === 'processing');
  else if (view === 'final') swap(() => renderFinal(app, { onBack: go.workspace, onHome: go.own }));
  if (current !== view) { document.title = titles[view]; scrollTo(0, 0); app.querySelector('h1')?.focus?.({ preventScroll: true }); }
  current = view;
}

const titles = { prepare: 'New review · Source Review', processing: 'Reviewing · Source Review', workspace: 'Source Review', final: 'Finish review · Source Review' };

function swap(fn, same = false) {
  if (same || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return fn();
  const t = document.startViewTransition(fn);
  t.ready.catch(() => {}); t.finished.catch(() => {}); t.updateCallbackDone.catch(() => {});
}

subscribe(render);
addEventListener('keydown', (e) => { if (state.view === 'workspace') workspaceShortcut(e); });

function fromHash() {
  const ex = location.hash.match(/^#example-(\w+)/);
  if (ex && scenarios.some((s) => s.id === ex[1])) { if (state.scenario?.id !== ex[1] || state.view !== 'workspace') go.example(ex[1]); return; }
  if (location.hash === '#review') { if (state.view !== 'prepare') go.own(); return; }
  if (!state.scenario && state.view !== 'prepare') go.example();
}
addEventListener('hashchange', fromHash);
fromHash();
checkService();
