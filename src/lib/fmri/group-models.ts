/**
 * Group-level models for the group analysis pages: designs on the real ds000228 maps (one-sample, two-sample,
 * regression on age, covariates and centring), a simulation of mixed-effects versus fixed-effects and ordinary
 * least squares summary statistics, region-of-interest summaries and a small multiverse of analysis choices.
 */
import { invert, rng } from './glm';
import { tCdf, tQuantile } from './stats';
import type { Adjacency } from './groupstats';
import type { Participant } from './realsurface';

/* ---------- Sampling ---------- */

/** n rows drawn without replacement (deterministic for a seed), returned in increasing order. */
export function subsample(rows: number[], n: number, seed: number): number[] {
  if (n >= rows.length) return rows.slice();
  const { rand } = rng(seed);
  const a = rows.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n).sort((x, y) => x - y);
}

/* ---------- Designs ---------- */

export interface Design {
  rows: number[];
  X: number[][];
  names: string[];
  /** Contrast of interest. */
  c: number[];
  /** What the contrast estimates, in words. */
  label: string;
}

export type CentreMode = 'none' | 'grand' | 'group';

/** Mean-centres a covariate: over everyone, within each group, or not at all. */
export function centre(x: number[], mode: CentreMode, group?: number[]): number[] {
  if (mode === 'none') return x.slice();
  if (mode === 'grand' || !group) {
    const m = x.reduce((s, v) => s + v, 0) / x.length;
    return x.map((v) => v - m);
  }
  const sums = new Map<number, [number, number]>();
  x.forEach((v, i) => {
    const s = sums.get(group[i]) ?? [0, 0];
    s[0] += v;
    s[1]++;
    sums.set(group[i], s);
  });
  return x.map((v, i) => {
    const [a, n] = sums.get(group[i])!;
    return v - a / n;
  });
}

/** Variance inflation factor of column j: 1 / (1 − R²) of that column regressed on the other columns. */
export function vif(X: number[][], j: number): number {
  const y = X.map((r) => r[j]);
  const Z = X.map((r) => r.filter((_, k) => k !== j));
  const p = Z[0].length;
  const ZtZ = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => Z.reduce((s, r) => s + r[a] * r[b], 0)));
  const inv = invert(ZtZ);
  if (!inv) return Infinity;
  const Zty = Array.from({ length: p }, (_, a) => Z.reduce((s, r, i) => s + r[a] * y[i], 0));
  const b = inv.map((row) => row.reduce((s, v, k) => s + v * Zty[k], 0));
  const my = y.reduce((s, v) => s + v, 0) / y.length;
  let sse = 0;
  let sst = 0;
  y.forEach((v, i) => {
    const f = Z[i].reduce((s, z, k) => s + z * b[k], 0);
    sse += (v - f) ** 2;
    sst += (v - my) ** 2;
  });
  if (sst === 0) return Infinity;
  const r2 = 1 - sse / sst;
  return r2 >= 1 - 1e-12 ? Infinity : 1 / (1 - r2);
}

/* ---------- Small-sample OLS on one outcome ---------- */

export interface ScalarFit {
  beta: number[];
  se: number[];
  t: number[];
  p: number[];
  df: number;
  fitted: number[];
}

/** OLS on a single outcome (one value per row of X): estimates, standard errors, t and two-sided p. */
export function olsScalar(X: number[][], y: number[]): ScalarFit {
  const n = X.length;
  const p = X[0].length;
  const XtX = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => X.reduce((s, r) => s + r[a] * r[b], 0)));
  const inv = invert(XtX);
  if (!inv) throw new Error('design matrix is rank deficient');
  const Xty = Array.from({ length: p }, (_, a) => X.reduce((s, r, i) => s + r[a] * y[i], 0));
  const beta = inv.map((row) => row.reduce((s, v, k) => s + v * Xty[k], 0));
  const fitted = X.map((r) => r.reduce((s, x, k) => s + x * beta[k], 0));
  const df = n - p;
  const s2 = y.reduce((s, v, i) => s + (v - fitted[i]) ** 2, 0) / df;
  const se = inv.map((row, a) => Math.sqrt(Math.max(s2 * row[a], 0)));
  const t = beta.map((b, a) => b / se[a]);
  const pv = t.map((x) => 2 * (1 - tCdf(Math.abs(x), df)));
  return { beta, se, t, p: pv, df, fitted };
}

/** Pearson correlation. */
export function pearson(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb || 1);
}

/** Column of one vertex: the value of every listed participant. */
export function vertexColumn(Y: ArrayLike<number>, nV: number, rows: number[], v: number): number[] {
  return rows.map((i) => Y[i * nV + v]);
}

/** Mean over a set of vertices for every listed participant (a region-of-interest summary). */
export function roiMeans(Y: ArrayLike<number>, nV: number, rows: number[], verts: number[]): number[] {
  return rows.map((i) => {
    let s = 0;
    for (const v of verts) s += Y[i * nV + v];
    return s / verts.length;
  });
}

/** Neighbour-averaging smoothing of every participant's map, `passes` times (as in the data preparation). */
export function smoothMaps(Y: ArrayLike<number>, nV: number, nSub: number, adj: Adjacency, passes: number): Float32Array {
  let cur = Float32Array.from(Y);
  for (let k = 0; k < passes; k++) {
    const next = new Float32Array(cur.length);
    for (let i = 0; i < nSub; i++) {
      const o = i * nV;
      for (let v = 0; v < nV; v++) {
        const nb = adj[v];
        let s = cur[o + v];
        for (let j = 0; j < nb.length; j++) s += cur[o + nb[j]];
        next[o + v] = s / (1 + nb.length);
      }
    }
    cur = next;
  }
  return cur;
}

/** Cohen's d map for a one-sample design: mean / SD at each vertex. */
export function cohensD(mean: ArrayLike<number>, sd: ArrayLike<number>): Float64Array {
  return Float64Array.from(mean, (m, v) => m / (sd[v] || 1));
}

/** Two-sided critical |t| for an uncorrected p threshold. */
export function tCrit(p: number, df: number): number {
  return tQuantile(1 - p / 2, df);
}

/* ---------- Mixed effects simulation ---------- */

export interface MixedSimParams {
  /** Participants. */
  n: number;
  /** True population mean effect. */
  mu: number;
  /** Between-participant SD of true effects. */
  sigmaB: number;
  /** Typical within-participant (first-level) standard error. */
  seW: number;
  /** Ratio of the largest to the smallest first-level standard error (≥ 1); log-uniformly spread. */
  hetero: number;
}

export interface MixedDataset {
  /** True participant effects, first-level estimates and their (known) standard errors. */
  b: number[];
  est: number[];
  se: number[];
}

export function simulateMixed(p: MixedSimParams, randn: () => number, rand: () => number): MixedDataset {
  const b: number[] = [];
  const est: number[] = [];
  const se: number[] = [];
  for (let i = 0; i < p.n; i++) {
    const bi = p.mu + p.sigmaB * randn();
    // Standard errors log-uniform between seW / √h and seW · √h.
    const s = p.seW * Math.exp((rand() - 0.5) * Math.log(Math.max(p.hetero, 1)));
    b.push(bi);
    se.push(s);
    est.push(bi + s * randn());
  }
  return { b, est, se };
}

export type MixedMethod = 'ols' | 'ffx' | 'mfx';
export const MIXED_LABELS: Record<MixedMethod, string> = {
  ols: 'OLS on summary statistics',
  ffx: 'Fixed effects',
  mfx: 'Mixed effects (weighted)',
};

export interface GroupEstimate {
  est: number;
  se: number;
  t: number;
  df: number;
  p: number;
  /** Estimated between-participant variance (mixed effects only). */
  tau2?: number;
}

/**
 * Group estimates from first-level estimates and standard errors.
 * OLS: mean and its standard error from the spread of the estimates (Holmes & Friston summary statistics).
 * Fixed effects: inverse-variance weighted mean using only the first-level variances, which ignores the
 * between-participant variance; inference is about these participants, with large degrees of freedom.
 * Mixed effects: weights 1 / (σᵢ² + τ²), with τ² estimated by restricted maximum likelihood (fixed-point iteration).
 */
export function groupEstimate(d: MixedDataset, method: MixedMethod): GroupEstimate {
  const n = d.est.length;
  if (method === 'ols') {
    const m = d.est.reduce((s, v) => s + v, 0) / n;
    const sd = Math.sqrt(d.est.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1));
    const se = sd / Math.sqrt(n);
    const t = m / se;
    return { est: m, se, t, df: n - 1, p: 2 * (1 - tCdf(Math.abs(t), n - 1)) };
  }
  const v = d.se.map((s) => s * s);
  if (method === 'ffx') {
    const w = v.map((x) => 1 / x);
    const sw = w.reduce((s, x) => s + x, 0);
    const m = w.reduce((s, x, i) => s + x * d.est[i], 0) / sw;
    const se = 1 / Math.sqrt(sw);
    const t = m / se;
    // Degrees of freedom of the pooled first-level fits: effectively large; use a normal reference.
    const df = 1e4;
    return { est: m, se, t, df, p: 2 * (1 - tCdf(Math.abs(t), df)) };
  }
  const tau2 = remlTau2(d.est, v);
  const w = v.map((x) => 1 / (x + tau2));
  const sw = w.reduce((s, x) => s + x, 0);
  const m = w.reduce((s, x, i) => s + x * d.est[i], 0) / sw;
  const se = 1 / Math.sqrt(sw);
  const t = m / se;
  return { est: m, se, t, df: n - 1, p: 2 * (1 - tCdf(Math.abs(t), n - 1)), tau2 };
}

/** REML estimate of the between-participant variance τ² given estimates y and known variances v (Viechtbauer 2005). */
export function remlTau2(y: number[], v: number[]): number {
  let tau2 = Math.max(0, variance(y) - v.reduce((s, x) => s + x, 0) / v.length);
  for (let it = 0; it < 200; it++) {
    const w = v.map((x) => 1 / (x + tau2));
    const sw = w.reduce((s, x) => s + x, 0);
    const mu = w.reduce((s, x, i) => s + x * y[i], 0) / sw;
    const sw2 = w.reduce((s, x) => s + x * x, 0);
    const num = w.reduce((s, x, i) => s + x * x * ((y[i] - mu) ** 2 - v[i]), 0);
    const next = Math.max(0, num / sw2 + 1 / sw);
    if (Math.abs(next - tau2) < 1e-10 * (1 + tau2)) return next;
    tau2 = next;
  }
  return tau2;
}

function variance(x: number[]): number {
  const m = x.reduce((s, v) => s + v, 0) / x.length;
  return x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1);
}

/** Rejection rate (p < alpha) of each method over many simulated datasets. */
export function mixedRates(p: MixedSimParams, reps: number, seed: number, alpha = 0.05): Record<MixedMethod, number> {
  const { rand, randn } = rng(seed);
  const hits: Record<MixedMethod, number> = { ols: 0, ffx: 0, mfx: 0 };
  for (let r = 0; r < reps; r++) {
    const d = simulateMixed(p, randn, rand);
    for (const m of ['ols', 'ffx', 'mfx'] as MixedMethod[]) if (groupEstimate(d, m).p < alpha) hits[m]++;
  }
  return { ols: hits.ols / reps, ffx: hits.ffx / reps, mfx: hits.mfx / reps };
}

/* ---------- Multiverse ---------- */

export interface Spec {
  roi: string;
  exclusion: 'none' | 'fd0.5' | 'fd0.3';
  covariate: boolean;
  children: 'all' | 'older' | 'younger';
  outliers: boolean;
}

export interface SpecResult extends Spec {
  /** Adults minus children difference (adjusted), its t and p, and group sizes. */
  diff: number;
  t: number;
  p: number;
  nAdult: number;
  nChild: number;
}

export const CHILD_LABELS: Record<Spec['children'], string> = {
  all: 'all children (3–12)',
  older: 'children 7–12',
  younger: 'children 3–5',
};
export const EXCLUSION_LABELS: Record<Spec['exclusion'], string> = {
  none: 'no exclusion',
  'fd0.5': 'mean FD > 0.5 mm',
  'fd0.3': 'mean FD > 0.3 mm',
};

/** Every combination of the listed choices. */
export function enumerateSpecs(rois: string[]): Spec[] {
  const out: Spec[] = [];
  for (const roi of rois)
    for (const exclusion of ['none', 'fd0.5', 'fd0.3'] as const)
      for (const covariate of [false, true])
        for (const children of ['all', 'older', 'younger'] as const)
          for (const outliers of [false, true]) out.push({ roi, exclusion, covariate, children, outliers });
  return out;
}

/**
 * One specification: adults versus children on a region mean (one value per participant, all 155 given), with
 * motion exclusion, an optional mean-FD covariate, a definition of the child group and optional removal of values
 * more than 3 SD from their group mean.
 */
export function runSpec(spec: Spec, values: number[], people: Participant[]): SpecResult {
  const keep: number[] = [];
  people.forEach((p, i) => {
    const fd = p.meanFd ?? 0;
    if (spec.exclusion === 'fd0.5' && fd > 0.5) return;
    if (spec.exclusion === 'fd0.3' && fd > 0.3) return;
    if (p.group === 'child') {
      if (spec.children === 'older' && p.age < 7) return;
      if (spec.children === 'younger' && p.age >= 6) return;
    }
    keep.push(i);
  });
  let rows = keep;
  if (spec.outliers) {
    const stats = (g: string) => {
      const v = rows.filter((i) => people[i].group === g).map((i) => values[i]);
      const m = v.reduce((s, x) => s + x, 0) / v.length;
      return [m, Math.sqrt(variance(v))];
    };
    const sa = stats('adult');
    const sc = stats('child');
    rows = rows.filter((i) => {
      const [m, s] = people[i].group === 'adult' ? sa : sc;
      return Math.abs(values[i] - m) <= 3 * s;
    });
  }
  const fds = rows.map((i) => people[i].meanFd ?? 0);
  const fdc = centre(fds, 'grand');
  const X = rows.map((i, k) =>
    spec.covariate ? [1, people[i].group === 'adult' ? 1 : 0, fdc[k]] : [1, people[i].group === 'adult' ? 1 : 0],
  );
  const f = olsScalar(
    X,
    rows.map((i) => values[i]),
  );
  return {
    ...spec,
    diff: f.beta[1],
    t: f.t[1],
    p: f.p[1],
    nAdult: rows.filter((i) => people[i].group === 'adult').length,
    nChild: rows.filter((i) => people[i].group === 'child').length,
  };
}
