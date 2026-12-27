export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Audit marks: drawn like a reviewer's pencil marks, one per status. Shape carries the meaning; colour only reinforces it.
const G = {
  supported: '<path d="M2.4 6.4 4.9 8.9 9.8 3.4"/>',
  contradicted: '<path d="m3 3 6 6M9 3 3 9"/>',
  insufficient: '<circle cx="6" cy="6" r="3.7"/>',
  conflicting: '<path d="M2 4.5h8M2 7.5h8M7.6 2.2 4.4 9.8"/>',
  needs_review: '<path d="M4.2 4.4a1.9 1.9 0 1 1 2.6 1.75c-.55.25-.8.6-.8 1.15v.4"/><circle cx="6" cy="9.6" r=".45" fill="currentColor"/>',
  stale: '<path d="M9.6 6a3.6 3.6 0 1 1-1.1-2.6"/><path d="M9.2 1.8v2.1H7.1"/>',
  decided: '<path d="M2.4 6.4 4.9 8.9 9.8 3.4"/><path d="M2.2 11h7.6"/>',
};
export const glyph = (status, extra = '') => `<svg class="glyph s-${status} ${extra}" viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[status]}</svg>`;

const I = {
  arrow: '<path d="M3 8h10M9 4l4 4-4 4"/>',
  back: '<path d="M13 8H3M7 4 3 8l4 4"/>',
  upload: '<path d="M8 11V3M4.5 6.5 8 3l3.5 3.5M3 13h10"/>',
  undo: '<path d="M5.5 4 2.5 7l3 3"/><path d="M2.5 7H10a3.5 3.5 0 0 1 0 7H8"/>',
  close: '<path d="m4 4 8 8M12 4l-8 8"/>',
  check: '<path d="m3 8.5 3.2 3L13 4.5"/>',
  copy: '<rect x="5" y="5" width="8" height="8" rx="1.2"/><path d="M3 10.5V3.8C3 3.4 3.4 3 3.8 3h6.7"/>',
  download: '<path d="M8 3v8M4.5 7.5 8 11l3.5-3.5M3 13h10"/>',
  pen: '<path d="M10.5 2.8 13.2 5.5 6 12.7l-3.2.5.5-3.2Z"/>',
  file: '<path d="M4 2h5.5L12 4.5V14H4Z"/><path d="M9.5 2v2.5H12"/>',
  refresh: '<path d="M13 4v3h-3"/><path d="M12.6 7A5 5 0 1 0 13 9.5"/>',
  open: '<path d="M9 3h4v4M13 3 7.5 8.5M11 9.5V13H3V5h3.5"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  x: '<path d="m5 5 6 6M11 5l-6 6"/>',
  pause: '<path d="M5.5 3.5v9M10.5 3.5v9"/>',
  play: '<path d="M5 3.5v9l7-4.5Z" fill="currentColor"/>',
  spark: '<path d="M8 2v3.5M8 10.5V14M2 8h3.5M10.5 8H14"/>',
  expand: '<path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/>',
  collapse: '<path d="M13.5 6.5h-4v-4M2.5 9.5h4v4M9.5 6.5l4-4M6.5 9.5l-4 4"/>',
  chev: '<path d="m6 3.5 4.5 4.5L6 12.5"/>',
  down: '<path d="m3.5 6 4.5 4.5L12.5 6"/>',
  up: '<path d="m3.5 10 4.5-4.5 4.5 4.5"/>',
  layers: '<path d="M8 2 14 5 8 8 2 5Z"/><path d="m2 8 6 3 6-3M2 11l6 3 6-3"/>',
};
export const icon = (name, size = 16) => `<svg class="icon" viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name]}</svg>`;

export const mark = `<svg class="wordmark-mark" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="M5 2.5H2.5v13H5M13 2.5h2.5v13H13" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 9.2 7.8 11.5 12.5 6.5" fill="none" stroke="var(--pencil)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const wordmark = `<span class="wordmark">${mark}<span>Source Review</span></span>`;

// The one moment of celebration: a pencil tick that draws itself and settles, with a single ring that fades.
export const celebrateMark = `<span class="celebrate" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M5 12.5 9.8 17.3 19 7.5"/></svg></span>`;

export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function announce(text) {
  const el = document.getElementById('live-region');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => (el.textContent = text), 30);
}

export function plural(n, one, many = `${one}s`) { return `${n} ${n === 1 ? one : many}`; }

export function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
