/**
 * Simulations for the representational-analysis pages: searchlight mapping, representational similarity
 * analysis (RSA), voxel-wise encoding models, inter-subject correlation (ISC) for naturalistic data and
 * functional alignment (hyperalignment). All are small, seeded and fast enough to run in the browser.
 * Amplitudes are illustrative.
 */
import { corr, invert, rng } from './glm';
import { gaussianBlur } from './image';

/* ---------- Small helpers ---------- */

export function mean(a: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : 0;
}

/** Average ranks (ties share the mean rank). */
export function ranks(a: ArrayLike<number>): Float64Array {
  const idx = Array.from({ length: a.length }, (_, i) => i).sort((i, j) => a[i] - a[j]);
  const r = new Float64Array(a.length);
  let k = 0;
  while (k < idx.length) {
    let e = k;
    while (e + 1 < idx.length && a[idx[e + 1]] === a[idx[k]]) e++;
    const avg = (k + e) / 2 + 1;
    for (let q = k; q <= e; q++) r[idx[q]] = avg;
    k = e + 1;
  }
  return r;
}

export const spearman = (a: ArrayLike<number>, b: ArrayLike<number>) => corr(ranks(a), ranks(b));

/** Kendall's τA: (concordant − discordant) / all pairs; ties count as neither, which penalizes models that predict ties. */
export function kendallTauA(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  let s = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) s += Math.sign(a[i] - a[j]) * Math.sign(b[i] - b[j]);
  return (2 * s) / (n * (n - 1));
}
const fisherZ = (r: number) => Math.atanh(Math.max(-0.999999, Math.min(0.999999, r)));

/** One-sided binomial threshold: smallest k with P(X ≥ k) < alpha for X ~ Bin(n, p). */
export function binomialThreshold(n: number, p: number, alpha: number): number {
  const lchoose = (a: number, b: number) => {
    let s = 0;
    for (let i = 1; i <= b; i++) s += Math.log(a - b + i) - Math.log(i);
    return s;
  };
  let tail = 0;
  for (let k = n; k >= 0; k--) {
    tail += Math.exp(lchoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
    if (tail >= alpha) return k + 1;
  }
  return 0;
}

/* ---------- Searchlight ---------- */

export const SL_N = 32;

export interface SearchlightRegion {
  key: 'fine' | 'single' | 'broad' | 'uniform';
  name: string;
  cells: number[];
  color: string;
}

/** The true information map: each voxel's response difference between conditions A and B (noise SD 1). */
export function searchlightScene(seed = 5): { diff: Float64Array; regions: SearchlightRegion[] } {
  const { rand } = rng(seed);
  const n = SL_N;
  const diff = new Float64Array(n * n);
  const block = (x0: number, y0: number, w: number, h: number) => {
    const c: number[] = [];
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) c.push(y * n + x);
    return c;
  };
  const fine = block(5, 6, 4, 4);
  // Balanced signs so the patch has no mean (univariate) difference.
  const signs = fine.map((_, i) => (i % 2 ? 1 : -1)).sort(() => rand() - 0.5);
  fine.forEach((c, i) => (diff[c] = 0.9 * signs[i]));
  const single = [8 * n + 24];
  diff[single[0]] = 2.2;
  const broad = block(15, 17, 10, 10);
  const bs = broad.map((_, i) => (i % 2 ? 1 : -1)).sort(() => rand() - 0.5);
  broad.forEach((c, i) => (diff[c] = 0.3 * bs[i]));
  const uniform = block(3, 22, 5, 5);
  uniform.forEach((c) => (diff[c] = 0.45));
  return {
    diff,
    regions: [
      { key: 'fine', name: 'fine-grained patch (16 voxels)', cells: fine, color: 'var(--c-pitfall)' },
      { key: 'single', name: 'single voxel', cells: single, color: 'var(--c-decide)' },
      { key: 'broad', name: 'broad weak pattern (100 voxels)', cells: broad, color: 'var(--c-math)' },
      { key: 'uniform', name: 'uniform activation (25 voxels)', cells: uniform, color: 'var(--accent)' },
    ],
  };
}

/** Offsets of a disc of radius r (in voxels). */
export function discOffsets(r: number): [number, number][] {
  const out: [number, number][] = [];
  const R = Math.floor(r);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= r * r + 1e-9) out.push([dx, dy]);
  return out;
}

/**
 * Simulated single-trial patterns (runs × trials × 2 conditions) and a searchlight map of
 * leave-one-run-out accuracy of a nearest-centroid (Euclidean) classifier.
 */
export function searchlight(diff: Float64Array, opts: { radius: number; trials: number; runs?: number; seed?: number; noiseSmooth?: number }) {
  const n = SL_N;
  const runs = opts.runs ?? 6;
  const T = opts.trials;
  const { randn } = rng(opts.seed ?? 11);
  // data[run][cond][trial] = Float64Array(n*n)
  const data: Float64Array[][][] = [];
  for (let r = 0; r < runs; r++) {
    const rc: Float64Array[][] = [];
    for (let c = 0; c < 2; c++) {
      const tr: Float64Array[] = [];
      for (let t = 0; t < T; t++) {
        let noise: Float64Array = Float64Array.from({ length: n * n }, () => randn());
        if (opts.noiseSmooth) {
          noise = gaussianBlur(noise, n, n, opts.noiseSmooth);
          const sd = Math.sqrt(mean(noise.map((v) => v * v)));
          noise = noise.map((v) => v / sd);
        }
        const sgn = c === 0 ? 0.5 : -0.5;
        tr.push(noise.map((v, i) => v + sgn * diff[i]));
      }
      rc.push(tr);
    }
    data.push(rc);
  }
  // Per-run condition sums for fast centroids.
  const sums = data.map((rc) => rc.map((tr) => tr.reduce((acc, x) => acc.map((v, i) => v + x[i]), new Float64Array(n * n))));
  const total = [0, 1].map((c) => sums.reduce((acc, s) => acc.map((v, i) => v + s[c][i]), new Float64Array(n * n)));
  const offs = discOffsets(opts.radius);
  const acc = new Float64Array(n * n);
  const nTest = runs * 2 * T;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const vox: number[] = [];
      for (const [dx, dy] of offs) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < n && yy < n) vox.push(yy * n + xx);
      }
      let correct = 0;
      for (let r = 0; r < runs; r++) {
        const cA = vox.map((i) => (total[0][i] - sums[r][0][i]) / ((runs - 1) * T));
        const cB = vox.map((i) => (total[1][i] - sums[r][1][i]) / ((runs - 1) * T));
        for (let c = 0; c < 2; c++)
          for (const trial of data[r][c]) {
            let dA = 0;
            let dB = 0;
            vox.forEach((i, k) => {
              dA += (trial[i] - cA[k]) ** 2;
              dB += (trial[i] - cB[k]) ** 2;
            });
            if ((dA < dB ? 0 : 1) === c) correct++;
          }
      }
      acc[y * n + x] = correct / nTest;
    }
  return { acc, nTest, nVox: offs.length };
}

/* ---------- RSA ---------- */

export const RSA_CATS = ['faces', 'bodies', 'objects', 'scenes'] as const;
export const RSA_K = 16; // 4 categories × 4 exemplars
export const rsaCategory = (i: number) => Math.floor(i / 4);
export const rsaAnimate = (i: number) => rsaCategory(i) < 2;

/** Upper-triangle index pairs. */
export const pairs = (k: number) => {
  const out: [number, number][] = [];
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) out.push([i, j]);
  return out;
};

/** Exemplar-specific features, shared across participants (individual faces, bodies… differ in the same way for everyone). */
function exemplarFeatures(seed: number) {
  const { randn } = rng(seed);
  return Array.from({ length: RSA_K }, () => Array.from({ length: 6 }, () => randn()));
}

/** Stimulus "image" features (low-level), shared by the model and early visual cortex. */
function imageFeatures(seed: number) {
  const { randn } = rng(seed);
  // Low-level features are only weakly related to category (scenes and objects a little more alike).
  const catBias = Array.from({ length: 4 }, () => Array.from({ length: 10 }, () => 0.5 * randn()));
  return Array.from({ length: RSA_K }, (_, i) => Array.from({ length: 10 }, (_, f) => catBias[rsaCategory(i)][f] + randn()));
}

export type RsaModel = 'animacy' | 'category' | 'hierarchy' | 'lowlevel';
export const RSA_MODELS: { key: RsaModel; name: string }[] = [
  { key: 'animacy', name: 'Animate vs inanimate' },
  { key: 'category', name: 'Four categories' },
  { key: 'hierarchy', name: 'Animacy + categories' },
  { key: 'lowlevel', name: 'Low-level image features' },
];

export function modelRdms(seed = 3): Record<RsaModel, Float64Array> {
  const f = imageFeatures(seed);
  const P = pairs(RSA_K);
  return {
    animacy: Float64Array.from(P, ([i, j]) => (rsaAnimate(i) === rsaAnimate(j) ? 0 : 1)),
    category: Float64Array.from(P, ([i, j]) => (rsaCategory(i) === rsaCategory(j) ? 0 : 1)),
    hierarchy: Float64Array.from(P, ([i, j]) => (rsaCategory(i) === rsaCategory(j) ? 0 : 1) + (rsaAnimate(i) === rsaAnimate(j) ? 0 : 1)),
    lowlevel: Float64Array.from(P, ([i, j]) => 1 - corr(f[i], f[j])),
  };
}

export type RsaDistance = 'correlation' | 'euclidean' | 'crossnobis';

/**
 * Simulated participants: true pattern = mixture of animacy, category, exemplar and low-level components
 * (weights depend on the region), measured in `runs` independent runs with Gaussian noise.
 * Returns each participant's RDM (upper triangle) for the chosen distance.
 */
export function rsaGroup(opts: { region: 'ventral' | 'early'; noise: number; distance: RsaDistance; signal?: boolean; subjects?: number; voxels?: number; runs?: number; seed?: number }) {
  const S = opts.subjects ?? 12;
  const V = opts.voxels ?? 80;
  const R = opts.runs ?? 4;
  const feats = imageFeatures(3);
  const exem = exemplarFeatures(9);
  const P = pairs(RSA_K);
  const w = opts.region === 'ventral' ? { anim: 1.0, cat: 1.0, ex: 0.6, low: 0.25 } : { anim: 0.1, cat: 0.15, ex: 0.4, low: 1.2 };
  const rdms: Float64Array[] = [];
  for (let s = 0; s < S; s++) {
    const { randn } = rng(100 + s * 7 + (opts.seed ?? 0));
    const proj = (dim: number) => Array.from({ length: dim }, () => Float64Array.from({ length: V }, () => randn()));
    const animP = proj(2);
    const catP = proj(4);
    const lowP = proj(10);
    const exP = proj(6);
    const truth = Array.from({ length: RSA_K }, (_, i) =>
      Float64Array.from({ length: V }, (_, v) => {
        if (opts.signal === false) return 0;
        let x = w.anim * animP[rsaAnimate(i) ? 0 : 1][v] + w.cat * catP[rsaCategory(i)][v];
        for (let f = 0; f < 6; f++) x += (w.ex / Math.sqrt(6)) * exem[i][f] * exP[f][v];
        for (let f = 0; f < 10; f++) x += (w.low / Math.sqrt(10)) * feats[i][f] * lowP[f][v];
        return x;
      }),
    );
    const runsData = Array.from({ length: R }, () => truth.map((t) => t.map((x) => x + opts.noise * randn())));
    const avg = truth.map((_, i) => Float64Array.from({ length: V }, (_, v) => runsData.reduce((a, rd) => a + rd[i][v], 0) / R));
    let rdm: Float64Array;
    if (opts.distance === 'correlation') rdm = Float64Array.from(P, ([i, j]) => 1 - corr(avg[i], avg[j]));
    else if (opts.distance === 'euclidean') rdm = Float64Array.from(P, ([i, j]) => avg[i].reduce((a, x, v) => a + (x - avg[j][v]) ** 2, 0) / V);
    else {
      // Cross-validated (squared) Euclidean distance: products of pattern differences from different runs.
      rdm = Float64Array.from(P, ([i, j]) => {
        let s2 = 0;
        let c = 0;
        for (let a = 0; a < R; a++)
          for (let b = 0; b < R; b++) {
            if (a === b) continue;
            let d = 0;
            for (let v = 0; v < V; v++) d += (runsData[a][i][v] - runsData[a][j][v]) * (runsData[b][i][v] - runsData[b][j][v]);
            s2 += d / V;
            c++;
          }
        return s2 / c;
      });
    }
    rdms.push(rdm);
  }
  return rdms;
}

/** Model fit (mean Kendall τA over participants) and the noise ceiling (lower, upper). */
export function rsaEvaluate(rdms: Float64Array[], models: Record<RsaModel, Float64Array>, stat: (a: ArrayLike<number>, b: ArrayLike<number>) => number = kendallTauA) {
  const S = rdms.length;
  const L = rdms[0].length;
  const groupMean = (excl = -1) => {
    const g = new Float64Array(L);
    rdms.forEach((r, s) => {
      if (s !== excl) for (let k = 0; k < L; k++) g[k] += r[k] / (excl >= 0 ? S - 1 : S);
    });
    return g;
  };
  const all = groupMean();
  const upper = mean(rdms.map((r) => stat(r, all)));
  const lower = mean(rdms.map((r, s) => stat(r, groupMean(s))));
  const fits = {} as Record<RsaModel, { mean: number; se: number }>;
  for (const m of RSA_MODELS) {
    const rs = rdms.map((r) => stat(r, models[m.key]));
    const mu = mean(rs);
    const sd = Math.sqrt(rs.reduce((a, x) => a + (x - mu) ** 2, 0) / (S - 1));
    fits[m.key] = { mean: mu, se: sd / Math.sqrt(S) };
  }
  return { groupRdm: all, fits, ceiling: { lower, upper } };
}

/** Square matrix (k × k, row-major) from an upper triangle. */
export function squareRdm(tri: ArrayLike<number>, k: number, diag = 0): Float64Array {
  const out = new Float64Array(k * k).fill(diag);
  let q = 0;
  for (let i = 0; i < k; i++)
    for (let j = i + 1; j < k; j++) {
      out[i * k + j] = tri[q];
      out[j * k + i] = tri[q];
      q++;
    }
  return out;
}

/* ---------- Encoding models ---------- */

export const ENC_P = 40;
export const LAMBDAS = Array.from({ length: 17 }, (_, i) => 10 ** (-2 + i * 0.375)); // 0.01 … 10^4

/** Features correlated across neighbouring indices (as natural-image or semantic features are). */
function encFeatures(n: number, randn: () => number, rho = 0.6) {
  return Array.from({ length: n }, () => {
    const f = new Float64Array(ENC_P);
    f[0] = randn();
    for (let p = 1; p < ENC_P; p++) f[p] = rho * f[p - 1] + Math.sqrt(1 - rho * rho) * randn();
    return f;
  });
}

function ridgeWeights(X: Float64Array[], Y: Float64Array[], lambda: number): number[][] | null {
  // X: n × P (rows), Y: V × n (one series per voxel). Returns V × P weights.
  const n = X.length;
  const G = Array.from({ length: ENC_P }, (_, a) => Array.from({ length: ENC_P }, (_, b) => X.reduce((s, x) => s + x[a] * x[b], 0) + (a === b ? lambda : 0)));
  const inv = invert(G);
  if (!inv) return null;
  return Y.map((y) => {
    const xty = Array.from({ length: ENC_P }, (_, a) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += X[i][a] * y[i];
      return s;
    });
    return inv.map((row) => row.reduce((s, v, b) => s + v * xty[b], 0));
  });
}

const predict = (X: Float64Array[], W: number[][]) => W.map((w) => Float64Array.from(X, (x) => x.reduce((s, v, p) => s + v * w[p], 0)));

/**
 * Voxels with smooth tuning over 40 correlated features; ridge regression across a range of λ, with
 * λ chosen by 5-fold cross-validation within the training set, evaluated on an independent test set.
 */
export function encodingSim(opts: { nTrain: number; noise: number; voxels?: number; nTest?: number; seed?: number }) {
  const V = opts.voxels ?? 50;
  const nTest = opts.nTest ?? 60;
  const { rand, randn } = rng(opts.seed ?? 21);
  const trueW = Array.from({ length: V }, () => {
    const c = rand() * ENC_P;
    const wdt = 2 + 4 * rand();
    const amp = 0.6 + 0.6 * rand();
    return Array.from({ length: ENC_P }, (_, p) => amp * Math.exp(-((p - c) ** 2) / (2 * wdt * wdt)));
  });
  const Xtr = encFeatures(opts.nTrain, randn);
  const Xte = encFeatures(nTest, randn);
  const clean = (X: Float64Array[]) => predict(X, trueW);
  const cTr = clean(Xtr);
  const cTe = clean(Xte);
  const sigSd = Math.sqrt(mean(cTe.map((v) => mean(v.map((x) => x * x)))));
  const sd = opts.noise * sigSd;
  const Ytr = cTr.map((v) => v.map((x) => x + sd * randn()));
  const Yte = cTe.map((v) => v.map((x) => x + sd * randn()));
  const medianR = (Yhat: Float64Array[], Y: Float64Array[]) => {
    const rs = Yhat.map((p, v) => corr(p, Y[v])).map((r) => (Number.isFinite(r) ? r : 0)).sort((a, b) => a - b);
    return rs[Math.floor(rs.length / 2)];
  };
  const train: number[] = [];
  const test: number[] = [];
  const cv: number[] = [];
  const weights: number[][][] = [];
  const folds = 5;
  for (const lam of LAMBDAS) {
    const W = ridgeWeights(Xtr, Ytr, lam) ?? trueW.map(() => new Array(ENC_P).fill(0));
    weights.push(W);
    train.push(medianR(predict(Xtr, W), Ytr));
    test.push(medianR(predict(Xte, W), Yte));
    // Inner cross-validation on the training set only.
    const preds = Ytr.map(() => new Float64Array(opts.nTrain));
    for (let f = 0; f < folds; f++) {
      const inF = (i: number) => i % folds === f;
      const Xa = Xtr.filter((_, i) => !inF(i));
      const Ya = Ytr.map((y) => y.filter((_, i) => !inF(i)));
      const Wf = ridgeWeights(Xa, Ya, lam);
      if (!Wf) continue;
      Xtr.forEach((x, i) => {
        if (!inF(i)) return;
        Wf.forEach((w, v) => (preds[v][i] = x.reduce((s, xv, p) => s + xv * w[p], 0)));
      });
    }
    cv.push(medianR(preds, Ytr));
  }
  const best = cv.reduce((bi, v, i) => (v > cv[bi] ? i : bi), 0);
  const ceiling = medianR(cTe, Yte);
  return { train, test, cv, best, weights, trueW, Xte, Yte, ceiling };
}

/** Identification (Kay et al., 2008): pick the test image whose predicted pattern best correlates with the measured one. */
export function identification(Xte: Float64Array[], Yte: Float64Array[], W: number[][]): number {
  const pred = predict(Xte, W); // V × nTest
  const nT = Xte.length;
  const col = (M: Float64Array[], i: number) => Float64Array.from(M, (v) => v[i]);
  const P = Array.from({ length: nT }, (_, i) => col(pred, i));
  let ok = 0;
  for (let i = 0; i < nT; i++) {
    const meas = col(Yte, i);
    let bestJ = 0;
    let bestR = -Infinity;
    for (let j = 0; j < nT; j++) {
      const r = corr(meas, P[j]);
      if (r > bestR) {
        bestR = r;
        bestJ = j;
      }
    }
    if (bestJ === i) ok++;
  }
  return ok / nT;
}

/* ---------- Naturalistic: inter-subject correlation ---------- */

export const ISC_REGIONS = [
  { name: 'Early auditory cortex', need: 0, color: 'var(--c-math)' },
  { name: 'Superior temporal cortex', need: 1, color: 'var(--c-decide)' },
  { name: 'Temporoparietal junction', need: 2, color: 'var(--c-pitfall)' },
  { name: 'Precuneus', need: 3, color: 'var(--accent)' },
  { name: 'Motor cortex (control)', need: 99, color: 'var(--text-muted)' },
];
export const ISC_CONDITIONS = ['Words scrambled', 'Sentences scrambled', 'Paragraphs scrambled', 'Intact story'];

/** Smooth (HRF-like) random signal. */
function smoothSignal(T: number, randn: () => number, tau = 3) {
  const raw = Float64Array.from({ length: T + 40 }, () => randn());
  const k = Array.from({ length: 16 }, (_, i) => (i / tau) ** 2 * Math.exp(-i / tau));
  const out = new Float64Array(T);
  for (let t = 0; t < T; t++) {
    let s = 0;
    for (let i = 0; i < k.length; i++) s += k[i] * raw[t + 40 - i];
    out[t] = s;
  }
  const m = mean(out);
  const sd = Math.sqrt(mean(out.map((v) => (v - m) ** 2)));
  return out.map((v) => (v - m) / sd);
}

/**
 * Each region's response in each participant = shared, stimulus-locked component (strong when the
 * stimulus is coherent at the region's temporal receptive window, weak otherwise) + idiosyncratic
 * activity. `level` indexes ISC_CONDITIONS (0 = words scrambled … 3 = intact).
 */
export function iscData(opts: { level: number; subjects?: number; T?: number; seed?: number }) {
  const S = opts.subjects ?? 16;
  const T = opts.T ?? 300;
  const { randn } = rng(opts.seed ?? 31 + opts.level);
  return ISC_REGIONS.map((reg) => {
    const shared = smoothSignal(T, randn);
    const amp = reg.need > 3 ? 0.0 : opts.level >= reg.need ? 0.8 : 0.1;
    return Array.from({ length: S }, () => {
      const idio = smoothSignal(T, randn);
      return shared.map((v, t) => amp * v + idio[t]);
    });
  });
}

/** Leave-one-out ISC (each participant vs the mean of the others), averaged with Fisher z. */
export function looIsc(data: Float64Array[], shifts?: number[]): number {
  const S = data.length;
  const T = data[0].length;
  const shifted = shifts ? data.map((d, s) => Float64Array.from({ length: T }, (_, t) => d[(t + shifts[s]) % T])) : data;
  const sum = new Float64Array(T);
  shifted.forEach((d) => d.forEach((v, t) => (sum[t] += v)));
  const zs = shifted.map((d) => fisherZ(corr(d, d.map((v, t) => (sum[t] - v) / (S - 1)))));
  return Math.tanh(mean(zs));
}

/** Mean pairwise ISC (Fisher z averaged). */
export function pairwiseIsc(data: Float64Array[]): number {
  const zs: number[] = [];
  for (let a = 0; a < data.length; a++) for (let b = a + 1; b < data.length; b++) zs.push(fisherZ(corr(data[a], data[b])));
  return Math.tanh(mean(zs));
}

/** Null distribution of leave-one-out ISC from random circular shifts of each participant's series. */
export function iscNull(data: Float64Array[], nPerm = 200, seed = 77): number[] {
  const { rand } = rng(seed);
  const T = data[0].length;
  return Array.from({ length: nPerm }, () => looIsc(data, data.map(() => Math.floor(rand() * T))));
}

/* ---------- Functional alignment ---------- */

type Mat = number[][];
const matMul = (A: Mat, B: Mat): Mat => A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)));
const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));

/** Orthogonal polar factor of a square matrix (Newton iteration), i.e. U Vᵀ from its SVD. */
export function polarOrthogonal(M: Mat, iters = 30): Mat {
  const n = M.length;
  const norm = Math.sqrt(M.reduce((s, r) => s + r.reduce((t, v) => t + v * v, 0), 0) / n) || 1;
  let X = M.map((r) => r.map((v) => v / norm));
  for (let it = 0; it < iters; it++) {
    const inv = invert(X);
    if (!inv) break;
    const invT = transpose(inv);
    const next = X.map((r, i) => r.map((v, j) => 0.5 * (v + invT[i][j])));
    const delta = next.reduce((s, r, i) => s + r.reduce((t, v, j) => t + Math.abs(v - X[i][j]), 0), 0);
    X = next;
    if (delta < 1e-9 * n * n) break;
  }
  return X;
}

/** Orthogonal Procrustes: rotation R (V × V) minimizing ‖R·source − target‖ (both V × T). */
export function procrustes(source: Mat, target: Mat): Mat {
  return polarOrthogonal(matMul(target, transpose(source)));
}

export const FA_CATS = 7;

/**
 * Participants share a d-dimensional response space but map it onto voxels differently. `idio` (0–1)
 * sets how much of each participant's voxel mapping is idiosyncratic (0: identical topographies).
 * Hyperalignment is estimated from `movieT` time points of a shared movie and applied to independent
 * category data; between-subject classification (BSC) is compared before and after alignment, and with
 * within-subject classification (WSC).
 */
export function alignmentSim(opts: { idio: number; movieT: number; subjects?: number; voxels?: number; dims?: number; noise?: number; seed?: number }) {
  const S = opts.subjects ?? 8;
  const V = opts.voxels ?? 40;
  const d = opts.dims ?? 12;
  const noise = opts.noise ?? 1.0;
  // Separate random streams, so that changing the movie length does not change the participants or trials.
  const seed = opts.seed ?? 41;
  const streams = [rng(seed), rng(seed + 1000), rng(seed + 2000)];
  let randn = streams[0].randn;
  const randMat = (r: number, c: number, s = 1) => Array.from({ length: r }, () => Array.from({ length: c }, () => s * randn()));
  const A = randMat(V, d, 1 / Math.sqrt(d));
  const W = Array.from({ length: S }, () => {
    const B = randMat(V, d, 1 / Math.sqrt(d));
    return A.map((row, v) => row.map((a, k) => Math.sqrt(1 - opts.idio) * a + Math.sqrt(opts.idio) * B[v][k]));
  });
  const T = opts.movieT;
  const measure = (Wj: Mat, Z: Mat) => matMul(Wj, Z).map((r) => r.map((v) => v + noise * randn()));
  randn = streams[2].randn;
  const movieTest = randMat(d, 200);
  const Mtest = W.map((Wj) => measure(Wj, movieTest));
  randn = streams[1].randn;
  const movie = randMat(d, T);
  const M = W.map((Wj) => measure(Wj, movie));
  randn = streams[2].randn;
  // Category prototypes in the shared space; 6 trials per category and participant.
  const protos = randMat(FA_CATS, d);
  const nTrials = 6;
  const trials = W.map((Wj) =>
    protos.map((p) =>
      Array.from({ length: nTrials }, () => {
        const z = p.map((v) => [v + 0.8 * randn()]);
        return matMul(Wj, z).map((r) => r[0] + noise * randn());
      }),
    ),
  );
  // Hyperalignment: align to participant 1, build a template from the aligned data, align everyone to it.
  let template = M[0].map((r) => [...r]);
  for (let j = 1; j < S; j++) {
    const R = procrustes(M[j], template);
    const aligned = matMul(R, M[j]);
    template = template.map((r, v) => r.map((x, t) => (x * j + aligned[v][t]) / (j + 1)));
  }
  const Rs = M.map((Mj) => procrustes(Mj, template));
  const apply = (R: Mat, x: number[]) => R.map((row) => row.reduce((s, a, k) => s + a * x[k], 0));
  const alignedTrials = trials.map((tj, j) => tj.map((tc) => tc.map((x) => apply(Rs[j], x))));

  const classify = (train: number[][][][], test: number[][][]) => {
    // train: participants × categories × trials × V ; nearest centroid by correlation.
    const cents = Array.from({ length: FA_CATS }, (_, c) => {
      const all = train.flatMap((tj) => tj[c]);
      return Array.from({ length: V }, (_, v) => mean(all.map((x) => x[v])));
    });
    let ok = 0;
    let n = 0;
    test.forEach((tc, c) =>
      tc.forEach((x) => {
        const r = cents.map((ct) => corr(x, ct));
        if (r.indexOf(Math.max(...r)) === c) ok++;
        n++;
      }),
    );
    return ok / n;
  };
  const bsc = (data: number[][][][]) => mean(data.map((tj, j) => classify(data.filter((_, k) => k !== j), tj)));
  const wsc = mean(
    trials.map((tj) => {
      const half = nTrials / 2;
      const a = tj.map((tc) => tc.slice(0, half));
      const b = tj.map((tc) => tc.slice(half));
      return (classify([a], b) + classify([b], a)) / 2;
    }),
  );
  // Voxel-wise ISC on an independent movie segment, before and after alignment.
  const iscVox = (data: Mat[]) => {
    const rs: number[] = [];
    for (let v = 0; v < V; v++) {
      const series = data.map((Mj) => Mj[v]);
      for (let a = 0; a < S; a++) {
        const others = series[0].map((_, t) => series.reduce((s, x, k) => (k === a ? s : s + x[t]), 0) / (S - 1));
        rs.push(corr(series[a], others));
      }
    }
    return mean(rs);
  };
  const MtestAligned = Mtest.map((Mj, j) => matMul(Rs[j], Mj));
  return {
    bscAnat: bsc(trials),
    bscHyper: bsc(alignedTrials),
    wsc,
    iscAnat: iscVox(Mtest),
    iscHyper: iscVox(MtestAligned),
    // One category's mean pattern in the first three participants, before and after alignment.
    examples: [0, 1, 2].map((j) => ({
      anat: Array.from({ length: V }, (_, v) => mean(trials[j][0].map((x) => x[v]))),
      hyper: Array.from({ length: V }, (_, v) => mean(alignedTrials[j][0].map((x) => x[v]))),
    })),
  };
}
