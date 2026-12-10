/**
 * Group-level statistics on cortical maps, for the group analysis section: one-sample and general linear model
 * t maps, sign-flip and label permutation, clusters and threshold-free cluster enhancement (TFCE) on a mesh,
 * Bonferroni and false discovery rate. Data are participants × vertices matrices stored row by row
 * (Y[i * nV + v]); `adj` lists each vertex's neighbours on the mesh.
 */
import { invert } from './glm';
import { tCdf } from './stats';

export type Adjacency = Int32Array[];

/** Two-sided p value of a t statistic. */
export function tToP(t: number, df: number): number {
  return 2 * (1 - tCdf(Math.abs(t), df));
}

/** One-sample t at each vertex over the listed rows. */
export function oneSampleT(
  Y: ArrayLike<number>,
  nV: number,
  rows: number[],
): { mean: Float64Array; sd: Float64Array; t: Float64Array; df: number } {
  const n = rows.length;
  const mean = new Float64Array(nV);
  const ss = new Float64Array(nV);
  for (const i of rows) {
    const o = i * nV;
    for (let v = 0; v < nV; v++) {
      const y = Y[o + v];
      mean[v] += y;
      ss[v] += y * y;
    }
  }
  const sd = new Float64Array(nV);
  const t = new Float64Array(nV);
  for (let v = 0; v < nV; v++) {
    mean[v] /= n;
    const variance = Math.max((ss[v] - n * mean[v] * mean[v]) / (n - 1), 1e-20);
    sd[v] = Math.sqrt(variance);
    t[v] = mean[v] / (sd[v] / Math.sqrt(n));
  }
  return { mean, sd, t, df: n - 1 };
}

/** Welch-free two-sample t (pooled variance), group a minus group b. */
export function twoSampleT(
  Y: ArrayLike<number>,
  nV: number,
  a: number[],
  b: number[],
): { diff: Float64Array; t: Float64Array; df: number } {
  const A = oneSampleT(Y, nV, a);
  const B = oneSampleT(Y, nV, b);
  const na = a.length;
  const nb = b.length;
  const df = na + nb - 2;
  const diff = new Float64Array(nV);
  const t = new Float64Array(nV);
  for (let v = 0; v < nV; v++) {
    diff[v] = A.mean[v] - B.mean[v];
    const sp = ((na - 1) * A.sd[v] ** 2 + (nb - 1) * B.sd[v] ** 2) / df;
    t[v] = diff[v] / Math.sqrt(sp * (1 / na + 1 / nb));
  }
  return { diff, t, df };
}

export interface GroupFit {
  /** p × nV estimates, row by row. */
  beta: Float64Array;
  /** Contrast estimate, its t and the residual degrees of freedom. */
  con: Float64Array;
  t: Float64Array;
  df: number;
  /** Residual variance at each vertex. */
  sigma2: Float64Array;
}

/**
 * Ordinary least squares at every vertex: Y[rows] = X β + ε, with X given as one row per participant in `rows`
 * order. Returns β, the contrast c'β and its t.
 */
export function groupGlm(Y: ArrayLike<number>, nV: number, rows: number[], X: number[][], c: number[]): GroupFit {
  const n = rows.length;
  const p = X[0].length;
  const XtX = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => X.reduce((s, r) => s + r[a] * r[b], 0)));
  const inv = invert(XtX);
  if (!inv) throw new Error('design matrix is rank deficient');
  // Pseudo-inverse rows: P = (X'X)^-1 X', p × n.
  const P = Array.from({ length: p }, (_, a) => X.map((r) => r.reduce((s, x, b) => s + inv[a][b] * x, 0)));
  const beta = new Float64Array(p * nV);
  for (let k = 0; k < n; k++) {
    const o = rows[k] * nV;
    for (let a = 0; a < p; a++) {
      const w = P[a][k];
      if (w === 0) continue;
      const ob = a * nV;
      for (let v = 0; v < nV; v++) beta[ob + v] += w * Y[o + v];
    }
  }
  const sse = new Float64Array(nV);
  for (let k = 0; k < n; k++) {
    const o = rows[k] * nV;
    for (let v = 0; v < nV; v++) {
      let fit = 0;
      for (let a = 0; a < p; a++) fit += X[k][a] * beta[a * nV + v];
      const e = Y[o + v] - fit;
      sse[v] += e * e;
    }
  }
  const df = n - p;
  let cvc = 0;
  for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) cvc += c[a] * inv[a][b] * c[b];
  const con = new Float64Array(nV);
  const t = new Float64Array(nV);
  const sigma2 = new Float64Array(nV);
  for (let v = 0; v < nV; v++) {
    for (let a = 0; a < p; a++) con[v] += c[a] * beta[a * nV + v];
    sigma2[v] = sse[v] / df;
    t[v] = con[v] / Math.sqrt(Math.max(sigma2[v] * cvc, 1e-30));
  }
  return { beta, con, t, df, sigma2 };
}

/**
 * Null distribution by sign flipping for a one-sample test (valid when each participant's map is symmetric about
 * zero under the null). For each permutation, `summary` receives the t map and returns any numbers (for example
 * the maximum t and the largest cluster); the result holds one array per returned number.
 */
export function signFlipNull(
  Y: ArrayLike<number>,
  nV: number,
  rows: number[],
  nPerm: number,
  rand: () => number,
  summary: (t: Float64Array) => number[],
): number[][] {
  const n = rows.length;
  const ss = new Float64Array(nV);
  for (const i of rows) {
    const o = i * nV;
    for (let v = 0; v < nV; v++) ss[v] += Y[o + v] * Y[o + v];
  }
  const out: number[][] = [];
  const m = new Float64Array(nV);
  const t = new Float64Array(nV);
  for (let k = 0; k < nPerm; k++) {
    m.fill(0);
    for (const i of rows) {
      const s = rand() < 0.5 ? -1 : 1;
      const o = i * nV;
      for (let v = 0; v < nV; v++) m[v] += s * Y[o + v];
    }
    for (let v = 0; v < nV; v++) {
      const mu = m[v] / n;
      const variance = Math.max((ss[v] - n * mu * mu) / (n - 1), 1e-20);
      t[v] = mu / Math.sqrt(variance / n);
    }
    const r = summary(t);
    r.forEach((x, j) => (out[j] ??= []).push(x));
  }
  return out;
}

/** Fisher–Yates shuffle of a copy. */
export function shuffled<T>(a: readonly T[], rand: () => number): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Value at quantile q (0–1) of a sample, by sorting. */
export function quantile(x: ArrayLike<number>, q: number): number {
  const s = Float64Array.from(x).sort();
  if (!s.length) return NaN;
  const pos = Math.min(s.length - 1, Math.max(0, q * (s.length - 1)));
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

/** Permutation p value with the observed statistic counted among the permutations: (1 + #{null ≥ obs}) / (1 + n). */
export function permP(obs: number, nullDist: ArrayLike<number>): number {
  let c = 0;
  for (let i = 0; i < nullDist.length; i++) if (nullDist[i] >= obs) c++;
  return (1 + c) / (1 + nullDist.length);
}

export function maxOf(x: ArrayLike<number>): number {
  let m = -Infinity;
  for (let i = 0; i < x.length; i++) if (x[i] > m) m = x[i];
  return m;
}

export function maxAbs(x: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > m) m = Math.abs(x[i]);
  return m;
}

export interface Clusters {
  /** Cluster index of each vertex (−1 if below threshold). Clusters are numbered by decreasing size. */
  label: Int32Array;
  /** Number of vertices and summed area (mm²) of each cluster, and its peak statistic and vertex. */
  size: number[];
  area: number[];
  peak: number[];
  peakVertex: number[];
}

/** Connected sets of vertices with stat > thr (one-sided; pass −t for negative clusters). */
export function findClusters(stat: ArrayLike<number>, adj: Adjacency, thr: number, area?: ArrayLike<number>): Clusters {
  const nV = stat.length;
  const raw = new Int32Array(nV).fill(-1);
  const stack: number[] = [];
  const found: { verts: number[]; area: number; peak: number; peakVertex: number }[] = [];
  for (let s = 0; s < nV; s++) {
    if (raw[s] !== -1 || !(stat[s] > thr)) continue;
    const id = found.length;
    const c = { verts: [] as number[], area: 0, peak: -Infinity, peakVertex: s };
    raw[s] = id;
    stack.push(s);
    while (stack.length) {
      const v = stack.pop()!;
      c.verts.push(v);
      c.area += area ? area[v] : 1;
      if (stat[v] > c.peak) {
        c.peak = stat[v];
        c.peakVertex = v;
      }
      const nb = adj[v];
      for (let j = 0; j < nb.length; j++) {
        const u = nb[j];
        if (raw[u] === -1 && stat[u] > thr) {
          raw[u] = id;
          stack.push(u);
        }
      }
    }
    found.push(c);
  }
  found.sort((a, b) => b.verts.length - a.verts.length);
  const label = new Int32Array(nV).fill(-1);
  found.forEach((c, k) => c.verts.forEach((v) => (label[v] = k)));
  return {
    label,
    size: found.map((c) => c.verts.length),
    area: found.map((c) => c.area),
    peak: found.map((c) => c.peak),
    peakVertex: found.map((c) => c.peakVertex),
  };
}

/** Largest cluster extent (area if given, else vertex count) above thr; 0 if none. */
export function maxClusterExtent(stat: ArrayLike<number>, adj: Adjacency, thr: number, area?: ArrayLike<number>): number {
  const c = findClusters(stat, adj, thr, area);
  return c.area.length ? Math.max(...c.area) : 0;
}

/**
 * Threshold-free cluster enhancement (Smith & Nichols, 2009) of the positive part of a map:
 * TFCE(v) = Σ_h e(h)^E · h^H · dh over thresholds h up to the map maximum, where e(h) is the extent (area) of the
 * cluster containing v at threshold h. The defaults E = 1, H = 2 are the usual choice on cortical surfaces.
 */
export function tfce(
  stat: ArrayLike<number>,
  adj: Adjacency,
  area: ArrayLike<number>,
  opts: { E?: number; H?: number; steps?: number } = {},
): Float64Array {
  const E = opts.E ?? 1;
  const H = opts.H ?? 2;
  const steps = opts.steps ?? 50;
  const nV = stat.length;
  const out = new Float64Array(nV);
  const top = maxOf(stat);
  if (!(top > 0)) return out;
  const dh = top / steps;
  for (let k = 1; k <= steps; k++) {
    const h = k * dh;
    const c = findClusters(stat, adj, h - 1e-12, area);
    const w = c.area.map((a) => a ** E * h ** H * dh);
    for (let v = 0; v < nV; v++) if (c.label[v] >= 0) out[v] += w[c.label[v]];
  }
  return out;
}

/** Benjamini–Hochberg: the largest p threshold that controls the false discovery rate at q (0 if none survive). */
export function fdrThreshold(p: ArrayLike<number>, q: number): number {
  const s = Float64Array.from(p).sort();
  const m = s.length;
  let thr = 0;
  for (let k = 0; k < m; k++) if (s[k] <= ((k + 1) / m) * q) thr = s[k];
  return thr;
}

/** Benjamini–Hochberg adjusted p values (q values). */
export function fdrAdjust(p: ArrayLike<number>): Float64Array {
  const m = p.length;
  const idx = Array.from({ length: m }, (_, i) => i).sort((a, b) => p[a] - p[b]);
  const q = new Float64Array(m);
  let run = 1;
  for (let r = m - 1; r >= 0; r--) {
    const i = idx[r];
    run = Math.min(run, (p[i] * m) / (r + 1));
    q[i] = run;
  }
  return q;
}
