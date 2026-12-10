/**
 * Small GLM toolkit for the design and statistics demos: Nilearn-style regressors, cosine drift
 * and FIR bases, ordinary least squares, contrast efficiency, AR(1) noise and event sequences.
 * Design matrices are stored as arrays of columns.
 */
import { GLOVER_HRF, hrfValue, type HRFParams, type StimEvent } from './hrf';
import { gaussianNoise, seededRandom } from './image';

export type Column = Float64Array;

/* ---------- Regressors ---------- */

/**
 * Predicted BOLD response sampled at scan times t = 0, TR, 2TR, … (like Nilearn's compute_regressor):
 * the event boxcars are convolved on a fine grid with a unit-sum HRF, so a long block plateaus at 1.
 */
export function regressor(events: StimEvent[], tr: number, nScans: number, p: HRFParams = GLOVER_HRF, oversampling = 50): Column {
  const dt = tr / oversampling;
  const nFine = nScans * oversampling;
  const kLen = Math.round(32 / dt);
  const k = new Float64Array(kLen);
  let ks = 0;
  for (let i = 0; i < kLen; i++) {
    k[i] = hrfValue(i * dt, p);
    ks += k[i];
  }
  for (let i = 0; i < kLen; i++) k[i] /= ks;
  const u = new Float64Array(nFine);
  for (const e of events) {
    const a = e.amplitude ?? 1;
    const i0 = Math.round(e.onset / dt);
    const i1 = Math.max(i0 + 1, Math.round((e.onset + e.duration) / dt));
    for (let i = Math.max(0, i0); i < Math.min(nFine, i1); i++) u[i] += a;
  }
  const out = new Float64Array(nScans);
  for (let s = 0; s < nScans; s++) {
    const i = s * oversampling;
    let acc = 0;
    for (let j = 0; j < kLen && j <= i; j++) acc += k[j] * u[i - j];
    out[s] = acc;
  }
  return out;
}

/** Cosine drift basis as in Nilearn (high_pass in Hz, default 1/128), without the constant. */
export function cosineDrift(nScans: number, tr: number, highPass = 1 / 128): Column[] {
  const order = Math.floor(2 * nScans * highPass * tr);
  const norm = Math.sqrt(2 / nScans);
  const out: Column[] = [];
  for (let k = 1; k <= order; k++) {
    const c = new Float64Array(nScans);
    for (let i = 0; i < nScans; i++) c[i] = norm * Math.cos((Math.PI / nScans) * (i + 0.5) * k);
    out.push(c);
  }
  return out;
}

/** Finite impulse response basis: one column per delay (in scans) after each event onset. */
export function firBasis(onsets: number[], tr: number, nScans: number, nDelays: number): Column[] {
  return Array.from({ length: nDelays }, (_, d) => {
    const c = new Float64Array(nScans);
    for (const o of onsets) {
      const i = Math.floor(o / tr + 1e-9) + d;
      if (i >= 0 && i < nScans) c[i] += 1;
    }
    return c;
  });
}

export const constant = (n: number): Column => new Float64Array(n).fill(1);

/* ---------- Linear algebra ---------- */

export function gram(X: Column[]): number[][] {
  const p = X.length;
  const G = Array.from({ length: p }, () => new Array(p).fill(0));
  for (let a = 0; a < p; a++)
    for (let b = a; b < p; b++) {
      let s = 0;
      const xa = X[a];
      const xb = X[b];
      for (let i = 0; i < xa.length; i++) s += xa[i] * xb[i];
      G[a][b] = s;
      G[b][a] = s;
    }
  return G;
}

/** Inverse of a symmetric positive-definite matrix (Gauss–Jordan with partial pivoting). Returns null if singular. */
export function invert(A: number[][]): number[][] | null {
  const n = A.length;
  const M = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  const scale = Math.max(1e-300, ...A.map((r, i) => Math.abs(r[i])));
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-12 * scale) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c];
      if (f !== 0) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j];
    }
  }
  return M.map((row) => row.slice(n));
}

const quad = (c: number[], A: number[][]) => c.reduce((s, ci, i) => s + ci * A[i].reduce((t, aij, j) => t + aij * c[j], 0), 0);

/** Efficiency of contrast c: 1 / (cᵀ (XᵀX)⁻¹ c). Zero if the design is singular. */
export function efficiency(X: Column[], c: number[]): number {
  const inv = invert(gram(X));
  if (!inv) return 0;
  const v = quad(c, inv);
  return v > 0 ? 1 / v : 0;
}

/** Sum of efficiencies of several contrasts (e.g. each FIR delay), as used for estimation efficiency. */
export function efficiencyMany(X: Column[], cs: number[][]): number {
  const inv = invert(gram(X));
  if (!inv) return 0;
  const tr = cs.reduce((s, c) => s + quad(c, inv), 0);
  return tr > 0 ? cs.length / tr : 0;
}

export interface Fit {
  beta: number[];
  /** Residual variance with n − p degrees of freedom. */
  sigma2: number;
  df: number;
  inv: number[][];
}

/** Ordinary least squares. Pass `inv` (XᵀX)⁻¹ to reuse it across many fits. */
export function ols(X: Column[], y: ArrayLike<number>, inv?: number[][]): Fit {
  const p = X.length;
  const n = y.length;
  const I = inv ?? invert(gram(X));
  if (!I) throw new Error('singular design');
  const Xty = X.map((x) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += x[i] * y[i];
    return s;
  });
  const beta = I.map((row) => row.reduce((s, v, j) => s + v * Xty[j], 0));
  let rss = 0;
  for (let i = 0; i < n; i++) {
    let yh = 0;
    for (let j = 0; j < p; j++) yh += X[j][i] * beta[j];
    rss += (y[i] - yh) ** 2;
  }
  return { beta, sigma2: rss / (n - p), df: n - p, inv: I };
}

export function tStat(fit: Fit, c: number[]): number {
  const est = c.reduce((s, ci, i) => s + ci * fit.beta[i], 0);
  return est / Math.sqrt(fit.sigma2 * quad(c, fit.inv));
}

/* ---------- Noise ---------- */

/** AR(1) noise with lag-1 correlation rho and marginal standard deviation sigma. */
export function ar1Noise(n: number, rho: number, sigma: number, randn: () => number): Float64Array {
  const out = new Float64Array(n);
  const innov = sigma * Math.sqrt(1 - rho * rho);
  out[0] = sigma * randn();
  for (let i = 1; i < n; i++) out[i] = rho * out[i - 1] + innov * randn();
  return out;
}

export function rng(seed: number) {
  const rand = seededRandom(seed);
  return { rand, randn: gaussianNoise(rand) };
}

/* ---------- Event sequences ---------- */

export type JitterKind = 'fixed' | 'uniform' | 'exponential';

/**
 * Event onsets with a given mean stimulus-onset asynchrony (SOA, s). With jitter, SOAs vary
 * around the mean: uniformly between minSoa and 2·mean − minSoa, or as minSoa plus an
 * exponential, which has the most short intervals.
 */
export function eventOnsets(opts: { duration: number; meanSoa: number; minSoa: number; jitter: JitterKind; start?: number; rand: () => number }): number[] {
  const { duration, meanSoa, jitter, rand } = opts;
  const minSoa = Math.min(opts.minSoa, meanSoa);
  const out: number[] = [];
  let t = opts.start ?? 0;
  while (t < duration - 1e-9) {
    out.push(t);
    const soa =
      jitter === 'fixed' ? meanSoa
      : jitter === 'uniform' ? minSoa + rand() * 2 * (meanSoa - minSoa)
      : minSoa - (meanSoa - minSoa) * Math.log(1 - rand());
    t += soa;
  }
  return out;
}

/** Randomly assign events to conditions 0…k−1 in equal numbers (shuffled). */
export function assignConditions(n: number, k: number, rand: () => number): number[] {
  const labels = Array.from({ length: n }, (_, i) => i % k);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [labels[i], labels[j]] = [labels[j], labels[i]];
  }
  return labels;
}

/** Pearson correlation. */
export function corr(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i] / n;
    mb += b[i] / n;
  }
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
