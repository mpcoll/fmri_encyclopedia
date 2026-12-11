/**
 * Cluster-level inference on cortical maps for the cluster, TFCE, small-volume and comparison pages: fast
 * two-sample label permutation, two-sided cluster and TFCE summaries, a union-find TFCE that matches
 * groupstats.tfce exactly, smoothness-matched Gaussian Monte Carlo cluster thresholds (the pre-2016 AlphaSim
 * idea, on a mesh), regions of interest, and the error-rate bookkeeping of the corrections arena.
 */
import { normCdf, tQuantile } from './stats';
import { findClusters, fdrThreshold, maxOf, tToP, type Adjacency } from './groupstats';

/* ---------- small helpers ---------- */

/** Standard normal quantile (bisection on normCdf). */
export function zQuantile(p: number): number {
  let lo = -40;
  let hi = 40;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (normCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Two-sided t threshold for an uncorrected p (cluster-forming threshold). */
export function tThreshold(p: number, df: number): number {
  return tQuantile(1 - p / 2, df);
}

export function negate(x: ArrayLike<number>): Float64Array {
  return Float64Array.from(x, (v) => -v);
}

/* ---------- two-sample label permutation ---------- */

/**
 * Precomputed sums for fast two-sample t maps on any split of `rows` into groups of size nA and the rest:
 * only group A's rows need summing per permutation.
 */
export function twoSampleKit(Y: ArrayLike<number>, nV: number, rows: number[]) {
  const sum = new Float64Array(nV);
  const ss = new Float64Array(nV);
  for (const i of rows) {
    const o = i * nV;
    for (let v = 0; v < nV; v++) {
      const y = Y[o + v];
      sum[v] += y;
      ss[v] += y * y;
    }
  }
  const n = rows.length;
  const sA = new Float64Array(nV);
  const qA = new Float64Array(nV);
  /** t map (group A minus the others) for the rows listed in `a` (a subset of `rows`). */
  function t(a: number[], out = new Float64Array(nV)): Float64Array {
    sA.fill(0);
    qA.fill(0);
    for (const i of a) {
      const o = i * nV;
      for (let v = 0; v < nV; v++) {
        const y = Y[o + v];
        sA[v] += y;
        qA[v] += y * y;
      }
    }
    const na = a.length;
    const nb = n - na;
    const df = n - 2;
    const f = 1 / na + 1 / nb;
    for (let v = 0; v < nV; v++) {
      const ma = sA[v] / na;
      const mb = (sum[v] - sA[v]) / nb;
      const sse = qA[v] - na * ma * ma + (ss[v] - qA[v]) - nb * mb * mb;
      out[v] = (ma - mb) / Math.sqrt(Math.max(sse / df, 1e-20) * f);
    }
    return out;
  }
  return { t, df: n - 2, n };
}

/** A random subset of size k of `rows` (partial Fisher–Yates). */
export function sample(rows: readonly number[], k: number, rand: () => number): number[] {
  const b = rows.slice();
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rand() * (b.length - i));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b.slice(0, k);
}

/* ---------- cluster summaries ---------- */

/** Largest cluster extent (area) over both signs of a t map at |t| > thr. */
export function maxClusterTwoSided(t: ArrayLike<number>, adj: Adjacency, thr: number, area: ArrayLike<number>): number {
  return Math.max(largest(t, adj, thr, area, 1), largest(t, adj, thr, area, -1));
}

/** Largest cluster area of sign·t > thr. */
function largest(t: ArrayLike<number>, adj: Adjacency, thr: number, area: ArrayLike<number>, sign: number): number {
  const c = findClusters(sign === 1 ? t : negate(t), adj, thr, area);
  return c.area.length ? Math.max(...c.area) : 0;
}

/** Vertices that belong to clusters (either sign) whose area exceeds `extent`; +1 / −1 for the sign, 0 otherwise. */
export function significantClusters(t: ArrayLike<number>, adj: Adjacency, thr: number, area: ArrayLike<number>, extent: number): Int8Array {
  const out = new Int8Array(t.length);
  for (const sign of [1, -1]) {
    const c = findClusters(sign === 1 ? t : negate(t), adj, thr, area);
    for (let v = 0; v < t.length; v++) if (c.label[v] >= 0 && c.area[c.label[v]] > extent) out[v] = sign;
  }
  return out;
}

/* ---------- TFCE ---------- */

/**
 * TFCE of the positive part of a map, identical to groupstats.tfce (thresholds h = k·dh, k = 1…steps,
 * dh = max/steps, vertices with stat ≥ h, weight area^E·h^H·dh) but computed incrementally with union–find
 * as the threshold falls, which is several times faster and suits permutation loops.
 */
export function fastTfce(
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
  const order = Array.from({ length: nV }, (_, i) => i)
    .filter((v) => stat[v] >= dh - 1e-12)
    .sort((a, b) => stat[b] - stat[a]);
  const parent = new Int32Array(nV).fill(-1); // −1: not yet active
  const csize = new Float64Array(nV);
  const find = (v: number): number => {
    while (parent[v] !== v) {
      parent[v] = parent[parent[v]];
      v = parent[v];
    }
    return v;
  };
  const active: number[] = [];
  let next = 0;
  for (let k = steps; k >= 1; k--) {
    const h = k * dh;
    while (next < order.length && stat[order[next]] >= h - 1e-12) {
      const v = order[next++];
      parent[v] = v;
      csize[v] = area[v];
      active.push(v);
      const nb = adj[v];
      for (let j = 0; j < nb.length; j++) {
        const u = nb[j];
        if (parent[u] === -1) continue;
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
          parent[ru] = rv;
          csize[rv] += csize[ru];
        }
      }
    }
    const w = h ** H * dh;
    for (let i = 0; i < active.length; i++) {
      const v = active[i];
      out[v] += csize[find(v)] ** E * w;
    }
  }
  return out;
}

/** Signed TFCE: positive part enhanced from t, negative part from −t (negative values). */
export function tfceTwoSided(
  t: ArrayLike<number>,
  adj: Adjacency,
  area: ArrayLike<number>,
  opts: { E?: number; H?: number; steps?: number } = {},
): Float64Array {
  const pos = fastTfce(t, adj, area, opts);
  const neg = fastTfce(negate(t), adj, area, opts);
  return Float64Array.from(pos, (p, v) => (p >= neg[v] ? p : -neg[v]));
}

/* ---------- smoothness and Gaussian Monte Carlo ---------- */

/** One pass of neighbour averaging (each vertex becomes the mean of itself and its neighbours). */
export function smoothPass(x: ArrayLike<number>, adj: Adjacency): Float64Array {
  const out = new Float64Array(x.length);
  for (let v = 0; v < x.length; v++) {
    let s = x[v];
    const nb = adj[v];
    for (let j = 0; j < nb.length; j++) s += x[nb[j]];
    out[v] = s / (1 + nb.length);
  }
  return out;
}

/**
 * Mean correlation between neighbouring vertices, across maps: the smoothness of residual maps. `maps` holds
 * one residual map per participant (each vertex standardized across maps internally).
 */
export function neighbourCorrelation(maps: ArrayLike<number>[], adj: Adjacency): number {
  const n = maps.length;
  const nV = maps[0].length;
  const mean = new Float64Array(nV);
  const sd = new Float64Array(nV);
  for (const m of maps) for (let v = 0; v < nV; v++) mean[v] += m[v] / n;
  for (const m of maps) for (let v = 0; v < nV; v++) sd[v] += (m[v] - mean[v]) ** 2 / n;
  for (let v = 0; v < nV; v++) sd[v] = Math.sqrt(sd[v]) || 1;
  let s = 0;
  let c = 0;
  for (let v = 0; v < nV; v++) {
    for (const u of adj[v]) {
      if (u <= v) continue;
      let r = 0;
      for (const m of maps) r += ((m[v] - mean[v]) / sd[v]) * ((m[u] - mean[u]) / sd[u]);
      s += r / n;
      c++;
    }
  }
  return s / c;
}

/** White Gaussian noise smoothed with `passes` neighbour-averaging passes, rescaled to unit variance. */
export function gaussianField(nV: number, adj: Adjacency, passes: number, randn: () => number): Float64Array {
  let x: Float64Array = Float64Array.from({ length: nV }, () => randn());
  for (let k = 0; k < passes; k++) x = smoothPass(x, adj);
  let m = 0;
  for (let v = 0; v < nV; v++) m += x[v] / nV;
  let s = 0;
  for (let v = 0; v < nV; v++) s += (x[v] - m) ** 2 / nV;
  const sd = Math.sqrt(s) || 1;
  for (let v = 0; v < nV; v++) x[v] = (x[v] - m) / sd;
  return x;
}

/** Number of smoothing passes whose simulated neighbour correlation is closest to `rho` (0–maxPasses). */
export function matchPasses(
  rho: number,
  adj: Adjacency,
  randn: () => number,
  maxPasses = 24,
  nSim = 40,
): { passes: number; curve: number[] } {
  const nV = adj.length;
  const curve: number[] = [];
  for (let k = 0; k <= maxPasses; k++) {
    const maps = Array.from({ length: nSim }, () => gaussianField(nV, adj, k, randn));
    curve.push(neighbourCorrelation(maps, adj));
  }
  let best = 0;
  curve.forEach((r, k) => {
    if (Math.abs(r - rho) < Math.abs(curve[best] - rho)) best = k;
  });
  return { passes: best, curve };
}

/* ---------- regions of interest ---------- */

/** Compact vertices within `radius` mm (mid-thickness) of a point. */
export function sphereRoi(mid: Float32Array, cortex: Int32Array, centre: [number, number, number], radius: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < cortex.length; i++) {
    const f = cortex[i] * 3;
    if (Math.hypot(mid[f] - centre[0], mid[f + 1] - centre[1], mid[f + 2] - centre[2]) <= radius) out.push(i);
  }
  return out;
}

/** The mean of each participant's map over a region's vertices (for a single test on the region average). */
export function roiMeans(Y: ArrayLike<number>, nV: number, nSub: number, roi: number[]): Float64Array {
  const out = new Float64Array(nSub);
  for (let i = 0; i < nSub; i++) {
    let s = 0;
    for (const v of roi) s += Y[i * nV + v];
    out[i] = s / roi.length;
  }
  return out;
}

/** Maximum |t| over a subset of vertices. */
export function maxAbsIn(t: ArrayLike<number>, verts: number[]): number {
  let m = 0;
  for (const v of verts) m = Math.max(m, Math.abs(t[v]));
  return m;
}

/* ---------- corrections arena ---------- */

export type MethodKey = 'uncorrected' | 'bonferroni' | 'fdr' | 'maxt' | 'cluster01' | 'cluster001' | 'tfce';
export const METHODS: { key: MethodKey; label: string }[] = [
  { key: 'uncorrected', label: 'Uncorrected p < .001' },
  { key: 'bonferroni', label: 'Bonferroni' },
  { key: 'fdr', label: 'FDR q < .05' },
  { key: 'maxt', label: 'Permutation max-t' },
  { key: 'cluster01', label: 'Cluster, CDT p < .01' },
  { key: 'cluster001', label: 'Cluster, CDT p < .001' },
  { key: 'tfce', label: 'TFCE' },
];

/**
 * Runs every method on one two-sample analysis (group a against group b) with nPerm label permutations, and
 * returns, for each method, the vertices declared significant (Uint8Array masks, two-sided, α = .05).
 */
export function runAllMethods(
  Y: ArrayLike<number>,
  nV: number,
  a: number[],
  b: number[],
  adj: Adjacency,
  area: ArrayLike<number>,
  nPerm: number,
  rand: () => number,
  tfceSteps = 25,
): { t: Float64Array; sig: Record<MethodKey, Uint8Array>; thresholds: Record<string, number> } {
  const rows = a.concat(b);
  const kit = twoSampleKit(Y, nV, rows);
  const t = kit.t(a);
  const df = kit.df;
  const c01 = tThreshold(0.01, df);
  const c001 = tThreshold(0.001, df);
  const tf = (x: Float64Array) => tfceTwoSided(x, adj, area, { steps: tfceSteps });
  const maxT: number[] = [];
  const maxC01: number[] = [];
  const maxC001: number[] = [];
  const maxTf: number[] = [];
  const buf = new Float64Array(nV);
  for (let k = 0; k < nPerm; k++) {
    const pa = sample(rows, a.length, rand);
    const tp = kit.t(pa, buf);
    let m = 0;
    for (let v = 0; v < nV; v++) m = Math.max(m, Math.abs(tp[v]));
    maxT.push(m);
    maxC01.push(maxClusterTwoSided(tp, adj, c01, area));
    maxC001.push(maxClusterTwoSided(tp, adj, c001, area));
    const e = tf(tp);
    let me = 0;
    for (let v = 0; v < nV; v++) me = Math.max(me, Math.abs(e[v]));
    maxTf.push(me);
  }
  const q95 = (x: number[]) => {
    const s = x.slice().sort((p, q) => p - q);
    return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)];
  };
  const thrT = q95(maxT);
  const thrC01 = q95(maxC01);
  const thrC001 = q95(maxC001);
  const thrTf = q95(maxTf);
  const p = Float64Array.from(t, (x) => tToP(x, df));
  const fdrP = fdrThreshold(p, 0.05);
  const bonf = 0.05 / nV;
  const e = tf(t);
  const cl01 = significantClusters(t, adj, c01, area, thrC01);
  const cl001 = significantClusters(t, adj, c001, area, thrC001);
  const mk = (f: (v: number) => boolean) => Uint8Array.from({ length: nV }, (_, v) => (f(v) ? 1 : 0));
  return {
    t,
    sig: {
      uncorrected: mk((v) => p[v] < 0.001),
      bonferroni: mk((v) => p[v] < bonf),
      fdr: mk((v) => fdrP > 0 && p[v] <= fdrP),
      maxt: mk((v) => Math.abs(t[v]) > thrT),
      cluster01: mk((v) => cl01[v] !== 0),
      cluster001: mk((v) => cl001[v] !== 0),
      tfce: mk((v) => Math.abs(e[v]) > thrTf),
    },
    thresholds: { maxT: thrT, cluster01: thrC01, cluster001: thrC001, tfce: thrTf, fdrP, c01, c001 },
  };
}

/** Wilson 95% interval for a proportion k/n. */
export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
