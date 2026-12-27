// Word-level diff (LCS). Returns [{ type: 'same'|'del'|'ins', text }].
export function diffWords(a, b) {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/);
  const n = A.length, m = B.length;
  if (n * m > 4_000_000) return [{ type: 'del', text: a }, { type: 'ins', text: b }];
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  const push = (type, text) => { const l = out[out.length - 1]; if (l && l.type === type) l.text += text; else out.push({ type, text }); };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { push('same', A[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) push('del', A[i++]);
    else push('ins', B[j++]);
  }
  while (i < n) push('del', A[i++]);
  while (j < m) push('ins', B[j++]);
  return group(out);
}

// Fold changes separated only by whitespace or a single short word into one
// hunk, so a rewrite reads as one deleted phrase then one inserted phrase.
function group(parts) {
  const weak = (k) => {
    const p = parts[k];
    if (p.type !== 'same' || k === 0 || k === parts.length - 1) return false;
    const t = p.text.trim();
    return t === '' || (!/\s/.test(t) && t.length <= 3);
  };
  const out = [];
  let del = '', ins = '', open = false;
  const flush = () => {
    if (!open) return;
    if (del) out.push({ type: 'del', text: del });
    if (ins) out.push({ type: 'ins', text: ins });
    del = ins = ''; open = false;
  };
  parts.forEach((p, k) => {
    if (p.type === 'del') { del += p.text; open = true; }
    else if (p.type === 'ins') { ins += p.text; open = true; }
    else if (open && weak(k)) { del += p.text; ins += p.text; }
    else { flush(); out.push({ ...p }); }
  });
  flush();
  return out;
}
