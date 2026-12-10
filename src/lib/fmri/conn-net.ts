/**
 * Connectivity estimators, network measures, dynamic connectivity and connectome-based prediction for the
 * Connectivity section: covariance, correlation, partial correlation (sample, Ledoit–Wolf, graphical lasso),
 * tangent-space embedding, a Gaussian graphical-model simulation with known direct connections, sliding-window
 * correlation with phase-randomized surrogates, thresholded graphs and their metrics, and cross-validated
 * kernel ridge prediction. Matrices are number[][]; region series are arrays of Float64Array.
 */
import { invert, rng } from './glm';

export type Mat = number[][];

const zeros = (n: number, m = n): Mat => Array.from({ length: n }, () => new Array(m).fill(0));
const identity = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

/* ---------------------------------------------------------------- basic estimators */

/** Series centred and, if `scale`, divided by their SD (population). */
export function standardizeSeries(series: ArrayLike<number>[], scale = true): Float64Array[] {
  return series.map((x) => {
    const n = x.length;
    let m = 0;
    for (let t = 0; t < n; t++) m += x[t];
    m /= n;
    let v = 0;
    for (let t = 0; t < n; t++) v += (x[t] - m) ** 2;
    const k = scale && v > 0 ? 1 / Math.sqrt(v / n) : 1;
    return Float64Array.from(x as ArrayLike<number>, (a) => (a - m) * k);
  });
}

/** Maximum-likelihood covariance (divided by T) of the series. */
export function covariance(series: ArrayLike<number>[]): Mat {
  const z = standardizeSeries(series, false);
  const p = z.length;
  const T = z[0].length;
  const C = zeros(p);
  for (let i = 0; i < p; i++)
    for (let j = i; j < p; j++) {
      const a = z[i];
      const b = z[j];
      let s = 0;
      for (let t = 0; t < T; t++) s += a[t] * b[t];
      C[i][j] = C[j][i] = s / T;
    }
  return C;
}

export function covToCorr(C: Mat): Mat {
  const d = C.map((r, i) => Math.sqrt(r[i]) || 1);
  return C.map((r, i) => r.map((v, j) => (i === j ? 1 : v / (d[i] * d[j]))));
}

/** Pearson correlation matrix. */
export const correlation = (series: ArrayLike<number>[]): Mat => covToCorr(covariance(series));

/** Ledoit–Wolf shrinkage towards a scaled identity (as scikit-learn's LedoitWolf, on standardized series). */
export function ledoitWolf(series: ArrayLike<number>[]): { cov: Mat; shrinkage: number } {
  const X = standardizeSeries(series);
  const p = X.length;
  const n = X[0].length;
  const emp = covariance(X);
  let traceSum = 0;
  for (let i = 0; i < p; i++) traceSum += emp[i][i];
  const mu = traceSum / p;
  // beta_ = sum((X²)ᵀ X²) = Σ_t (Σ_i x_it²)²; delta_ = sum((XᵀX)²) / n²
  let beta_ = 0;
  for (let t = 0; t < n; t++) {
    let s2 = 0;
    for (let i = 0; i < p; i++) s2 += X[i][t] * X[i][t];
    beta_ += s2 * s2;
  }
  let delta_ = 0;
  for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) delta_ += (emp[i][j] * n) ** 2;
  delta_ /= n * n;
  let beta = (1 / (p * n)) * (beta_ / n - delta_);
  let delta = (delta_ - 2 * mu * traceSum + p * mu * mu) / p;
  beta = Math.min(beta, delta);
  const s = beta === 0 ? 0 : beta / delta;
  return { cov: emp.map((r, i) => r.map((v, j) => (1 - s) * v + (i === j ? s * mu : 0))), shrinkage: s };
}

/** Partial correlation from a precision matrix: −Θij / √(Θii Θjj), with 1 on the diagonal. */
export function precisionToPartial(P: Mat): Mat {
  return P.map((r, i) => r.map((v, j) => (i === j ? 1 : -v / Math.sqrt(P[i][i] * P[j][j]))));
}

/** Partial correlation by inverting a covariance matrix (null if singular). */
export function partialFromCov(C: Mat): Mat | null {
  const P = invert(C);
  return P ? precisionToPartial(P) : null;
}

/**
 * Graphical lasso (Friedman, Hastie & Tibshirani, 2008): sparse precision matrix maximizing
 * log det Θ − tr(SΘ) − λ‖Θ‖₁ (off-diagonal), by block coordinate descent on the covariance.
 */
export function graphicalLasso(S: Mat, lambda: number, maxIter = 30, tol = 1e-4): Mat {
  const p = S.length;
  const W = S.map((r, i) => r.map((v, j) => (i === j ? v + lambda : v)));
  const B: number[][] = Array.from({ length: p }, () => new Array(p - 1).fill(0));
  const soft = (x: number, l: number) => (x > l ? x - l : x < -l ? x + l : 0);
  for (let it = 0; it < maxIter; it++) {
    let change = 0;
    for (let j = 0; j < p; j++) {
      const idx = Array.from({ length: p }, (_, k) => k).filter((k) => k !== j);
      const beta = B[j];
      for (let sweep = 0; sweep < 100; sweep++) {
        let dmax = 0;
        for (let a = 0; a < p - 1; a++) {
          const ka = idx[a];
          let r = S[ka][j];
          for (let b = 0; b < p - 1; b++) if (b !== a) r -= W[ka][idx[b]] * beta[b];
          const nb = soft(r, lambda) / W[ka][ka];
          dmax = Math.max(dmax, Math.abs(nb - beta[a]));
          beta[a] = nb;
        }
        if (dmax < tol) break;
      }
      for (let a = 0; a < p - 1; a++) {
        let w = 0;
        for (let b = 0; b < p - 1; b++) w += W[idx[a]][idx[b]] * beta[b];
        change = Math.max(change, Math.abs(w - W[idx[a]][j]));
        W[idx[a]][j] = W[j][idx[a]] = w;
      }
    }
    if (change < tol) break;
  }
  // Precision from W and the regression coefficients.
  const P = zeros(p);
  for (let j = 0; j < p; j++) {
    const idx = Array.from({ length: p }, (_, k) => k).filter((k) => k !== j);
    let wb = 0;
    for (let a = 0; a < p - 1; a++) wb += W[idx[a]][j] * B[j][a];
    const t22 = 1 / Math.max(1e-12, W[j][j] - wb);
    P[j][j] = t22;
    for (let a = 0; a < p - 1; a++) P[idx[a]][j] = -B[j][a] * t22;
  }
  return P.map((r, i) => r.map((v, j) => (v + P[j][i]) / 2));
}

/* ---------------------------------------------------------------- symmetric matrix functions */

/**
 * Eigen-decomposition of a symmetric matrix: Householder reduction to tridiagonal form, then the implicit
 * QL algorithm (as in Numerical Recipes' tred2/tqli). vectors[i][k] is component i of eigenvector k;
 * eigenvalues are sorted in descending order.
 */
export function eigSym(A: Mat): { values: number[]; vectors: Mat } {
  const n = A.length;
  const a = A.map((r) => Float64Array.from(r));
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  // tred2
  for (let i = n - 1; i > 0; i--) {
    const l = i - 1;
    let h = 0;
    if (l > 0) {
      let scale = 0;
      for (let k = 0; k <= l; k++) scale += Math.abs(a[i][k]);
      if (scale === 0) e[i] = a[i][l];
      else {
        for (let k = 0; k <= l; k++) {
          a[i][k] /= scale;
          h += a[i][k] * a[i][k];
        }
        let f = a[i][l];
        const g = f >= 0 ? -Math.sqrt(h) : Math.sqrt(h);
        e[i] = scale * g;
        h -= f * g;
        a[i][l] = f - g;
        f = 0;
        for (let j = 0; j <= l; j++) {
          a[j][i] = a[i][j] / h;
          let gg = 0;
          for (let k = 0; k <= j; k++) gg += a[j][k] * a[i][k];
          for (let k = j + 1; k <= l; k++) gg += a[k][j] * a[i][k];
          e[j] = gg / h;
          f += e[j] * a[i][j];
        }
        const hh = f / (h + h);
        for (let j = 0; j <= l; j++) {
          const ff = a[i][j];
          const gg = (e[j] -= hh * ff);
          for (let k = 0; k <= j; k++) a[j][k] -= ff * e[k] + gg * a[i][k];
        }
      }
    } else e[i] = a[i][l];
    d[i] = h;
  }
  d[0] = 0;
  e[0] = 0;
  for (let i = 0; i < n; i++) {
    const l = i - 1;
    if (d[i]) {
      for (let j = 0; j <= l; j++) {
        let g = 0;
        for (let k = 0; k <= l; k++) g += a[i][k] * a[k][j];
        for (let k = 0; k <= l; k++) a[k][j] -= g * a[k][i];
      }
    }
    d[i] = a[i][i];
    a[i][i] = 1;
    for (let j = 0; j <= l; j++) a[j][i] = a[i][j] = 0;
  }
  // tqli
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  for (let l = 0; l < n; l++) {
    let iter = 0;
    let m: number;
    do {
      for (m = l; m < n - 1; m++) {
        const dd = Math.abs(d[m]) + Math.abs(d[m + 1]);
        if (Math.abs(e[m]) <= 1e-15 * dd) break;
      }
      if (m !== l) {
        if (iter++ > 60) break;
        let g = (d[l + 1] - d[l]) / (2 * e[l]);
        let r = Math.hypot(g, 1);
        g = d[m] - d[l] + e[l] / (g + (g >= 0 ? Math.abs(r) : -Math.abs(r)));
        let s = 1;
        let c = 1;
        let p = 0;
        let i: number;
        for (i = m - 1; i >= l; i--) {
          let f = s * e[i];
          const b = c * e[i];
          r = Math.hypot(f, g);
          e[i + 1] = r;
          if (r === 0) {
            d[i + 1] -= p;
            e[m] = 0;
            break;
          }
          s = f / r;
          c = g / r;
          g = d[i + 1] - p;
          r = (d[i] - g) * s + 2 * c * b;
          p = s * r;
          d[i + 1] = g + p;
          g = c * r - b;
          for (let k = 0; k < n; k++) {
            f = a[k][i + 1];
            a[k][i + 1] = s * a[k][i] + c * f;
            a[k][i] = c * a[k][i] - s * f;
          }
        }
        if (r === 0 && i >= l) continue;
        d[l] -= p;
        e[l] = g;
        e[m] = 0;
      }
    } while (m !== l);
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => d[j] - d[i]);
  return { values: order.map((i) => d[i]), vectors: Array.from({ length: n }, (_, r) => order.map((i) => a[r][i])) };
}

/** f(A) = V f(Λ) Vᵀ for a symmetric matrix. */
export function symFunction(A: Mat, f: (x: number) => number, eig = eigSym(A)): Mat {
  const n = A.length;
  const fl = eig.values.map(f);
  const V = eig.vectors;
  const out = zeros(n);
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += V[i][k] * fl[k] * V[j][k];
      out[i][j] = out[j][i] = s;
    }
  return out;
}

export function matMul(A: Mat, B: Mat): Mat {
  const n = A.length;
  const m = B[0].length;
  const K = B.length;
  const out = zeros(n, m);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < K; k++) {
      const a = A[i][k];
      if (a === 0) continue;
      const bk = B[k];
      const oi = out[i];
      for (let j = 0; j < m; j++) oi[j] += a * bk[j];
    }
  return out;
}

const floorEig = (x: number) => Math.max(x, 1e-10);

/** Geometric (affine-invariant Riemannian) mean of SPD matrices, as Nilearn's tangent embedding uses. */
export function geometricMean(mats: Mat[], maxIter = 10, tol = 1e-7): Mat {
  const n = mats[0].length;
  let G = zeros(n);
  for (const M of mats) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) G[i][j] += M[i][j] / mats.length;
  for (let it = 0; it < maxIter; it++) {
    const e = eigSym(G);
    const isq = symFunction(G, (x) => 1 / Math.sqrt(floorEig(x)), e);
    const sq = symFunction(G, (x) => Math.sqrt(floorEig(x)), e);
    const L = zeros(n);
    for (const M of mats) {
      const lw = symFunction(matMul(matMul(isq, M), isq), (x) => Math.log(floorEig(x)));
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) L[i][j] += lw[i][j] / mats.length;
    }
    let norm = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) norm += L[i][j] ** 2;
    G = matMul(matMul(sq, symFunction(L, Math.exp)), sq);
    if (Math.sqrt(norm) < tol) break;
  }
  return G;
}

/** Log-Euclidean mean expm(mean logm(Cᵢ)): a one-pass approximation of the geometric mean. */
export function logEuclideanMean(mats: Mat[]): Mat {
  const n = mats[0].length;
  const L = zeros(n);
  for (const M of mats) {
    const lm = symFunction(M, (x) => Math.log(floorEig(x)));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) L[i][j] += lm[i][j] / mats.length;
  }
  return symFunction(L, Math.exp);
}

/** Tangent-space embedding: logm(G^-½ C G^-½) for each matrix, around the reference G. */
export function tangentEmbed(mats: Mat[], ref: Mat): Mat[] {
  const isq = symFunction(ref, (x) => 1 / Math.sqrt(floorEig(x)));
  return mats.map((M) => symFunction(matMul(matMul(isq, M), isq), (x) => Math.log(floorEig(x))));
}

/** Upper triangle (i < j) of a matrix as a vector, in the same order as RealGroup.edges. */
export function upper(M: Mat): number[] {
  const out: number[] = [];
  for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) out.push(M[i][j]);
  return out;
}

export const fisherZ = (r: number) => Math.atanh(Math.max(-0.999999, Math.min(0.999999, r)));

/* ---------------------------------------------------------------- simulated network */

export interface SimNetwork {
  /** Number of nodes. */
  p: number;
  /** True precision matrix: non-zero off-diagonal entries are the direct connections. */
  precision: Mat;
  /** True covariance (inverse of the precision). */
  cov: Mat;
  /** 1 for a direct connection, 0 otherwise. */
  direct: Mat;
  /** Shortest path length between nodes in the true graph (1 = direct). */
  hops: Mat;
  module: number[];
}

/**
 * A 20-node Gaussian graphical model: four modules of five nodes, each a chain with one extra link, and
 * three links between modules. Every direct connection has partial correlation 0.3; nodes two steps apart
 * are correlated through their common neighbour but conditionally independent.
 */
export function simNetwork(): SimNetwork {
  const p = 20;
  const module = Array.from({ length: p }, (_, i) => Math.floor(i / 5));
  const edges: [number, number][] = [];
  for (let m = 0; m < 4; m++) {
    const b = 5 * m;
    for (let k = 0; k < 4; k++) edges.push([b + k, b + k + 1]);
    edges.push([b, b + 2]);
  }
  edges.push([4, 5], [9, 10], [14, 15]);
  const direct = zeros(p);
  const P = identity(p).map((r) => r.map((v) => v * 1.5));
  for (const [i, j] of edges) {
    direct[i][j] = direct[j][i] = 1;
    P[i][j] = P[j][i] = -0.45;
  }
  const cov = invert(P)!;
  // Hop distance by BFS.
  const hops = zeros(p).map((r) => r.map(() => Infinity));
  for (let s = 0; s < p; s++) {
    hops[s][s] = 0;
    const q = [s];
    while (q.length) {
      const u = q.shift()!;
      for (let v = 0; v < p; v++)
        if (direct[u][v] && hops[s][v] === Infinity) {
          hops[s][v] = hops[s][u] + 1;
          q.push(v);
        }
    }
  }
  return { p, precision: P, cov, direct, hops, module };
}

/** Cholesky factor L (lower) with A = L Lᵀ. */
export function cholesky(A: Mat): Mat {
  const n = A.length;
  const L = zeros(n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j];
    }
  return L;
}

/**
 * Samples T volumes from the network: each volume has the true covariance, with AR(1) temporal smoothness
 * (ρ = 0.6, as slow BOLD fluctuations), plus independent measurement noise of the given SD per node.
 */
export function simSeries(net: SimNetwork, T: number, noiseSd: number, seed: number): Float64Array[] {
  const { randn } = rng(seed);
  const L = cholesky(net.cov);
  const rho = 0.6;
  const k = Math.sqrt(1 - rho * rho);
  const out = Array.from({ length: net.p }, () => new Float64Array(T));
  const prev = new Array(net.p).fill(0);
  for (let t = -20; t < T; t++) {
    const z = Array.from({ length: net.p }, () => randn());
    for (let i = 0; i < net.p; i++) {
      let e = 0;
      for (let j = 0; j <= i; j++) e += L[i][j] * z[j];
      prev[i] = rho * prev[i] + k * e;
    }
    if (t >= 0) for (let i = 0; i < net.p; i++) out[i][t] = prev[i] + noiseSd * Math.sqrt(net.cov[i][i]) * randn();
  }
  return out;
}

/** Area under the ROC curve for scores of positives vs negatives (ties count half). */
export function auc(scores: number[], labels: boolean[]): number {
  const pos = scores.filter((_, i) => labels[i]);
  const neg = scores.filter((_, i) => !labels[i]);
  if (!pos.length || !neg.length) return NaN;
  let s = 0;
  for (const a of pos) for (const b of neg) s += a > b ? 1 : a === b ? 0.5 : 0;
  return s / (pos.length * neg.length);
}

/* ---------------------------------------------------------------- dynamic connectivity */

/** Pearson correlation in sliding windows of `win` volumes, stepping by `step`. */
export function slidingCorr(a: ArrayLike<number>, b: ArrayLike<number>, win: number, step = 1): number[] {
  const out: number[] = [];
  for (let s = 0; s + win <= a.length; s += step) {
    let ma = 0;
    let mb = 0;
    for (let t = s; t < s + win; t++) {
      ma += a[t];
      mb += b[t];
    }
    ma /= win;
    mb /= win;
    let sab = 0;
    let saa = 0;
    let sbb = 0;
    for (let t = s; t < s + win; t++) {
      const x = a[t] - ma;
      const y = b[t] - mb;
      sab += x * y;
      saa += x * x;
      sbb += y * y;
    }
    out.push(saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0);
  }
  return out;
}

/**
 * Multivariate phase randomization (Prichard & Theiler, 1994): the same random phase is added to every
 * series at each frequency, which keeps each series' power spectrum and all cross-spectra (hence the static
 * correlations) while destroying any change of coupling over time. A stationary null for dynamic FC.
 */
export function phaseRandomize(series: ArrayLike<number>[], seed: number): Float64Array[] {
  const n = series[0].length;
  const { rand } = rng(seed);
  const half = Math.floor((n - 1) / 2);
  const phases = Array.from({ length: half }, () => 2 * Math.PI * rand());
  const cosT: number[][] = [];
  const sinT: number[][] = [];
  for (let k = 1; k <= half; k++) {
    cosT.push(Array.from({ length: n }, (_, t) => Math.cos((2 * Math.PI * k * t) / n)));
    sinT.push(Array.from({ length: n }, (_, t) => Math.sin((2 * Math.PI * k * t) / n)));
  }
  return series.map((x) => {
    let m = 0;
    for (let t = 0; t < n; t++) m += x[t];
    m /= n;
    const out = new Float64Array(n).fill(m);
    for (let k = 1; k <= half; k++) {
      let re = 0;
      let im = 0;
      const c = cosT[k - 1];
      const s = sinT[k - 1];
      for (let t = 0; t < n; t++) {
        re += (x[t] - m) * c[t];
        im -= (x[t] - m) * s[t];
      }
      const amp = Math.hypot(re, im);
      const ph = Math.atan2(im, re) + phases[k - 1];
      const ar = (2 / n) * amp * Math.cos(ph);
      const ai = (2 / n) * amp * Math.sin(ph);
      for (let t = 0; t < n; t++) out[t] += ar * c[t] - ai * s[t];
    }
    if (n % 2 === 0) {
      // Nyquist component keeps its (real) value.
      let re = 0;
      for (let t = 0; t < n; t++) re += (x[t] - m) * (t % 2 ? -1 : 1);
      for (let t = 0; t < n; t++) out[t] += (re / n) * (t % 2 ? -1 : 1);
    }
    return out;
  });
}

export function sd(a: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) m += a[i];
  m /= a.length;
  let v = 0;
  for (let i = 0; i < a.length; i++) v += (a[i] - m) ** 2;
  return Math.sqrt(v / Math.max(1, a.length - 1));
}

/* ---------------------------------------------------------------- graphs */

/** Keeps the strongest `density` fraction of positive off-diagonal weights (proportional threshold). */
export function thresholdDensity(W: Mat, density: number): Mat {
  const n = W.length;
  const vals: number[] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) vals.push(W[i][j]);
  const k = Math.max(0, Math.min(vals.length, Math.round(density * vals.length)));
  const sorted = [...vals].sort((a, b) => b - a);
  const cut = k > 0 ? sorted[k - 1] : Infinity;
  let kept = 0;
  const out = zeros(n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (W[i][j] >= cut && W[i][j] > 0 && kept < k) {
        out[i][j] = out[j][i] = W[i][j];
        kept++;
      }
  return out;
}

/** Keeps weights above an absolute threshold. */
export function thresholdAbsolute(W: Mat, thr: number): Mat {
  return W.map((r, i) => r.map((v, j) => (i !== j && v > thr ? v : 0)));
}

export const binarize = (W: Mat): Mat => W.map((r) => r.map((v) => (v > 0 ? 1 : 0)));

export function density(W: Mat): number {
  const n = W.length;
  let k = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (W[i][j] > 0) k++;
  return k / ((n * (n - 1)) / 2);
}

/** Node strength (degree for a binary graph). */
export const strength = (W: Mat): number[] => W.map((r, i) => r.reduce((s, v, j) => s + (i === j ? 0 : v), 0));

/**
 * Clustering coefficient per node: the fraction of a node's neighbour pairs that are connected (binary), or
 * Onnela's weighted generalization with weights normalized by the maximum (as the Brain Connectivity Toolbox).
 */
export function clustering(W: Mat): number[] {
  const n = W.length;
  let wmax = 0;
  for (const r of W) for (const v of r) wmax = Math.max(wmax, v);
  const c = W.map((r) => r.map((v) => (wmax > 0 ? Math.cbrt(v / wmax) : 0)));
  return W.map((_, i) => {
    let k = 0;
    for (let j = 0; j < n; j++) if (j !== i && W[i][j] > 0) k++;
    if (k < 2) return 0;
    let tri = 0;
    for (let j = 0; j < n; j++) for (let h = 0; h < n; h++) if (j !== i && h !== i && j !== h) tri += c[i][j] * c[j][h] * c[h][i];
    return tri / (k * (k - 1));
  });
}

/** All-pairs shortest path lengths (Floyd–Warshall); edge length = 1 (binary) or 1/weight (weighted). */
export function shortestPaths(W: Mat, weighted: boolean): Mat {
  const n = W.length;
  const D = W.map((r, i) => r.map((v, j) => (i === j ? 0 : v > 0 ? (weighted ? 1 / v : 1) : Infinity)));
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++) {
      const dik = D[i][k];
      if (dik === Infinity) continue;
      for (let j = 0; j < n; j++) {
        const v = dik + D[k][j];
        if (v < D[i][j]) D[i][j] = v;
      }
    }
  return D;
}

/** Characteristic path length (mean over connected pairs) and global efficiency (mean inverse distance). */
export function pathMeasures(W: Mat, weighted: boolean): { pathLength: number; efficiency: number; connectedPairs: number } {
  const D = shortestPaths(W, weighted);
  const n = W.length;
  let sumD = 0;
  let nD = 0;
  let sumE = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (D[i][j] < Infinity) {
        sumD += D[i][j];
        nD++;
        sumE += 1 / D[i][j];
      }
    }
  return { pathLength: nD ? sumD / nD : Infinity, efficiency: sumE / (n * (n - 1)), connectedPairs: nD / (n * (n - 1)) };
}

/** Newman's modularity Q of a partition of a (weighted, undirected) graph. */
export function modularity(W: Mat, part: number[]): number {
  const n = W.length;
  const k = strength(W);
  const m2 = k.reduce((a, b) => a + b, 0);
  if (m2 === 0) return 0;
  let q = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (part[i] === part[j] && i !== j) q += W[i][j] - (k[i] * k[j]) / m2;
  // Diagonal terms of the null model (i = j) are included in Newman's definition.
  for (let i = 0; i < n; i++) q -= (k[i] * k[i]) / m2;
  return q / m2;
}

/** Community detection by greedy local moves (the first phase of the Louvain method), repeated to convergence. */
export function louvain(W: Mat, seed = 1): { part: number[]; q: number } {
  const n = W.length;
  const k = strength(W);
  const m2 = k.reduce((a, b) => a + b, 0);
  const part = Array.from({ length: n }, (_, i) => i);
  if (m2 === 0) return { part, q: 0 };
  const { rand } = rng(seed);
  const tot = [...k];
  let improved = true;
  for (let pass = 0; pass < 50 && improved; pass++) {
    improved = false;
    const order = Array.from({ length: n }, (_, i) => i).sort(() => rand() - 0.5);
    for (const i of order) {
      const ci = part[i];
      const links = new Map<number, number>();
      for (let j = 0; j < n; j++) if (j !== i && W[i][j] > 0) links.set(part[j], (links.get(part[j]) ?? 0) + W[i][j]);
      tot[ci] -= k[i];
      let best = ci;
      let bestGain = (links.get(ci) ?? 0) - (tot[ci] * k[i]) / m2;
      for (const [c, w] of links) {
        const gain = w - (tot[c] * k[i]) / m2;
        if (gain > bestGain + 1e-12) {
          bestGain = gain;
          best = c;
        }
      }
      tot[best] += k[i];
      if (best !== ci) {
        part[i] = best;
        improved = true;
      }
    }
  }
  const labels = new Map<number, number>();
  const out = part.map((c) => {
    if (!labels.has(c)) labels.set(c, labels.size);
    return labels.get(c)!;
  });
  return { part: out, q: modularity(W, out) };
}

/** Degree-preserving randomization of a binary graph (Maslov–Sneppen edge swaps). */
export function randomizeBinary(A: Mat, swapsPerEdge: number, seed: number): Mat {
  const n = A.length;
  const B = A.map((r) => [...r]);
  const edges: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (B[i][j] > 0) edges.push([i, j]);
  const { rand } = rng(seed);
  const total = swapsPerEdge * edges.length;
  for (let s = 0; s < total; s++) {
    const e1 = Math.floor(rand() * edges.length);
    const e2 = Math.floor(rand() * edges.length);
    if (e1 === e2) continue;
    const [a, b] = edges[e1];
    let [c, d] = edges[e2];
    if (rand() < 0.5) [c, d] = [d, c];
    if (a === d || c === b || a === c || b === d || B[a][d] || B[c][b]) continue;
    B[a][b] = B[b][a] = 0;
    B[c][d] = B[d][c] = 0;
    B[a][d] = B[d][a] = 1;
    B[c][b] = B[b][c] = 1;
    edges[e1] = [a, d];
    edges[e2] = [c, b];
  }
  return B;
}

export interface GraphSummary {
  density: number;
  meanStrength: number;
  clustering: number;
  pathLength: number;
  efficiency: number;
  modularity: number;
  /** Fraction of node pairs connected by some path. */
  connected: number;
}

export function graphSummary(W: Mat, weighted: boolean, part?: number[]): GraphSummary {
  const G = weighted ? W : binarize(W);
  const pm = pathMeasures(G, weighted);
  const cl = clustering(G);
  return {
    density: density(W),
    meanStrength: strength(G).reduce((a, b) => a + b, 0) / W.length,
    clustering: cl.reduce((a, b) => a + b, 0) / W.length,
    pathLength: pm.pathLength,
    efficiency: pm.efficiency,
    modularity: part ? modularity(G, part) : louvain(G).q,
    connected: pm.connectedPairs,
  };
}

/* ---------------------------------------------------------------- prediction */

/** Linear kernel K = X Xᵀ for rows of X. */
export function linearKernel(X: ArrayLike<number>[]): Mat {
  const n = X.length;
  const K = zeros(n);
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      const a = X[i];
      const b = X[j];
      let s = 0;
      for (let f = 0; f < a.length; f++) s += a[f] * b[f];
      K[i][j] = K[j][i] = s;
    }
  return K;
}

/** Solves (A + λI) x = b for symmetric positive-definite A by Cholesky. */
function solveRidge(A: Mat, lambda: number, b: number[]): number[] {
  const n = A.length;
  const L = cholesky(A.map((r, i) => r.map((v, j) => (i === j ? v + lambda : v))));
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * y[k];
    y[i] = s / L[i][i];
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

/**
 * Kernel ridge regression with an intercept, trained on `train` and evaluated on `test`, from a linear
 * kernel of uncentred features: centring on the training mean is done on the kernel. λ is relative to the
 * mean diagonal of the centred training kernel.
 */
export function kernelRidgePredict(K: Mat, y: number[], train: number[], test: number[], lambdaRel: number): number[] {
  const n = train.length;
  const r = (a: number) => train.reduce((s, i) => s + K[a][i], 0) / n;
  const rt = train.map(r);
  const c = rt.reduce((a, b) => a + b, 0) / n;
  const Kc = train.map((a, ia) => train.map((b, ib) => K[a][b] - rt[ia] - rt[ib] + c));
  const ym = train.reduce((s, i) => s + y[i], 0) / n;
  const lam = (lambdaRel * Kc.reduce((s, row, i) => s + row[i], 0)) / n;
  const alpha = solveRidge(
    Kc,
    Math.max(lam, 1e-9),
    train.map((i) => y[i] - ym),
  );
  return test.map((a) => {
    const ra = r(a);
    let s = ym;
    train.forEach((b, ib) => (s += (K[a][b] - ra - rt[ib] + c) * alpha[ib]));
    return s;
  });
}

/** K folds (stratified by `strata` if given), shuffled with a seed. Returns the fold index of each sample. */
export function makeFolds(n: number, k: number, seed: number, strata?: number[]): number[] {
  const { rand } = rng(seed);
  const fold = new Array(n).fill(0);
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const g = strata ? strata[i] : 0;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(i);
  }
  let offset = 0;
  for (const idx of groups.values()) {
    const sh = idx
      .map((i) => ({ i, r: rand() }))
      .sort((a, b) => a.r - b.r)
      .map((o) => o.i);
    sh.forEach((i, j) => (fold[i] = (j + offset) % k));
    offset += sh.length;
  }
  return fold;
}

export function pearson(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

/** Residualize each column of X (rows = samples) on covariates, fitting on `train` rows only. */
export function residualizeFeatures(X: number[][], covars: number[][], train: number[]): number[][] {
  // Design: intercept + covariates; least squares on training rows.
  const p = covars[0].length + 1;
  const D = X.map((_, i) => [1, ...covars[i]]);
  const G = zeros(p);
  for (const i of train) for (let a = 0; a < p; a++) for (let b = 0; b < p; b++) G[a][b] += D[i][a] * D[i][b];
  const Gi = invert(G)!;
  const nf = X[0].length;
  const out = X.map((r) => [...r]);
  for (let f = 0; f < nf; f++) {
    const xty = new Array(p).fill(0);
    for (const i of train) for (let a = 0; a < p; a++) xty[a] += D[i][a] * X[i][f];
    const beta = Gi.map((row) => row.reduce((s, v, a) => s + v * xty[a], 0));
    for (let i = 0; i < X.length; i++) out[i][f] = X[i][f] - D[i].reduce((s, v, a) => s + v * beta[a], 0);
  }
  return out;
}

/** Indices of the k features most correlated (in absolute value) with y over the given rows. */
export function selectFeatures(X: number[][], y: number[], rows: number[], k: number): number[] {
  const nf = X[0].length;
  const yy = rows.map((i) => y[i]);
  const scores = Array.from({ length: nf }, (_, f) => ({
    f,
    s: Math.abs(
      pearson(
        rows.map((i) => X[i][f]),
        yy,
      ),
    ),
  }));
  return scores
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((o) => o.f);
}

/* ---------------------------------------------------------------- estimator comparison */

export type EstimatorId = 'pearson' | 'partial' | 'lw' | 'glasso';
export const ESTIMATOR_LABELS: Record<EstimatorId | 'tangent', string> = {
  pearson: 'Pearson correlation',
  partial: 'Partial correlation (sample)',
  lw: 'Partial correlation (Ledoit–Wolf)',
  glasso: 'Graphical lasso',
  tangent: 'Tangent space',
};

/**
 * One subject's connectivity matrix by an estimator: Pearson correlation, or a partial correlation from the
 * sample covariance, the Ledoit–Wolf shrunk covariance or the graphical lasso (on the correlation matrix, with
 * penalty `lambda`). Null when the sample covariance is singular (fewer volumes than regions).
 */
export function estimate(series: ArrayLike<number>[], id: EstimatorId, lambda = 0.1): Mat | null {
  if (id === 'pearson') return correlation(series);
  if (id === 'partial') return partialFromCov(covariance(series));
  if (id === 'lw') return partialFromCov(ledoitWolf(series).cov);
  return precisionToPartial(graphicalLasso(correlation(series), lambda));
}

export interface TruthScore {
  /** AUC of |value| for direct connections vs every other pair. */
  auc: number;
  /** AUC of |value| for direct connections vs pairs two steps apart (correlated only through a neighbour). */
  aucIndirect: number;
  /** Mean |value| of two-step pairs divided by the mean |value| of direct pairs. */
  leakage: number;
}

/** Scores an estimated matrix against the simulated network's true direct connections. */
export function scoreAgainstTruth(net: SimNetwork, M: Mat): TruthScore {
  const s = upper(M).map(Math.abs);
  const hop = upper(net.hops);
  const d = s.filter((_, k) => hop[k] === 1);
  const h2 = s.filter((_, k) => hop[k] === 2);
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  return {
    auc: auc(
      s,
      hop.map((h) => h === 1),
    ),
    aucIndirect: auc([...d, ...h2], [...d.map(() => true), ...h2.map(() => false)]),
    leakage: mean(h2) / mean(d),
  };
}

/**
 * Split-half agreement of connectomes (rows = subjects, columns = edges): mean within-subject correlation
 * between halves, differential identifiability (mean self minus mean other correlation; Amico & Goñi, 2018)
 * and the number of subjects whose second half is most similar to their own first half.
 */
export function splitHalfMetrics(
  h1: ArrayLike<number>[],
  h2: ArrayLike<number>[],
): { reliability: number; identifiability: number; identified: number } {
  const n = h1.length;
  let self = 0;
  let others = 0;
  let identified = 0;
  for (let i = 0; i < n; i++) {
    let best = -Infinity;
    let bj = -1;
    for (let j = 0; j < n; j++) {
      const r = pearson(h1[i], h2[j]);
      if (i === j) self += r;
      else others += r;
      if (r > best) {
        best = r;
        bj = j;
      }
    }
    if (bj === i) identified++;
  }
  return { reliability: self / n, identifiability: self / n - others / (n * (n - 1)), identified };
}

/**
 * K-fold cross-validated kernel ridge predictions for the samples `idx`. `kernelFor` receives the training
 * positions (into idx) of a fold and returns a kernel over all of idx built from features that used only
 * those training samples (or ignore them when nothing is fitted). Returns one prediction per sample of idx.
 */
export function crossValidate(
  idx: number[],
  y: number[],
  k: number,
  seed: number,
  kernelFor: (train: number[]) => Mat,
  lambdaRel = 1,
  strata?: number[],
): number[] {
  const n = idx.length;
  const fold = makeFolds(n, k, seed, strata);
  const yy = idx.map((i) => y[i]);
  const pred = new Array(n).fill(0);
  for (let q = 0; q < k; q++) {
    const train: number[] = [];
    const test: number[] = [];
    for (let i = 0; i < n; i++) (fold[i] === q ? test : train).push(i);
    if (!test.length) continue;
    const K = kernelFor(train);
    kernelRidgePredict(K, yy, train, test, lambdaRel).forEach((v, j) => (pred[test[j]] = v));
  }
  return pred;
}

/** Balanced accuracy of predictions thresholded at zero against ±1 labels. */
export function balancedAccuracy(pred: number[], labels: number[]): number {
  let tp = 0;
  let p = 0;
  let tn = 0;
  let m = 0;
  pred.forEach((v, i) => {
    if (labels[i] > 0) {
      p++;
      if (v > 0) tp++;
    } else {
      m++;
      if (v <= 0) tn++;
    }
  });
  return (tp / Math.max(1, p) + tn / Math.max(1, m)) / 2;
}

/** A seeded permutation of 0..n-1. */
export function permutation(n: number, seed: number): number[] {
  const { rand } = rng(seed);
  return Array.from({ length: n }, (_, i) => ({ i, r: rand() }))
    .sort((a, b) => a.r - b.r)
    .map((o) => o.i);
}

/* ---------------------------------------------------------------- dynamic connectivity summaries */

/** Standard deviation over windows of the sliding-window correlation of each edge. */
export function windowedSd(series: ArrayLike<number>[], edges: { i: number; j: number }[], win: number): number[] {
  return edges.map((e) => sd(slidingCorr(series[e.i], series[e.j], win)));
}

/** Mean of a series in sliding windows of `win` samples (same alignment as slidingCorr). */
export function slidingMean(a: ArrayLike<number>, win: number): number[] {
  const out: number[] = [];
  let s = 0;
  for (let t = 0; t < a.length; t++) {
    s += a[t];
    if (t >= win) s -= a[t - win];
    if (t >= win - 1) out.push(s / win);
  }
  return out;
}
