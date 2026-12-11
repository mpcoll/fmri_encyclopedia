/**
 * Multiple comparisons: random relabelling of real participants (null data), Bonferroni and the effective
 * number of tests, two-dimensional Gaussian random fields with known smoothness and their Euler characteristic
 * (random field theory), label-permutation and sign-flip nulls, and a small simulation where the truth is known
 * for the false discovery rate.
 */
import { normCdf, tQuantile } from './stats';
import { tToP } from './groupstats';

/* ---------- Thresholds ---------- */

/** Two-sided t threshold for a per-test alpha. */
export function tThreshold(alpha: number, df: number): number {
  return tQuantile(1 - alpha / 2, df);
}

/** Probability of at least one false positive among m independent tests at per-test alpha. */
export function fwerIndependent(alpha: number, m: number): number {
  return 1 - Math.pow(1 - alpha, m);
}

/** Number of independent tests whose Bonferroni threshold equals a given two-sided t threshold. */
export function effectiveTests(tThr: number, df: number, alpha = 0.05): number {
  return alpha / tToP(tThr, df);
}

/** Standard normal quantile (bisection on the CDF). */
export function zQuantile(p: number): number {
  let lo = -10;
  let hi = 10;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (normCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ---------- Random relabelling of real participants ---------- */

/** Two disjoint random groups of size n drawn from `pool` (n ≤ pool.length / 2). */
export function randomSplit(pool: number[], n: number, rand: () => number): { a: number[]; b: number[] } {
  const p = pool.slice();
  for (let i = p.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return { a: p.slice(0, n), b: p.slice(n, 2 * n) };
}

/**
 * Label-permutation null for a two-sample t test (pooled variance): the participants in a ∪ b are reassigned at
 * random to groups of the original sizes. Sums over the whole pool are computed once, so each permutation costs
 * one pass over the smaller group. `summary` receives each permuted t map.
 */
export function labelPermNull(
  Y: ArrayLike<number>,
  nV: number,
  a: number[],
  b: number[],
  nPerm: number,
  rand: () => number,
  summary: (t: Float64Array) => number[],
): number[][] {
  const pool = a.concat(b);
  const N = pool.length;
  const k = Math.min(a.length, b.length);
  const small = a.length <= b.length; // the drawn group plays the role of a if a is the smaller one
  const S = new Float64Array(nV);
  const SS = new Float64Array(nV);
  for (const i of pool) {
    const o = i * nV;
    for (let v = 0; v < nV; v++) {
      S[v] += Y[o + v];
      SS[v] += Y[o + v] * Y[o + v];
    }
  }
  const sA = new Float64Array(nV);
  const ssA = new Float64Array(nV);
  const t = new Float64Array(nV);
  const out: number[][] = [];
  const idx = pool.slice();
  const df = N - 2;
  const nB = N - k;
  for (let p = 0; p < nPerm; p++) {
    // Partial Fisher–Yates: the first k entries are a random subset.
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(rand() * (N - i));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    sA.fill(0);
    ssA.fill(0);
    for (let i = 0; i < k; i++) {
      const o = idx[i] * nV;
      for (let v = 0; v < nV; v++) {
        const y = Y[o + v];
        sA[v] += y;
        ssA[v] += y * y;
      }
    }
    for (let v = 0; v < nV; v++) {
      const mA = sA[v] / k;
      const mB = (S[v] - sA[v]) / nB;
      const ssw = ssA[v] - k * mA * mA + (SS[v] - ssA[v]) - nB * mB * mB;
      const sp = Math.max(ssw / df, 1e-20);
      const d = small ? mA - mB : mB - mA;
      t[v] = d / Math.sqrt(sp * (1 / k + 1 / nB));
    }
    const r = summary(t);
    r.forEach((x, j) => (out[j] ??= []).push(x));
  }
  return out;
}

/** Paired differences Y2 − Y1 for the listed rows, as a new rows × nV matrix (row order as given). */
export function pairedDifferences(Y1: ArrayLike<number>, Y2: ArrayLike<number>, nV: number, rows: number[]): Float32Array {
  const out = new Float32Array(rows.length * nV);
  rows.forEach((i, k) => {
    const o = i * nV;
    for (let v = 0; v < nV; v++) out[k * nV + v] = Y2[o + v] - Y1[o + v];
  });
  return out;
}

/** Histogram counts of x over [lo, hi) in nBins bins (values outside are clamped into the end bins). */
export function histogram(x: ArrayLike<number>, lo: number, hi: number, nBins: number): number[] {
  const h = new Array(nBins).fill(0);
  for (let i = 0; i < x.length; i++) {
    const k = Math.min(nBins - 1, Math.max(0, Math.floor(((x[i] - lo) / (hi - lo)) * nBins)));
    h[k]++;
  }
  return h;
}

/* ---------- Gaussian random fields in two dimensions ---------- */

/** Gaussian kernel (normalized to sum 1) for a given FWHM in pixels. */
export function gaussKernel(fwhm: number): Float64Array {
  const sigma = fwhm / Math.sqrt(8 * Math.LN2);
  const r = Math.max(1, Math.ceil(3 * sigma));
  const k = new Float64Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return k;
}

/**
 * A stationary L × L Gaussian random field with unit variance and the given FWHM (pixels): white noise on a
 * padded grid, separable Gaussian smoothing, cropping and rescaling by the kernel's norm.
 */
export function smoothField(L: number, fwhm: number, randn: () => number): Float64Array {
  const k = gaussKernel(fwhm);
  const r = (k.length - 1) / 2;
  const P = L + 2 * r;
  const noise = new Float64Array(P * P);
  for (let i = 0; i < noise.length; i++) noise[i] = randn();
  // Rows: P × L.
  const tmp = new Float64Array(P * L);
  for (let i = 0; i < P; i++) {
    for (let j = 0; j < L; j++) {
      let s = 0;
      for (let q = 0; q < k.length; q++) s += k[q] * noise[i * P + j + q];
      tmp[i * L + j] = s;
    }
  }
  let norm = 0;
  for (let q = 0; q < k.length; q++) norm += k[q] * k[q];
  const out = new Float64Array(L * L);
  for (let i = 0; i < L; i++) {
    for (let j = 0; j < L; j++) {
      let s = 0;
      for (let q = 0; q < k.length; q++) s += k[q] * tmp[(i + q) * L + j];
      out[i * L + j] = s / norm; // variance of a separable smoothed field is (Σk²)²
    }
  }
  return out;
}

/**
 * Euler characteristic of the excursion set {x > u} of an L × L image, with pixels as closed squares:
 * χ = vertices − edges + faces (number of blobs minus number of holes).
 */
export function eulerCharacteristic(f: ArrayLike<number>, L: number, u: number): number {
  const on = (i: number, j: number) => i >= 0 && j >= 0 && i < L && j < L && f[i * L + j] > u;
  let F = 0;
  let E = 0;
  let V = 0;
  for (let i = 0; i < L; i++) for (let j = 0; j < L; j++) if (on(i, j)) F++;
  // Horizontal edges on grid line i (0..L) between columns j, j+1.
  for (let i = 0; i <= L; i++) for (let j = 0; j < L; j++) if (on(i - 1, j) || on(i, j)) E++;
  // Vertical edges on grid line j (0..L) between rows i, i+1.
  for (let j = 0; j <= L; j++) for (let i = 0; i < L; i++) if (on(i, j - 1) || on(i, j)) E++;
  for (let i = 0; i <= L; i++) for (let j = 0; j <= L; j++) if (on(i - 1, j - 1) || on(i - 1, j) || on(i, j - 1) || on(i, j)) V++;
  return V - E + F;
}

/** Resel counts of an L × L square for a field with the given FWHM: R0 = 1, R1 = half perimeter / FWHM, R2 = area / FWHM². */
export function resels2D(L: number, fwhm: number): [number, number, number] {
  return [1, (2 * L) / fwhm, (L / fwhm) ** 2];
}

/**
 * Expected Euler characteristic of the excursion set above u of a 2-D Gaussian field (Worsley et al., 1996):
 * E[χ] = R0 ρ0(u) + R1 ρ1(u) + R2 ρ2(u), with ρ0 = 1 − Φ(u), ρ1 = (4 ln 2)^½ e^(−u²/2) / (2π),
 * ρ2 = (4 ln 2) u e^(−u²/2) / (2π)^(3/2).
 */
export function expectedEC2D(u: number, L: number, fwhm: number): number {
  const [R0, R1, R2] = resels2D(L, fwhm);
  const e = Math.exp((-u * u) / 2);
  const rho0 = 1 - normCdf(u);
  const rho1 = (Math.sqrt(4 * Math.LN2) * e) / (2 * Math.PI);
  const rho2 = (4 * Math.LN2 * u * e) / Math.pow(2 * Math.PI, 1.5);
  return R0 * rho0 + R1 * rho1 + R2 * rho2;
}

/** One-sided random-field FWE threshold: the u (≥ 1) where E[χ] = alpha. */
export function rftThreshold(L: number, fwhm: number, alpha = 0.05): number {
  let lo = 1;
  let hi = 10;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (expectedEC2D(mid, L, fwhm) > alpha) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** One-sided Bonferroni z threshold for m tests. */
export function bonferroniZ(m: number, alpha = 0.05): number {
  return zQuantile(1 - alpha / m);
}

/* ---------- FDR simulation with a known truth ---------- */

export interface FdrSimResult {
  /** Mean false discovery proportion (0 when nothing is detected), family-wise error rate, mean power. */
  fdr: number;
  fwer: number;
  power: number;
  /** Mean number of detections per replication. */
  detections: number;
}

/**
 * m independent z tests, a fraction pi1 with true effect d (one-sided alternative z ~ N(d, 1), tested two-sided);
 * applies `decide` (p values → detected flags) in each replication.
 */
export function simulateErrorRates(
  m: number,
  pi1: number,
  d: number,
  reps: number,
  randn: () => number,
  decide: (p: Float64Array) => Uint8Array,
): FdrSimResult {
  const nTrue = Math.round(m * pi1);
  let fdp = 0;
  let anyFalse = 0;
  let pow = 0;
  let det = 0;
  const p = new Float64Array(m);
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i < m; i++) {
      const z = randn() + (i < nTrue ? d : 0);
      p[i] = 2 * (1 - normCdf(Math.abs(z)));
    }
    const hit = decide(p);
    let fp = 0;
    let tp = 0;
    for (let i = 0; i < m; i++) {
      if (!hit[i]) continue;
      if (i < nTrue) tp++;
      else fp++;
    }
    const R = fp + tp;
    det += R;
    fdp += R ? fp / R : 0;
    if (fp > 0) anyFalse++;
    pow += nTrue ? tp / nTrue : 0;
  }
  return { fdr: fdp / reps, fwer: anyFalse / reps, power: pow / reps, detections: det / reps };
}

/* ---------- Densities ---------- */

function lnGamma(x: number): number {
  // Lanczos approximation (g = 7, n = 9).
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Student t probability density with df degrees of freedom. */
export function tPdf(t: number, df: number): number {
  return Math.exp(lnGamma((df + 1) / 2) - lnGamma(df / 2) - 0.5 * Math.log(df * Math.PI) - ((df + 1) / 2) * Math.log(1 + (t * t) / df));
}

/**
 * Sign-flip null for a one-sample t over all n rows of a Float32Array (n × nV), as groupstats' signFlipNull but
 * faster: the flipped sum is the total minus twice the sum of the flipped rows, and Σ y² does not change.
 */
export function signFlipNullFast(
  D: Float32Array,
  n: number,
  nV: number,
  nPerm: number,
  rand: () => number,
  summary: (t: Float64Array) => number[],
): number[][] {
  const S = new Float64Array(nV);
  const SS = new Float64Array(nV);
  for (let i = 0; i < n; i++) {
    const o = i * nV;
    for (let v = 0; v < nV; v++) {
      const y = D[o + v];
      S[v] += y;
      SS[v] += y * y;
    }
  }
  const neg = new Float64Array(nV);
  const t = new Float64Array(nV);
  const out: number[][] = [];
  const sq = Math.sqrt(n);
  for (let k = 0; k < nPerm; k++) {
    neg.fill(0);
    for (let i = 0; i < n; i++) {
      if (rand() >= 0.5) continue;
      const o = i * nV;
      for (let v = 0; v < nV; v++) neg[v] += D[o + v];
    }
    for (let v = 0; v < nV; v++) {
      const mu = (S[v] - 2 * neg[v]) / n;
      const variance = Math.max((SS[v] - n * mu * mu) / (n - 1), 1e-20);
      t[v] = (mu * sq) / Math.sqrt(variance);
    }
    const r = summary(t);
    r.forEach((x, j) => (out[j] ??= []).push(x));
  }
  return out;
}
