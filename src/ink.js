// Hand-drawn proofreading marks and underlines: the reviewer's pen, not a font.
// Marks: each status has a few drawn shapes; every statement draws its own (seeded by its number and the draft), with
// pen pressure, ink density and a slight tilt, and the inspector repeats the exact mark of the selected statement.
// Underlines: one long pen stroke per statement, used as a border-image so it follows the text across line breaks
// while the highlighter band keeps the background.

const M = {
  // deleatur-style loops for "contradicted" / "sources disagree"
  contradicted: [
    'M3 17.5c3.2-.6 6.4-4.6 7.7-8.4.9-2.7.3-5.4-1.4-5.2-2.3.3-3 5.6-2.2 9.4.6 2.9 2.6 4.6 5.2 3.6',
    'M2.5 16.6c2.8.1 5.6-3.6 6.6-7.2.6-2.3-.1-4.3-1.4-3.9-1.8.6-1.9 5.2-.6 8.3.8 1.8 2 2.4 3.1 1.2 1.6-1.8 2.8-5 4.6-5.6 1.3-.4 1.2 2.5 2.9 3.1',
    'M3.4 18c2.6-1.2 5.7-5.2 6.5-9 .5-2.4-.4-4.6-1.8-4-2 .8-2.2 6.1-.9 9.2.9 2.1 2.8 3.1 4.9 2.2 1.2-.5 2-1.4 2.6-2.4',
  ],
  conflicting: [
    'M4 9.4c3.3-.5 7-.7 10.6-.4M4.6 14.2c3.5-.3 7-.2 10.2.2M12.6 4.4c-1.6 4.1-3.4 9-4.9 13.6',
    'M3.6 9.8c3.6-.2 7.3-.6 10.7-.2M4.2 14.6c3.2-.5 6.8-.5 10.4-.1M11.8 4.8c-1.3 4.3-3 8.6-4.4 13.1',
  ],
  // an open circle for "not in sources"
  insufficient: [
    'M11.6 5.2c-3.4-.6-6.6 1.9-6.7 5.3-.1 3.1 2.4 5.4 5.3 5.2 3.2-.2 5.4-2.9 4.8-5.9-.4-2.1-2.2-3.6-4.4-3.9',
    'M12.4 5.6c-3.8-1-7.4 1.6-7.2 5.2.1 2.9 2.7 5 5.7 4.6 2.8-.4 4.8-2.8 4.3-5.5-.3-1.7-1.5-3-3.3-3.6',
  ],
  // a written question mark for "needs your judgment"
  needs_review: [
    ['M5.6 7.6c-.2-2.8 2.4-4.6 5-4.2 2.5.4 3.8 2.6 2.9 4.7-.8 1.8-3.1 2.4-3.7 4.4-.3 1-.2 2-.1 2.7', 'M10.1 18.4l.1.2'],
    ['M6 7.2c.2-2.6 2.8-4 5.3-3.4 2.2.6 3.1 2.7 2 4.6-1 1.6-3.2 2.3-3.6 4.4-.2.9 0 1.9.2 2.6', 'M10 18.2v.3'],
  ],
  stale: [
    'M15 10.8c-.4 3.3-3.4 5.6-6.7 5.1-3.2-.5-5.3-3.5-4.7-6.6.6-3 3.5-5 6.6-4.6 1.6.2 3 1.1 3.9 2.3M14.4 3.6l-.2 3.6-3.5-.4',
  ],
  supported: [
    'M3.8 10.6c1.3 1.1 2.6 2.6 3.6 4.4 1.6-4.2 4.5-8.3 8.6-11.2',
    'M4 11c1.4.8 2.7 2.4 3.5 4 1.9-4.4 4.8-8 8.3-10.6',
  ],
  decided: [
    'M3.8 9.8c1.3 1 2.6 2.4 3.5 4 1.7-3.9 4.4-7.5 8.2-10.2M3.6 18c3.9-.5 8-.6 12-.2',
  ],
};

// ── Pen model ───────────────────────────────────────────────────────────
// A stroke is drawn as a filled outline whose width follows pen pressure: it lands with a small pool of ink, swells
// and thins with speed and curvature, and lifts off thinner. Ink density varies along the stroke (a gradient of
// opacities) with a darker core where the nib presses. Every statement gets its own seed, so no two marks or
// underlines on a page share the same wobble, weight or ink.

const rng = (seed) => { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const hash = (str) => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
let salt = 0;
/** Seeds every mark and underline from the document, so different drafts get different hands. */
export function setInkSalt(str) { salt = hash(str); }

// smooth 1D noise from a few random sines
const noise1 = (r, octaves = 3) => { const w = Array.from({ length: octaves }, (_, i) => [r() * 6.283, (0.6 + r()) * (i + 1) * 1.7, 1 / (i + 1.4)]); return (x) => w.reduce((a, [ph, f, amp]) => a + Math.sin(x * f + ph) * amp, 0) / 1.4; };
const f2 = (v) => +v.toFixed(2);

/** Parses our small path vocabulary (M m L l C c V v H h) into subpaths of sampled points. */
function sample(d) {
  const tok = d.match(/[MmLlCcVvHh]|-?\d*\.?\d+(?:e-?\d+)?/g); const subs = []; let cur = null, x = 0, y = 0, cmd = '', i = 0;
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    if (C === 'M') { x = num() + (rel ? x : 0); y = num() + (rel ? y : 0); cur = [[x, y]]; subs.push(cur); cmd = rel ? 'l' : 'L'; }
    else if (C === 'L') { x = num() + (rel ? x : 0); y = num() + (rel ? y : 0); cur.push([x, y]); }
    else if (C === 'H') { x = num() + (rel ? x : 0); cur.push([x, y]); }
    else if (C === 'V') { y = num() + (rel ? y : 0); cur.push([x, y]); }
    else if (C === 'C') {
      const ox = rel ? x : 0, oy = rel ? y : 0;
      const p = [num() + ox, num() + oy, num() + ox, num() + oy, num() + ox, num() + oy];
      for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t;
        cur.push([u * u * u * x + 3 * u * u * t * p[0] + 3 * u * t * t * p[2] + t * t * t * p[4], u * u * u * y + 3 * u * u * t * p[1] + 3 * u * t * t * p[3] + t * t * t * p[5]]); }
      x = p[4]; y = p[5];
    } else i++;
  }
  return subs;
}

/** Outline of one pen stroke through `pts`, as a filled path, plus its start and end for the ink gradient. */
function penStroke(pts, r, base, opts = {}) {
  const n = pts.length;
  const len = [0]; for (let k = 1; k < n; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const L = len[n - 1] || 1, press = noise1(r), land = 0.05 + r() * 0.08, lift = 0.18 + r() * 0.2, liftTo = 0.25 + r() * 0.3;
  const left = [], right = [];
  for (let k = 0; k < n; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const s = len[k] / L;
    // curvature: the pen slows into a turn and lays down more ink
    const p0 = pts[Math.max(0, k - 2)], p2 = pts[Math.min(n - 1, k + 2)];
    const turn = k > 1 && k < n - 2 ? Math.abs((pts[k][0] - p0[0]) * (p2[1] - pts[k][1]) - (pts[k][1] - p0[1]) * (p2[0] - pts[k][0])) / (Math.hypot(pts[k][0] - p0[0], pts[k][1] - p0[1]) * Math.hypot(p2[0] - pts[k][0], p2[1] - pts[k][1]) + 1e-6) : 0;
    let w = base * (0.82 + 0.3 * press(s * (opts.freq || 5))) * (1 + Math.min(turn, 1) * 0.35);
    if (s < land) w *= 0.8 + 0.2 * (s / land);   // the nib lands nearly at full width; it is the lift that thins
    if (s > 1 - lift) w *= 1 - (1 - liftTo) * ((s - (1 - lift)) / lift) ** 1.4;
    const h = Math.max(w, base * 0.18) / 2;
    left.push([pts[k][0] - ty * h, pts[k][1] + tx * h]); right.push([pts[k][0] + ty * h, pts[k][1] - tx * h]);
  }
  const pt = (p) => `${f2(p[0])} ${f2(p[1])}`;
  const out = right.slice().reverse();
  const d = `M${pt(left[0])}L${left.slice(1).map(pt).join(' ')} L${out.map(pt).join(' ')}Z`;
  return { d, from: pts[0], to: pts[n - 1], r0: base * (0.5 + r() * 0.2) };
}

// an ink gradient along a stroke: density drifts between thinner and fuller ink, never uniform
function inkStops(r, color, alpha = 1) {
  const k = 4 + Math.floor(r() * 3);
  return Array.from({ length: k }, (_, i) => `<stop offset="${f2(i / (k - 1))}" stop-color="${color}" stop-opacity="${f2(alpha * (0.7 + r() * 0.3))}"/>`).join('');
}

let uid = 0;
const marks = new Map();
/** A hand-drawn mark for a status. `n` (the statement's number) seeds it, so it is stable for that statement and
 *  repeated exactly in the inspector, but no two statements share one. */
export function ink(status, n = 1, extra = '') {
  const key = `${status}|${n}|${salt}|${extra}`;
  if (marks.has(key)) return marks.get(key);
  const r = rng(hash(key));
  const set = M[status] || M.contradicted;
  const d = set[Math.floor(r() * set.length)];
  const [main, dot] = Array.isArray(d) ? d : [d];
  const tilt = (r() - 0.5) * 12, sx = 0.92 + r() * 0.16, sy = 0.92 + r() * 0.16;
  const base = 1.45 + r() * 0.5;
  let defs = '', body = '';
  for (const sub of sample(main)) {
    // the hand never repeats a shape exactly: every point drifts a little, smoothly
    const jx = noise1(r, 2), jy = noise1(r, 2);
    const pts = sub.map(([x, y], k) => [x + jx(k * 0.35) * 0.45, y + jy(k * 0.35) * 0.45]);
    const st = penStroke(pts, r, base), id = `ik${++uid}`;
    defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f2(st.from[0])}" y1="${f2(st.from[1])}" x2="${f2(st.to[0])}" y2="${f2(st.to[1])}">${inkStops(r, 'currentColor')}</linearGradient>`;
    body += `<path d="${st.d}" fill="url(#${id})"/>`;
    // a darker core where the nib pressed
    body += `<path d="${penStroke(pts, rng(hash(key + id)), base * 0.42).d}" fill="currentColor" fill-opacity="${f2(0.16 + r() * 0.14)}"/>`;
  }
  if (dot) { const [[x, y]] = sample(dot)[0]; body += `<ellipse cx="${f2(x + (r() - 0.5) * 0.6)}" cy="${f2(y)}" rx="${f2(1.05 + r() * 0.35)}" ry="${f2(0.9 + r() * 0.35)}" transform="rotate(${f2(r() * 90)} ${f2(x)} ${f2(y)})" fill="currentColor" fill-opacity="${f2(0.78 + r() * 0.2)}"/>`; }
  const svg = `<svg class="ink s-${status} ${extra}" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><defs>${defs}</defs><g transform="rotate(${f2(tilt)} 10 10) translate(10 10) scale(${f2(sx)} ${f2(sy)}) translate(-10 -10)">${body}</g></svg>`;
  marks.set(key, svg);
  return svg;
}

// ── Underlines ──────────────────────────────────────────────────────────
// One long stroke per statement, stretched once along the whole statement (border-image), so it never repeats:
// it lands, wanders a little in height and weight, changes ink density, and lifts off.
const UW = 1400, UH = 7;
const lines = new Map();
function underline(seed, color, weight, alpha, style) {
  const key = `${seed}|${color}|${weight}|${alpha}|${style}`;
  if (lines.has(key)) return lines.get(key);
  const r = rng(seed); const drift = noise1(r, 2), wob = noise1(r, 3);
  const y0 = 2.6 + r() * 0.8, slope = (r() - 0.5) * 0.9;
  const pt = (x) => [x, y0 + (x / UW) * slope + drift(x / 260) * 0.55 + wob(x / 38) * 0.18];
  const segs = [];
  if (style === 'dash') { let x = r() * 6; while (x < UW - 8) { const len = 14 + r() * 14; segs.push([x, Math.min(UW - 2, x + len)]); x += len + 8 + r() * 8; } }
  else if (style === 'dot') { let x = 2 + r() * 3; while (x < UW - 2) { segs.push([x, x]); x += 7 + r() * 4; } }
  else segs.push([1 + r() * 3, UW - 1 - r() * 4]);
  let body = '';
  segs.forEach(([a, b], i) => {
    const sr = rng(seed + i * 7919);
    if (a === b) { const [x, y] = pt(a); body += `<ellipse cx="${f2(x)}" cy="${f2(y)}" rx="${f2(weight * (0.55 + sr() * 0.35))}" ry="${f2(weight * (0.5 + sr() * 0.3))}" fill="${color}" fill-opacity="${f2(alpha * (0.6 + sr() * 0.4))}"/>`; return; }
    const step = style === 'dash' ? 3 : 8, pts = [];
    for (let x = a; x < b; x += step) pts.push(pt(x));
    pts.push(pt(b));
    const st = penStroke(pts, sr, weight, { freq: (b - a) / 90 }), id = `u${i}`;
    body += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f2(a)}" y1="0" x2="${f2(b)}" y2="0">${inkStops(sr, color, alpha)}${inkStops(sr, color, alpha)}</linearGradient><path d="${st.d}" fill="url(#${id})"/>`;
  });
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${UW}' height='${UH}' viewBox='0 0 ${UW} ${UH}' preserveAspectRatio='none'>${body.replace(/"/g, "'")}</svg>`;
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  lines.set(key, url);
  return url;
}

let palette = null;
const LOOK = { contradicted: 'pencil', conflicting: 'pencil', insufficient: 'ochre', needs_review: 'ochre', stale: 'slate', supported: 'graphite', decided: 'green' };
const STYLE = { ochre: 'dash', slate: 'dot' };
/** Reads the theme's colours once. */
export function installUnderlines() {
  const css = getComputedStyle(document.documentElement);
  palette = Object.fromEntries(['pencil', 'ochre', 'slate', 'graphite', 'green', 'ink'].map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));
}
/** The underline variables for one statement: base, faded, active, quiet and focus, all from the same hand. */
export function underlineVars(status, n) {
  if (!palette) installUnderlines();
  const k = LOOK[status] || 'pencil', c = palette[k], s = hash(`${status}|${n}|${salt}`), sty = STYLE[k] || '';
  const quiet = k === 'graphite' || k === 'green';
  return [
    `--ub:${underline(s, c, quiet ? 1.05 : 1.35, quiet ? 0.45 : 1, sty)}`,
    `--uf:${underline(s, c, 1.35, 0.3, sty)}`,
    `--ua:${underline(s, c, 2.05, 1, sty)}`,
    `--uk:${underline(s, palette.ink, 2.05, 1, '')}`,
  ].join(';');
}

/** Margin marks that would land on the same line move to the statement's next line when it has one, as an editor
 *  would; a statement that ends on that line gets its mark set beside the other one instead. */
export function placeMarks(doc) {
  const tks = [...doc.querySelectorAll('.claim .tk')];
  tks.forEach((t) => { t.style.transform = ''; });
  if (!tks.length || getComputedStyle(tks[0]).position !== 'absolute') return;
  const lh = parseFloat(getComputedStyle(doc.querySelector('.doc-body p') || doc).lineHeight) || 32;
  let row = -Infinity, beside = 0;
  for (const t of tks) {
    if (!t.offsetParent) continue;   // hidden (agreed statements while showing exceptions only)
    const top = t.getBoundingClientRect().top;
    if (top >= row + lh * 0.8) { row = top; beside = 0; continue; }
    const lines = [...t.parentElement.querySelector('.tx').getClientRects()].map((r) => r.top);
    const next = lines.find((y) => y > top + lh * 0.5);
    if (next !== undefined) { const dy = next - lines[0]; t.style.transform = `translateY(${dy}px)`; row = top + dy; beside = 0; }
    else { beside += 1; t.style.transform = `translateX(${-beside * 54}px)`; }
  }
}
