// Deterministic post-processing. Nothing the model says about *where* evidence
// lives is trusted: every quote is located in the extracted source text here,
// and page numbers come from that search, never from the model.

const QUOTES = /[‘’‚‛′]/g;
const DQUOTES = /[“”„‟″]/g;
const DASHES = /[‐-―−]/g;

/** Normalise text for matching and keep a map back to original offsets. */
export function normalise(text) {
  const out = [];
  const map = [];
  let lastSpace = true;
  for (let i = 0; i < text.length; i++) {
    let ch = text[i]
      .replace(QUOTES, "'")
      .replace(DQUOTES, '"')
      .replace(DASHES, '-')
      .toLowerCase();
    if (/\s/.test(ch)) {
      if (lastSpace) continue;
      ch = ' ';
      lastSpace = true;
    } else lastSpace = false;
    out.push(ch);
    map.push(i);
  }
  while (out.length && out[out.length - 1] === ' ') { out.pop(); map.pop(); }
  return { text: out.join(''), map };
}

function stripEdges(s) {
  return s.trim().replace(/^[\s"'“”‘’.…-]+|[\s"'“”‘’…]+$/g, '').replace(/\.\.\.|…/g, '…');
}

/**
 * Find `needle` inside `haystack`, tolerant of whitespace, quote style, dash
 * style and case. Supports one ellipsis gap ("start … end"). Returns original
 * offsets or null.
 */
export function locate(haystack, needle) {
  if (!needle || !haystack) return null;
  const clean = stripEdges(needle);
  if (clean.length < 4) return null;
  const H = normalise(haystack);
  const parts = clean.split('…').map((p) => normalise(p).text.trim()).filter(Boolean);
  if (!parts.length) return null;
  let start = H.text.indexOf(parts[0]);
  if (start < 0) return null;
  let end = start + parts[0].length;
  for (const part of parts.slice(1)) {
    const next = H.text.indexOf(part, end);
    if (next < 0 || next - end > 400) return null;
    end = next + part.length;
  }
  return { start: H.map[start], end: H.map[end - 1] + 1 };
}

/** Locate a quote across a source's pages. */
export function locateInSource(source, quote) {
  for (let p = 0; p < source.pages.length; p++) {
    const hit = locate(source.pages[p], quote);
    if (hit) return { page: p + 1, ...hit, text: source.pages[p].slice(hit.start, hit.end) };
  }
  return null;
}

const VERDICTS = new Set(['supported', 'contradicted', 'insufficient', 'conflicting', 'needs_review']);
const NEEDS_EVIDENCE = new Set(['supported', 'contradicted', 'conflicting']);

/**
 * Turn the model's structured answer into assessments the UI can trust.
 * Returns { claims, checks } where `checks` reports what was verified.
 */
export function reconcile(raw, draft, sources) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const checks = { quotes: 0, quotesVerified: 0, spans: 0, spansLocated: 0, downgraded: 0 };
  const claims = [];
  const taken = [];

  for (const [i, c] of (raw?.claims ?? []).entries()) {
    let verdict = VERDICTS.has(c.verdict) ? c.verdict : 'needs_review';
    const notes = [];

    // 1. Where is the claim in the draft?
    checks.spans++;
    const span = locate(draft, c.draft_span);
    if (span) checks.spansLocated++;
    if (span && taken.some((t) => span.start < t.end && t.start < span.end)) continue; // overlapping duplicate
    if (span) taken.push(span);

    // 2. Does the quoted evidence actually exist?
    const evidence = [];
    for (const e of c.evidence ?? []) {
      const src = byId.get(e.source_id);
      checks.quotes++;
      const hit = src ? locateInSource(src, e.quote) : null;
      if (hit) checks.quotesVerified++;
      evidence.push({
        sourceId: src ? src.id : null,
        sourceName: src ? src.name : 'Unknown source',
        quote: hit ? hit.text : e.quote,
        stance: e.stance,
        verified: Boolean(hit),
        page: hit && src.pages.length > 1 ? hit.page : null,
        range: hit ? { page: hit.page, start: hit.start, end: hit.end } : null,
      });
    }
    const verified = evidence.filter((e) => e.verified);

    if (NEEDS_EVIDENCE.has(verdict) && verified.length === 0) {
      notes.push('The quoted evidence could not be found word-for-word in your sources, so this assessment was not accepted automatically.');
      verdict = 'needs_review';
      checks.downgraded++;
    }
    if (verdict === 'conflicting') {
      const distinct = new Set(verified.map((e) => `${e.sourceId}:${e.range.page}:${e.range.start}`));
      if (distinct.size < 2) {
        notes.push('Only one passage could be verified, so the disagreement between sources is unconfirmed.');
        verdict = 'needs_review';
        checks.downgraded++;
      }
    }

    // null = no suggestion; '' = suggest removing the statement.
    let suggestion = typeof c.suggestion === 'string' ? c.suggestion.trim() : null;
    if (verdict === 'supported' || verdict === 'conflicting' || !span) suggestion = null; // conflicts need a human choice

    claims.push({
      id: `c${i + 1}`,
      span: span ? { start: span.start, end: span.end, text: draft.slice(span.start, span.end) } : null,
      claim: String(c.claim ?? '').slice(0, 400),
      verdict,
      explanation: String(c.explanation ?? '').slice(0, 600),
      evidence,
      suggestion,
      options: verdict === 'conflicting' && span ? (c.resolutions ?? []).slice(0, 3).map(String) : [],
      nextStep: c.next_step ? String(c.next_step).slice(0, 300) : null,
      notes,
    });
  }
  claims.sort((a, b) => (a.span?.start ?? 1e9) - (b.span?.start ?? 1e9));
  return { claims, checks };
}
