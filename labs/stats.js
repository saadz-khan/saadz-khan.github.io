/* How much does a score out of n tell you?
   wilson      95% interval for a share of k out of n (Wilson, 1927)
   difference  95% interval for the gap between two shares, built from their Wilson intervals
               (Newcombe, 1998, method 10: independent samples, no continuity correction) */

const Z = 1.959964;

export function wilson(k, n, z = Z) {
  const p = k / n, z2 = z * z;
  const mid = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z / (1 + z2 / n)) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return { p, lo: Math.max(0, mid - half), hi: Math.min(1, mid + half) };
}

export function difference(k1, n1, k2, n2, z = Z) {
  const a = wilson(k1, n1, z), b = wilson(k2, n2, z), d = a.p - b.p;
  return {
    d,
    lo: d - Math.hypot(a.p - a.lo, b.hi - b.p),
    hi: d + Math.hypot(a.hi - a.p, b.p - b.lo),
  };
}
export const separated = (k1, n1, k2, n2) => { const { lo, hi } = difference(k1, n1, k2, n2); return lo > 0 || hi < 0; };

/* smallest n (per model) at which two rates would be told apart, if they stayed exactly as they are */
export function problemsNeeded(p1, p2, max = 1e6) {
  if (p1 === p2) return Infinity;
  let lo = 1, hi = max;
  if (!separated(p1 * hi, hi, p2 * hi, hi)) return Infinity;
  while (lo < hi) {
    const n = Math.floor((lo + hi) / 2);
    if (separated(p1 * n, n, p2 * n, n)) hi = n; else lo = n + 1;
  }
  return lo;
}

/* Two models on the same problems: only the problems where exactly one of them succeeded carry news.
   Exact McNemar test: if neither is better, each such problem is a coin flip. Two-sided p-value. */
export function paired(onlyA, onlyB) {
  const n = onlyA + onlyB, k = Math.min(onlyA, onlyB);
  let term = 2 ** -n, sum = term;                       // P(0 heads), then P(1), P(2)...
  for (let i = 1; i <= k; i++) { term *= (n - i + 1) / i; sum += term; }
  return Math.min(1, 2 * sum);
}

/* how many shared problems until a paired gap is clear at 95%, if the rates held (normal approximation) */
export const pairedNeeded = (shareOnlyA, shareOnlyB, z = Z) =>
  Math.ceil((z * z * (shareOnlyA + shareOnlyB)) / (shareOnlyA - shareOnlyB) ** 2);
