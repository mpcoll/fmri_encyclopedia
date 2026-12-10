/**
 * Simulations for the single-trial and multivariate pages: rapid event-related runs with trial-wise
 * response patterns, single-trial estimators (LSA, LSS, LSS by condition, ridge-regularized LSA),
 * pattern data sets for decoding, six classifiers (correlation, Gaussian naive Bayes, shrinkage LDA,
 * linear and RBF support vector machines, k-nearest neighbours) and cross-validation helpers.
 * Everything is deliberately small so that it runs in the browser in well under a second.
 */
import { ar1Noise, constant, cosineDrift, invert, regressor, rng, type Column } from './glm';

/* ---------- Small linear-algebra helpers ---------- */

function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** Rows of the pseudo-inverse (X'X)^-1 X' for a design given as columns; null if singular. */
export function pinvRows(X: Column[]): Float64Array[] | null {
  const p = X.length;
  const n = X[0].length;
  const G = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => dot(X[a], X[b])));
  const I = invert(G);
  if (!I) return null;
  return I.map((row) => {
    const r = new Float64Array(n);
    for (let j = 0; j < p; j++) {
      const w = row[j];
      if (w === 0) continue;
      const x = X[j];
      for (let i = 0; i < n; i++) r[i] += w * x[i];
    }
    return r;
  });
}

/** Residualize columns (or series) on a nuisance design. */
function residualizer(N: Column[]): (y: ArrayLike<number>) => Float64Array {
  const P = pinvRows(N)!;
  return (y) => {
    const b = P.map((r) => dot(r, y));
    const out = Float64Array.from(y);
    N.forEach((c, j) => {
      for (let i = 0; i < out.length; i++) out[i] -= b[j] * c[i];
    });
    return out;
  };
}

/* ---------- Single-trial simulation ---------- */

export interface TrialSimOptions {
  nRuns?: number;
  trialsPerRun?: number;
  /** Mean stimulus onset asynchrony (s). */
  soa?: number;
  /** Uniform jitter added to each SOA, 0 … jitter (s); the mean SOA stays `soa`. */
  jitter?: number;
  tr?: number;
  nVox?: number;
  /** Difference between the two conditions' patterns (in units of the mean response). */
  pattern?: number;
  /** Trial-to-trial variability of each voxel's response (same units). */
  trialVar?: number;
  /** Scan noise standard deviation (same units as a response of 1 at its peak). */
  noise?: number;
  seed?: number;
}

export interface TrialRun {
  nScans: number;
  onsets: number[];
  cond: number[];
  /** True response amplitude of each trial in each voxel: truth[trial][voxel]. */
  truth: number[][];
  /** One regressor per trial (peak-normalized). */
  regs: Column[];
  /** Nuisance columns: constant and cosine drift. */
  nuis: Column[];
  /** Voxel time series. */
  y: Float64Array[];
}

export interface TrialSim {
  runs: TrialRun[];
  tr: number;
  nVox: number;
  /** Mean correlation between the regressors of consecutive trials. */
  neighbourCollinearity: number;
}

export function simulateTrials(o: TrialSimOptions = {}): TrialSim {
  const nRuns = o.nRuns ?? 4;
  const nT = o.trialsPerRun ?? 24;
  const soa = o.soa ?? 4;
  const jitter = o.jitter ?? 0;
  const tr = o.tr ?? 1;
  const nVox = o.nVox ?? 40;
  const d = o.pattern ?? 0.5;
  const tau = o.trialVar ?? 0.5;
  const sigma = o.noise ?? 1;
  const { rand, randn } = rng(o.seed ?? 3);
  // Condition patterns: a common response of 1 plus ± d/2 times a random voxel pattern.
  const pv = Array.from({ length: nVox }, () => randn());
  const runs: TrialRun[] = [];
  let collSum = 0;
  let collN = 0;
  for (let r = 0; r < nRuns; r++) {
    const onsets: number[] = [];
    let t = 8;
    for (let k = 0; k < nT; k++) {
      onsets.push(Math.round(t * 10) / 10);
      t += soa - jitter / 2 + jitter * rand();
    }
    const nScans = Math.ceil((t + 16) / tr);
    // Balanced, randomly ordered conditions.
    const cond = Array.from({ length: nT }, (_, k) => k % 2);
    for (let k = nT - 1; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      [cond[k], cond[j]] = [cond[j], cond[k]];
    }
    const regs = onsets.map((on) => {
      const c = regressor([{ onset: on, duration: 1 }], tr, nScans);
      let mx = 0;
      for (const v of c) mx = Math.max(mx, v);
      return c.map((v) => v / (mx || 1));
    });
    for (let k = 0; k + 1 < nT; k++) {
      collSum += pearson(regs[k], regs[k + 1]);
      collN++;
    }
    const nuis = [constant(nScans), ...cosineDrift(nScans, tr, 1 / 128)];
    const truth = cond.map((c) => pv.map((p) => 1 + (c ? 0.5 : -0.5) * d * p + tau * randn()));
    const y = Array.from({ length: nVox }, (_, v) => {
      const s = ar1Noise(nScans, Math.exp(-tr / 1.5) * 0.6, sigma, randn);
      for (let k = 0; k < nT; k++) {
        const a = truth[k][v];
        const g = regs[k];
        for (let i = 0; i < nScans; i++) s[i] += a * g[i];
      }
      return s;
    });
    runs.push({ nScans, onsets, cond, truth, regs, nuis, y });
  }
  return { runs, tr, nVox, neighbourCollinearity: collN ? collSum / collN : 0 };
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
    const x = a[i] - ma;
    const y = b[i] - mb;
    sab += x * y;
    saa += x * x;
    sbb += y * y;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

export type TrialEstimator = 'lsa' | 'lss' | 'lss2' | 'ridge';

/** Single-trial estimates for one run: est[trial][voxel]. */
export function estimateTrials(run: TrialRun, method: TrialEstimator): number[][] {
  const nT = run.regs.length;
  const nVox = run.y.length;
  const out = Array.from({ length: nT }, () => new Array(nVox).fill(0));
  if (method === 'lsa') {
    const P = pinvRows([...run.regs, ...run.nuis]);
    if (!P) return out.map((r) => r.map(() => NaN));
    for (let k = 0; k < nT; k++) for (let v = 0; v < nVox; v++) out[k][v] = dot(P[k], run.y[v]);
    return out;
  }
  if (method === 'lss' || method === 'lss2') {
    for (let k = 0; k < nT; k++) {
      const others: Column[] = [];
      if (method === 'lss') {
        const o = new Float64Array(run.nScans);
        run.regs.forEach((g, j) => {
          if (j !== k) for (let i = 0; i < o.length; i++) o[i] += g[i];
        });
        others.push(o);
      } else {
        for (const c of [0, 1]) {
          const o = new Float64Array(run.nScans);
          run.regs.forEach((g, j) => {
            if (j !== k && run.cond[j] === c) for (let i = 0; i < o.length; i++) o[i] += g[i];
          });
          others.push(o);
        }
      }
      const P = pinvRows([run.regs[k], ...others, ...run.nuis]);
      for (let v = 0; v < nVox; v++) out[k][v] = P ? dot(P[0], run.y[v]) : NaN;
    }
    return out;
  }
  // Ridge-regularized LSA (the third ingredient of GLMsingle): project out the nuisance columns,
  // then solve (X'X + λI) b = X'y, with λ chosen by generalized cross-validation pooled over voxels.
  const res = residualizer(run.nuis);
  const X = run.regs.map((g) => res(g));
  const Y = run.y.map((y) => res(y));
  const n = run.nScans;
  const G = X.map((a) => X.map((b) => dot(a, b)));
  const XtY = Y.map((y) => X.map((x) => dot(x, y)));
  const yy = Y.reduce((s, y) => s + dot(y, y), 0);
  const scale = G.reduce((s, r, i) => s + r[i], 0) / nT;
  let best: { gcv: number; B: number[][] } | null = null;
  for (const f of [0.003, 0.01, 0.03, 0.1, 0.3, 1, 3]) {
    const lam = f * scale;
    const A = G.map((r, i) => r.map((v, j) => v + (i === j ? lam : 0)));
    const Ai = invert(A);
    if (!Ai) continue;
    // Effective degrees of freedom tr(H) = tr(G (G + λI)^-1).
    let edf = 0;
    for (let i = 0; i < nT; i++) for (let j = 0; j < nT; j++) edf += G[i][j] * Ai[j][i];
    const B = XtY.map((xty) => Ai.map((row) => dot(row, xty)));
    // RSS = y'y − 2 b'X'y + b'G b, summed over voxels.
    let rss = yy;
    B.forEach((b, v) => {
      rss -= 2 * dot(b, XtY[v]);
      for (let i = 0; i < nT; i++) rss += b[i] * dot(G[i], b);
    });
    const gcv = rss / (n - edf) ** 2;
    if (!best || gcv < best.gcv) best = { gcv, B };
  }
  if (!best) return out.map((r) => r.map(() => NaN));
  for (let k = 0; k < nT; k++) for (let v = 0; v < nVox; v++) out[k][v] = best.B[v][k];
  return out;
}

export interface TrialScores {
  /** Correlation between estimated and true trial responses (within voxel, pooled). */
  r: number;
  /** Root-mean-square error of the estimates. */
  rmse: number;
  /** Standard deviation of estimates across trials, relative to that of the true responses. */
  sdRatio: number;
  /** Correlation of the estimation errors of consecutive trials. */
  neighbour: number;
  /** Leave-one-run-out decoding accuracy of the condition from the trial patterns (correlation classifier). */
  decoding: number;
  est: number[][][];
}

export function scoreTrials(sim: TrialSim, method: TrialEstimator): TrialScores {
  const est = sim.runs.map((run) => estimateTrials(run, method));
  const eAll: number[] = [];
  const tAll: number[] = [];
  let se = 0;
  let n = 0;
  let sdE = 0;
  let sdT = 0;
  const e1: number[] = [];
  const e2: number[] = [];
  for (let v = 0; v < sim.nVox; v++) {
    const ev: number[] = [];
    const tv: number[] = [];
    sim.runs.forEach((run, r) => run.truth.forEach((tr, k) => (ev.push(est[r][k][v]), tv.push(tr[v]))));
    const me = ev.reduce((a, b) => a + b, 0) / ev.length;
    const mt = tv.reduce((a, b) => a + b, 0) / tv.length;
    ev.forEach((x, i) => {
      eAll.push(x - me);
      tAll.push(tv[i] - mt);
      se += (x - tv[i]) ** 2;
      n++;
      sdE += (x - me) ** 2;
      sdT += (tv[i] - mt) ** 2;
    });
    sim.runs.forEach((run, r) => {
      for (let k = 0; k + 1 < run.truth.length; k++) {
        e1.push(est[r][k][v] - run.truth[k][v]);
        e2.push(est[r][k + 1][v] - run.truth[k + 1][v]);
      }
    });
  }
  const patterns: number[][] = [];
  const labels: number[] = [];
  const groups: number[] = [];
  sim.runs.forEach((run, r) =>
    run.cond.forEach((c, k) => {
      patterns.push(est[r][k]);
      labels.push(c);
      groups.push(r);
    }),
  );
  const decoding = crossValidate({ X: patterns, y: labels, run: groups }, 'correlation', 'run').accuracy;
  return {
    r: pearson(eAll, tAll),
    rmse: Math.sqrt(se / n),
    sdRatio: Math.sqrt(sdE / (sdT || 1e-12)),
    neighbour: pearson(e1, e2),
    decoding,
    est,
  };
}

/* ---------- Pattern data sets for decoding ---------- */

export type SignalKind = 'distributed' | 'sparse' | 'mean' | 'none';

export interface PatternOptions {
  nRuns?: number;
  trialsPerRun?: number;
  nVox?: number;
  signal?: SignalKind;
  /** Size of the class difference (distributed: SD of the per-voxel difference; sparse: per informative voxel; mean: uniform shift). */
  strength?: number;
  /** Correlation of the noise between voxels (one shared component). */
  noiseCorr?: number;
  /** Correlation between the noise of consecutive trials within a run. */
  trialAutocorr?: number;
  /** Standard deviation of a run-specific offset pattern. */
  runOffset?: number;
  /** Trial order within each run: random, or all trials of one class then the other. */
  order?: 'random' | 'blocked';
  /** Number of informative voxels for the sparse signal. */
  nInformative?: number;
  seed?: number;
}

export interface PatternData {
  X: number[][];
  y: number[];
  run: number[];
}

export function simulatePatterns(o: PatternOptions = {}): PatternData {
  const nRuns = o.nRuns ?? 8;
  const nT = o.trialsPerRun ?? 10;
  const V = o.nVox ?? 100;
  const signal = o.signal ?? 'distributed';
  const s = o.strength ?? 0.3;
  const rhoV = o.noiseCorr ?? 0;
  const rhoT = o.trialAutocorr ?? 0;
  const off = o.runOffset ?? 0;
  const nInf = o.nInformative ?? 5;
  const { rand, randn } = rng(o.seed ?? 1);
  const diff = new Array(V).fill(0);
  if (signal === 'distributed') for (let v = 0; v < V; v++) diff[v] = s * randn();
  else if (signal === 'sparse') for (let v = 0; v < Math.min(nInf, V); v++) diff[v] = s * (v % 2 ? -1 : 1);
  else if (signal === 'mean') diff.fill(s);
  // Shared noise loadings (all positive, so the shared component looks like a global fluctuation).
  const load = Array.from({ length: V }, () => 0.7 + 0.6 * rand());
  const X: number[][] = [];
  const y: number[] = [];
  const run: number[] = [];
  for (let r = 0; r < nRuns; r++) {
    const offset = Array.from({ length: V }, () => off * randn());
    const labels = Array.from({ length: nT }, (_, k) => (o.order === 'blocked' ? (k < nT / 2 ? 0 : 1) : k % 2));
    if (o.order !== 'blocked')
      for (let k = nT - 1; k > 0; k--) {
        const j = Math.floor(rand() * (k + 1));
        [labels[k], labels[j]] = [labels[j], labels[k]];
      }
    let prev: number[] | null = null;
    for (let k = 0; k < nT; k++) {
      const g = randn();
      const fresh = Array.from({ length: V }, (_, v) => Math.sqrt(1 - rhoV) * randn() + Math.sqrt(rhoV) * load[v] * g);
      const noise: number[] = prev ? fresh.map((f, v) => rhoT * prev![v] + Math.sqrt(1 - rhoT * rhoT) * f) : fresh;
      prev = noise;
      const c = labels[k];
      X.push(noise.map((e, v) => e + offset[v] + (c ? 0.5 : -0.5) * diff[v]));
      y.push(c);
      run.push(r);
    }
  }
  return { X, y, run };
}

/* ---------- Classifiers ---------- */

export type ClassifierName = 'correlation' | 'gnb' | 'lda' | 'svm' | 'rbf' | 'knn';

export const CLASSIFIERS: { id: ClassifierName; label: string }[] = [
  { id: 'correlation', label: 'Correlation (nearest centroid)' },
  { id: 'gnb', label: 'Gaussian naive Bayes' },
  { id: 'lda', label: 'LDA with shrinkage' },
  { id: 'svm', label: 'Linear SVM' },
  { id: 'rbf', label: 'RBF (nonlinear) SVM' },
  { id: 'knn', label: 'k-nearest neighbours (k = 5)' },
];

function centroids(X: number[][], y: number[]): number[][] {
  const V = X[0].length;
  const m = [new Array(V).fill(0), new Array(V).fill(0)];
  const n = [0, 0];
  X.forEach((x, i) => {
    n[y[i]]++;
    for (let v = 0; v < V; v++) m[y[i]][v] += x[v];
  });
  return m.map((c, k) => c.map((v) => v / (n[k] || 1)));
}

/** Ledoit–Wolf shrinkage intensity for rows of a centred data matrix, computed from the Gram matrix. */
export function ledoitWolf(Xc: number[][]): number {
  const n = Xc.length;
  const V = Xc[0].length;
  const G = Xc.map((a) => Xc.map((b) => dot(a, b)));
  let trS = 0;
  for (let i = 0; i < n; i++) trS += G[i][i];
  trS /= n;
  let s2 = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s2 += G[i][j] ** 2;
  s2 /= n * n; // ||S||_F^2
  const d2 = s2 - (trS * trS) / V; // ||S − μI||_F^2
  let b = 0;
  for (let k = 0; k < n; k++) {
    let xsx = 0;
    for (let j = 0; j < n; j++) xsx += G[k][j] ** 2;
    xsx /= n;
    b += G[k][k] ** 2 - 2 * xsx + s2;
  }
  b /= n * n;
  if (d2 <= 0) return 1;
  return Math.max(0, Math.min(1, Math.min(b, d2) / d2));
}

function svmDual(K: number[][], y: number[], C = 1, epochs = 40, seed = 1): number[] {
  const n = y.length;
  const s = y.map((c) => (c ? 1 : -1));
  const a = new Array(n).fill(0);
  const f = new Array(n).fill(0); // f_i = Σ_j a_j s_j K_ij
  const { rand } = rng(seed);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let ep = 0; ep < epochs; ep++) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    let maxStep = 0;
    for (const i of order) {
      const g = s[i] * f[i] - 1;
      const ai = Math.min(C, Math.max(0, a[i] - g / (K[i][i] || 1)));
      const da = ai - a[i];
      if (da !== 0) {
        a[i] = ai;
        for (let j = 0; j < n; j++) f[j] += da * s[i] * K[i][j];
        maxStep = Math.max(maxStep, Math.abs(da));
      }
    }
    if (maxStep < 1e-6) break;
  }
  return a.map((v, i) => v * s[i]);
}

/** Train on (X, y) and predict labels (0/1) for Xt. Also returns linear weights where defined. */
export function fitPredict(name: ClassifierName, X: number[][], y: number[], Xt: number[][]): { pred: number[]; w?: number[] } {
  const V = X[0].length;
  if (name === 'correlation') {
    const z = (x: number[]) => {
      const m = x.reduce((a, b) => a + b, 0) / V;
      const c = x.map((v) => v - m);
      const nn = Math.sqrt(dot(c, c)) || 1;
      return c.map((v) => v / nn);
    };
    const m = centroids(X, y).map(z);
    return { pred: Xt.map((x) => (dot(z(x), m[1]) > dot(z(x), m[0]) ? 1 : 0)), w: m[1].map((v, i) => v - m[0][i]) };
  }
  if (name === 'gnb') {
    const m = centroids(X, y);
    const vr = [new Array(V).fill(0), new Array(V).fill(0)];
    const n = [0, 0];
    X.forEach((x, i) => {
      n[y[i]]++;
      for (let v = 0; v < V; v++) vr[y[i]][v] += (x[v] - m[y[i]][v]) ** 2;
    });
    const sd = vr.map((c, k) => c.map((v) => Math.max(1e-6, v / Math.max(1, n[k] - 1))));
    const ll = (x: number[], k: number) => {
      let s = 0;
      for (let v = 0; v < V; v++) s -= 0.5 * Math.log(sd[k][v]) + (x[v] - m[k][v]) ** 2 / (2 * sd[k][v]);
      return s;
    };
    return { pred: Xt.map((x) => (ll(x, 1) > ll(x, 0) ? 1 : 0)) };
  }
  if (name === 'lda') {
    const m = centroids(X, y);
    const Xc = X.map((x, i) => x.map((v, j) => v - m[y[i]][j]));
    const n = Xc.length;
    const lam = Math.max(1e-3, ledoitWolf(Xc));
    let trS = 0;
    Xc.forEach((x) => (trS += dot(x, x)));
    trS /= n;
    const a = (lam * trS) / V;
    const c = (1 - lam) / n;
    const d = m[1].map((v, j) => v - m[0][j]);
    // Woodbury: Σ^-1 d = (1/a) [d − c Xc' (aI + c Xc Xc')^-1 Xc d].
    const M = Xc.map((u, i) => Xc.map((v, j) => c * dot(u, v) + (i === j ? a : 0)));
    const Mi = invert(M)!;
    const Xd = Xc.map((u) => dot(u, d));
    const q = Mi.map((row) => dot(row, Xd));
    const w = d.map((dv, j) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += Xc[i][j] * q[i];
      return (dv - c * s) / a;
    });
    const mid = m[0].map((v, j) => (v + m[1][j]) / 2);
    const b = -dot(w, mid);
    return { pred: Xt.map((x) => (dot(w, x) + b > 0 ? 1 : 0)), w };
  }
  if (name === 'svm' || name === 'rbf') {
    // Standardize each voxel with the training statistics (as a scikit-learn pipeline would).
    const mu = new Array(V).fill(0);
    const sd = new Array(V).fill(0);
    X.forEach((x) => x.forEach((v, j) => (mu[j] += v / X.length)));
    X.forEach((x) => x.forEach((v, j) => (sd[j] += (v - mu[j]) ** 2 / X.length)));
    const st = (x: number[]) => x.map((v, j) => (v - mu[j]) / (Math.sqrt(sd[j]) || 1));
    const Xs = X.map(st);
    const Ts = Xt.map(st);
    const gamma = 1 / V; // scikit-learn's 'scale' for standardized data
    const k = name === 'svm' ? (a: number[], b: number[]) => dot(a, b) + 1 : (a: number[], b: number[]) => {
      let s = 0;
      for (let j = 0; j < V; j++) s += (a[j] - b[j]) ** 2;
      return Math.exp(-gamma * s) + 1;
    };
    const K = Xs.map((a) => Xs.map((b) => k(a, b)));
    const coef = svmDual(K, y, 1);
    const pred = Ts.map((t) => (Xs.reduce((s, x, i) => s + (coef[i] ? coef[i] * k(x, t) : 0), 0) > 0 ? 1 : 0));
    let w: number[] | undefined;
    if (name === 'svm') {
      w = new Array(V).fill(0);
      Xs.forEach((x, i) => x.forEach((v, j) => (w![j] += coef[i] * v)));
    }
    return { pred, w };
  }
  // k-nearest neighbours, Euclidean distance, k = 5.
  const kk = Math.min(5, X.length);
  return {
    pred: Xt.map((t) => {
      const d = X.map((x, i) => {
        let s = 0;
        for (let j = 0; j < V; j++) s += (x[j] - t[j]) ** 2;
        return [s, y[i]];
      });
      d.sort((p, q) => p[0] - q[0]);
      let votes = 0;
      for (let i = 0; i < kk; i++) votes += d[i][1];
      return votes * 2 > kk ? 1 : 0;
    }),
  };
}

/* ---------- Cross-validation ---------- */

export type CvScheme = 'run' | 'kfold' | 'loo';

/** Fold index of each sample: by run (leave-one-run-out), stratified random k-fold over trials ignoring runs (k = number of runs), or leave-one-trial-out. */
export function foldsFor(data: PatternData, scheme: CvScheme, seed = 5): number[] {
  if (scheme === 'run') return data.run.slice();
  const n = data.y.length;
  if (scheme === 'loo') return Array.from({ length: n }, (_, i) => i);
  // Stratified: each class is shuffled and dealt round-robin to the folds, as scikit-learn's StratifiedKFold.
  const k = new Set(data.run).size;
  const { rand } = rng(seed);
  const f = new Array(n).fill(0);
  let deal = 0;
  for (const c of [0, 1]) {
    const idx = data.y.map((v, i) => (v === c ? i : -1)).filter((i) => i >= 0);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    idx.forEach((s) => (f[s] = deal++ % k));
  }
  return f;
}

export interface CvOptions {
  /** Select this many voxels by a two-sample t-test: on the training folds only, or (leaky) on all data first. */
  select?: { k: number; where: 'train' | 'all' };
}

/** Two-sample t statistic per voxel. */
export function voxelT(X: number[][], y: number[]): number[] {
  const V = X[0].length;
  const m = centroids(X, y);
  const n = [0, 0];
  y.forEach((c) => n[c]++);
  const ss = new Array(V).fill(0);
  X.forEach((x, i) => x.forEach((v, j) => (ss[j] += (v - m[y[i]][j]) ** 2)));
  return ss.map((s, j) => {
    const sp = s / Math.max(1, n[0] + n[1] - 2);
    return (m[1][j] - m[0][j]) / Math.sqrt(sp * (1 / n[0] + 1 / n[1]) || 1);
  });
}

function topK(t: number[], k: number): number[] {
  return t
    .map((v, i) => [Math.abs(v), i])
    .sort((a, b) => b[0] - a[0])
    .slice(0, k)
    .map((p) => p[1]);
}

export function crossValidate(data: PatternData, clf: ClassifierName, scheme: CvScheme | number[], opts: CvOptions = {}): { accuracy: number; correct: number; n: number; foldAcc: number[] } {
  const folds = Array.isArray(scheme) ? scheme : foldsFor(data, scheme);
  let cols: number[] | null = null;
  if (opts.select?.where === 'all') cols = topK(voxelT(data.X, data.y), opts.select.k);
  let correct = 0;
  const foldAcc: number[] = [];
  for (const f of [...new Set(folds)]) {
    const tr: number[] = [];
    const te: number[] = [];
    folds.forEach((g, i) => (g === f ? te : tr).push(i));
    let use = cols;
    if (opts.select?.where === 'train')
      use = topK(
        voxelT(
          tr.map((i) => data.X[i]),
          tr.map((i) => data.y[i]),
        ),
        opts.select.k,
      );
    const pick = (x: number[]) => (use ? use.map((j) => x[j]) : x);
    const ytr = tr.map((i) => data.y[i]);
    if (new Set(ytr).size < 2) continue;
    const { pred } = fitPredict(
      clf,
      tr.map((i) => pick(data.X[i])),
      ytr,
      te.map((i) => pick(data.X[i])),
    );
    let c = 0;
    pred.forEach((p, k) => (c += p === data.y[te[k]] ? 1 : 0));
    correct += c;
    foldAcc.push(c / te.length);
  }
  const n = data.y.length;
  return { accuracy: correct / n, correct, n, foldAcc };
}

/** Smallest number of correct answers out of n with P(X ≥ k | chance p) below alpha (one-sided binomial test). */
export function binomialThreshold(n: number, p = 0.5, alpha = 0.05): number {
  // P(X = k) computed in log space.
  const lg = (x: number) => {
    let s = 0;
    for (let i = 2; i <= x; i++) s += Math.log(i);
    return s;
  };
  const pmf = Array.from({ length: n + 1 }, (_, k) => Math.exp(lg(n) - lg(k) - lg(n - k) + k * Math.log(p) + (n - k) * Math.log(1 - p)));
  let tail = 0;
  for (let k = n; k >= 0; k--) {
    tail += pmf[k];
    if (tail > alpha) return k + 1;
  }
  return 0;
}

/**
 * Choosing a hyperparameter (here the number of voxels kept after a t-test ranking computed on the
 * training data) either by looking at the test accuracy of every setting and reporting the best
 * ('test', optimistic), or by an inner leave-one-run-out loop on the training runs only ('nested').
 * The classifier is the correlation classifier.
 */
export function tunedAccuracy(data: PatternData, ks: number[], mode: 'test' | 'nested'): { accuracy: number; chosen: number[] } {
  const runs = [...new Set(data.run)];
  const evalFold = (tr: number[], te: number[], k: number, rank?: number[]) => {
    const order = rank ?? topK(voxelT(tr.map((i) => data.X[i]), tr.map((i) => data.y[i])), Math.max(...ks));
    const cols = order.slice(0, k);
    const pick = (i: number) => cols.map((j) => data.X[i][j]);
    const { pred } = fitPredict('correlation', tr.map(pick), tr.map((i) => data.y[i]), te.map(pick));
    return pred.reduce((s, p, q) => s + (p === data.y[te[q]] ? 1 : 0), 0);
  };
  const chosen: number[] = [];
  if (mode === 'test') {
    const correct = ks.map(() => 0);
    for (const r of runs) {
      const tr = data.run.map((g, i) => (g !== r ? i : -1)).filter((i) => i >= 0);
      const te = data.run.map((g, i) => (g === r ? i : -1)).filter((i) => i >= 0);
      const rank = topK(voxelT(tr.map((i) => data.X[i]), tr.map((i) => data.y[i])), Math.max(...ks));
      ks.forEach((k, j) => (correct[j] += evalFold(tr, te, k, rank)));
    }
    const best = correct.indexOf(Math.max(...correct));
    chosen.push(ks[best]);
    return { accuracy: correct[best] / data.y.length, chosen };
  }
  let correct = 0;
  for (const r of runs) {
    const tr = data.run.map((g, i) => (g !== r ? i : -1)).filter((i) => i >= 0);
    const te = data.run.map((g, i) => (g === r ? i : -1)).filter((i) => i >= 0);
    const inner = ks.map(() => 0);
    for (const q of runs) {
      if (q === r) continue;
      const itr = tr.filter((i) => data.run[i] !== q);
      const ite = tr.filter((i) => data.run[i] === q);
      const rank = topK(voxelT(itr.map((i) => data.X[i]), itr.map((i) => data.y[i])), Math.max(...ks));
      ks.forEach((k, j) => (inner[j] += evalFold(itr, ite, k, rank)));
    }
    const k = ks[inner.indexOf(Math.max(...inner))];
    chosen.push(k);
    correct += evalFold(tr, te, k);
  }
  return { accuracy: correct / data.y.length, chosen };
}
