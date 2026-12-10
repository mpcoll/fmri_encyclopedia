/**
 * Task-dependent and directed connectivity simulations for the connectivity pages (PPI, beta series,
 * the task-connectivity comparison and effective connectivity).
 *
 * Task coupling: a seed and a target region with neural signals on a fine time grid. The seed has evoked
 * responses to every trial (with trial-to-trial amplitude variation) plus intrinsic fluctuations; the target
 * has its own task responses, intrinsic fluctuations, and receives the seed's neural signal with a coupling
 * weight c₀ that increases by Δc during condition A. Each region's neural signal is convolved with its own
 * HRF (optionally shifted in time), sampled every TR and corrupted by AR(1) noise. Methods: standard and
 * generalized PPI (with deconvolution as in Gitelman et al., 2003), PPI without deconvolution, beta-series
 * correlation (LSS and LSA) and correlation of task-regressed residuals by condition.
 *
 * Directed coupling: region A drives region B with a neural lag; B's HRF can be shifted relative to A's.
 * Lag-based (Granger) inference at the TR then reports a direction that follows the HRF shift as much as the
 * neural lag (Smith et al., 2011).
 */
import { GLOVER_HRF, hrfValue, type HRFParams } from './hrf';
import { assignConditions, constant, corr, cosineDrift, gram, invert, rng, type Column } from './glm';
import { fContrast, prewhitenedFit, contrast, fCdf } from './analysis-glm';
import { fft } from './fft';
import { normCdf, tCdf } from './stats';
import { ols } from './glm';

/* ------------------------------------------------------------------ helpers */

/** HRF sampled every dt seconds, delayed by `shift` seconds (negative = earlier), scaled to unit sum. */
export function hrfKernel(dt: number, shift = 0, p: HRFParams = GLOVER_HRF): Float64Array {
  const len = Math.round((32 + Math.max(0, shift)) / dt);
  const k = new Float64Array(len);
  let s = 0;
  for (let i = 0; i < len; i++) {
    const t = i * dt - shift;
    k[i] = t > 0 ? hrfValue(t, p) : 0;
    s += k[i];
  }
  for (let i = 0; i < len; i++) k[i] /= s;
  return k;
}

/** Causal convolution, output as long as the input. */
export function convolve(u: ArrayLike<number>, k: ArrayLike<number>): Float64Array {
  const n = u.length;
  const out = new Float64Array(n);
  const kl = k.length;
  for (let i = 0; i < n; i++) {
    const ui = u[i];
    if (ui === 0) continue;
    const m = Math.min(kl, n - i);
    for (let j = 0; j < m; j++) out[i + j] += ui * k[j];
  }
  return out;
}

/** FFT-based causal convolution with a fixed kernel, for long inputs. */
export function fftConvolver(n: number, k: ArrayLike<number>): (u: ArrayLike<number>) => Float64Array {
  let N = 1;
  while (N < n + k.length) N <<= 1;
  const kr = new Float64Array(N);
  const ki = new Float64Array(N);
  for (let i = 0; i < k.length; i++) kr[i] = k[i];
  fft(kr, ki);
  return (u) => {
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    for (let i = 0; i < n; i++) re[i] = u[i];
    fft(re, im);
    for (let i = 0; i < N; i++) {
      const a = re[i] * kr[i] - im[i] * ki[i];
      const b = re[i] * ki[i] + im[i] * kr[i];
      re[i] = a;
      im[i] = b;
    }
    fft(re, im, true);
    return re.slice(0, n);
  };
}

/** AR(1) process on a grid of step dt with time constant tau (s), unit marginal standard deviation. */
export function arFluct(n: number, dt: number, tau: number, randn: () => number): Float64Array {
  const rho = Math.exp(-dt / tau);
  const s = Math.sqrt(1 - rho * rho);
  const out = new Float64Array(n);
  out[0] = randn();
  for (let i = 1; i < n; i++) out[i] = rho * out[i - 1] + s * randn();
  return out;
}

/** Every `step`-th sample, n samples. */
export function sampleEvery(x: ArrayLike<number>, step: number, n: number): Float64Array {
  return Float64Array.from({ length: n }, (_, i) => x[i * step]);
}

const centre = (a: ArrayLike<number>) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m += a[i];
  m /= a.length;
  return Float64Array.from(a as ArrayLike<number>, (v) => v - m);
};

export function zscore(a: ArrayLike<number>): Float64Array {
  const c = centre(a);
  let v = 0;
  for (const x of c) v += x * x;
  const sd = Math.sqrt(v / c.length) || 1;
  return c.map((x) => x / sd);
}

/** Two-sided p for a t statistic. */
export const tP = (t: number, df: number) => 2 * (1 - tCdf(Math.abs(t), df));
/** Two-sided p for a z statistic. */
export const zP = (z: number) => 2 * (1 - normCdf(Math.abs(z)));

/* ------------------------------------------------------------------ task designs */

export interface TaskEvent {
  onset: number;
  duration: number;
  /** 0 = condition A (coupling increases), 1 = condition B. */
  cond: 0 | 1;
}

export interface TaskDesign {
  tr: number;
  nScans: number;
  /** Fine samples per TR. */
  sub: number;
  events: TaskEvent[];
}

export type DesignKind = 'blocks' | 'slow' | 'fast';

export const DESIGN_LABELS: Record<DesignKind, string> = {
  blocks: 'Blocks (20 s)',
  slow: 'Slow events (SOA 8–12 s)',
  fast: 'Fast events (SOA 3–5 s)',
};

/** Event-related design with uniformly jittered SOAs (mean ± spread) and 2-s trials, or 20-s blocks. */
export function taskDesign(kind: DesignKind | { meanSoa: number; spread?: number }, seed = 1, nScans = 300, tr = 2): TaskDesign {
  const { rand } = rng(seed);
  const total = nScans * tr;
  const events: TaskEvent[] = [];
  if (kind === 'blocks') {
    // 20-s blocks separated by 10 s of rest; each successive pair holds one A and one B block in random order.
    let t = 10;
    let pair: (0 | 1)[] = [];
    while (t + 20 <= total - 10) {
      if (!pair.length) pair = rand() < 0.5 ? [0, 1] : [1, 0];
      events.push({ onset: t, duration: 20, cond: pair.shift()! });
      t += 30;
    }
  } else {
    const meanSoa = kind === 'slow' ? 10 : kind === 'fast' ? 4 : kind.meanSoa;
    const spread = kind === 'slow' ? 2 : kind === 'fast' ? 1 : (kind.spread ?? meanSoa / 4);
    const onsets: number[] = [];
    let t = 4;
    while (t < total - 16) {
      onsets.push(t);
      t += meanSoa - spread + 2 * spread * rand();
    }
    const labels = assignConditions(onsets.length, 2, rand);
    onsets.forEach((o, i) => events.push({ onset: o, duration: 2, cond: labels[i] as 0 | 1 }));
  }
  return { tr, nScans, sub: 8, events };
}

/** Fine-grid indicator of the events of one condition (or all events with cond = -1), times weights. */
export function boxcar(d: TaskDesign, cond: 0 | 1 | -1, amps?: number[]): Float64Array {
  const dt = d.tr / d.sub;
  const n = d.nScans * d.sub;
  const out = new Float64Array(n);
  d.events.forEach((e, k) => {
    if (cond !== -1 && e.cond !== cond) return;
    const a = amps ? amps[k] : 1;
    const i0 = Math.round(e.onset / dt);
    const i1 = Math.min(n, Math.round((e.onset + e.duration) / dt));
    for (let i = i0; i < i1; i++) out[i] += a;
  });
  return out;
}

/* ------------------------------------------------------------------ coupling simulation */

export interface CouplingOptions {
  /** Baseline seed → target coupling (both conditions). */
  c0?: number;
  /** Extra coupling during condition A. */
  dc?: number;
  /** Evoked response of the seed to every trial. */
  seedEvoked?: number;
  /** Direct task responses of the target to A and B. */
  targetEvoked?: [number, number];
  /** SD of trial-to-trial variation of the seed's evoked amplitude (relative). */
  trialVar?: number;
  /** SD of each region's intrinsic neural fluctuations. */
  fluct?: number;
  /** Fluctuations shared by both regions (e.g. arousal or physiological), SD. */
  shared?: number;
  /** BOLD measurement noise SD and its AR(1) coefficient. */
  noise?: number;
  rho?: number;
  /** HRF delays (s) of seed and target relative to the canonical HRF. */
  shiftSeed?: number;
  shiftTarget?: number;
  seed?: number;
}

export const COUPLING_DEFAULTS: Required<CouplingOptions> = {
  c0: 0.3,
  dc: 0.6,
  seedEvoked: 1,
  targetEvoked: [0.6, 0.3],
  trialVar: 1,
  fluct: 0.5,
  shared: 0,
  noise: 0.5,
  rho: 0.3,
  shiftSeed: 0,
  shiftTarget: 0,
  seed: 1,
};

export interface CouplingRun {
  design: TaskDesign;
  seed: Float64Array;
  target: Float64Array;
  /** Neural signals on the fine grid (dt = TR / sub). */
  seedNeural: Float64Array;
  targetNeural: Float64Array;
  /** Seed evoked amplitude of each trial. */
  trialAmp: number[];
}

const kernelCache = new Map<string, Float64Array>();
function kernel(dt: number, shift: number): Float64Array {
  const key = `${dt}|${shift}`;
  if (!kernelCache.has(key)) kernelCache.set(key, hrfKernel(dt, shift));
  return kernelCache.get(key)!;
}

export function simulateCoupling(design: TaskDesign, opts: CouplingOptions = {}): CouplingRun {
  const o = { ...COUPLING_DEFAULTS, ...opts };
  const { randn } = rng(o.seed * 7919 + 13);
  const dt = design.tr / design.sub;
  const n = design.nScans * design.sub;
  const trialAmp = design.events.map(() => o.seedEvoked * (1 + o.trialVar * randn()));
  const shared = arFluct(n, dt, 1, randn);
  const fs = arFluct(n, dt, 1, randn);
  const ft = arFluct(n, dt, 1, randn);
  const evokedSeed = boxcar(design, -1, trialAmp);
  const boxA = boxcar(design, 0);
  const boxB = boxcar(design, 1);
  const seedNeural = new Float64Array(n);
  const targetNeural = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    seedNeural[i] = evokedSeed[i] + o.fluct * fs[i] + o.shared * shared[i];
    targetNeural[i] =
      o.targetEvoked[0] * boxA[i] +
      o.targetEvoked[1] * boxB[i] +
      (o.c0 + o.dc * boxA[i]) * seedNeural[i] +
      o.fluct * ft[i] +
      o.shared * shared[i];
  }
  const ns = design.nScans;
  const bold = (x: Float64Array, shift: number, noiseSeed: number) => {
    const y = sampleEvery(convolve(x, kernel(dt, shift)), design.sub, ns);
    const { randn: rn } = rng(noiseSeed);
    let e = o.noise * rn();
    const s = Math.sqrt(1 - o.rho * o.rho);
    for (let i = 0; i < ns; i++) {
      if (i) e = o.rho * e + o.noise * s * rn();
      y[i] += e;
    }
    return y;
  };
  return {
    design,
    seed: bold(seedNeural, o.shiftSeed, o.seed * 31 + 1),
    target: bold(targetNeural, o.shiftTarget, o.seed * 31 + 2),
    seedNeural,
    targetNeural,
    trialAmp,
  };
}

/* ------------------------------------------------------------------ deconvolution */

export interface Deconvolver {
  /** Estimated neural signal on the fine grid. */
  (y: ArrayLike<number>): Float64Array;
  /** The BOLD signal predicted by the estimate (reconvolved and sampled). */
  predict: (y: ArrayLike<number>) => Float64Array;
}

const deconvCache = new Map<string, Deconvolver>();

/**
 * Ridge-regularized deconvolution (after Gitelman et al., 2003): the neural signal on the fine grid is a sum
 * of nScans discrete cosines; their convolved, sampled versions are fitted to the BOLD series with a ridge
 * penalty `lambda` (relative to the mean of the diagonal of MᵀM). The default HRF is canonical.
 */
export function makeDeconvolver(nScans: number, tr: number, sub = 8, lambda = 0.05, shift = 0): Deconvolver {
  const key = `${nScans}|${tr}|${sub}|${lambda}|${shift}`;
  const hit = deconvCache.get(key);
  if (hit) return hit;
  const nF = nScans * sub;
  const K = nScans;
  const k = kernel(tr / sub, shift);
  const B: Float64Array[] = [];
  const M: Float64Array[] = [];
  for (let j = 0; j < K; j++) {
    const b = Float64Array.from({ length: nF }, (_, i) => Math.cos((Math.PI * (i + 0.5) * j) / nF));
    B.push(b);
    M.push(sampleEvery(convolve(b, k), sub, nScans));
  }
  const G = gram(M);
  let tr0 = 0;
  for (let j = 0; j < K; j++) tr0 += G[j][j];
  const lam = (lambda * tr0) / K;
  for (let j = 0; j < K; j++) G[j][j] += lam;
  const Gi = invert(G)!;
  const coef = (y: ArrayLike<number>) => {
    const yc = centre(y);
    const Mty = M.map((m) => {
      let s = 0;
      for (let i = 0; i < nScans; i++) s += m[i] * yc[i];
      return s;
    });
    return Gi.map((row) => row.reduce((s, v, j) => s + v * Mty[j], 0));
  };
  const f = ((y: ArrayLike<number>) => {
    const a = coef(y);
    const out = new Float64Array(nF);
    for (let j = 0; j < K; j++) {
      const aj = a[j];
      const b = B[j];
      for (let i = 0; i < nF; i++) out[i] += aj * b[i];
    }
    return out;
  }) as Deconvolver;
  f.predict = (y) => {
    const a = coef(y);
    const out = new Float64Array(nScans);
    for (let j = 0; j < K; j++) for (let i = 0; i < nScans; i++) out[i] += a[j] * M[j][i];
    return out;
  };
  deconvCache.set(key, f);
  return f;
}

/* ------------------------------------------------------------------ PPI */

/** Order of the autoregressive prewhitening in the PPI models. */
export const PPI_AR_ORDER = 3;

export type PpiMethod = 'gppi' | 'ppi' | 'ppiNoDeconv' | 'ppiNoTask';

export const PPI_LABELS: Record<PpiMethod, string> = {
  gppi: 'Generalized PPI (deconvolved)',
  ppi: 'Standard PPI (deconvolved)',
  ppiNoDeconv: 'PPI without deconvolution',
  ppiNoTask: 'PPI without the task regressor',
};

export interface PpiResult {
  /** Interaction estimate (A minus B coupling, in target units per seed unit). */
  est: number;
  t: number;
  p: number;
  df: number;
  /** The interaction regressor(s) used, sampled at the TR. */
  regressors: Float64Array[];
}

interface DesignCache {
  boxA: Float64Array;
  boxB: Float64Array;
  convA: Float64Array;
  convB: Float64Array;
  drift: Column[];
  trials: Float64Array[];
}
const designCache = new WeakMap<TaskDesign, DesignCache>();
function cached(d: TaskDesign): DesignCache {
  let c = designCache.get(d);
  if (!c) {
    const k = kernel(d.tr / d.sub, 0);
    const conv = (x: Float64Array) => sampleEvery(convolve(x, k), d.sub, d.nScans);
    const boxA = boxcar(d, 0);
    const boxB = boxcar(d, 1);
    const trials = d.events.map((_, j) =>
      conv(
        boxcar(
          d,
          -1,
          d.events.map((__, i) => (i === j ? 1 : 0)),
        ),
      ),
    );
    c = { boxA, boxB, convA: conv(boxA), convB: conv(boxB), drift: cosineDrift(d.nScans, d.tr), trials };
    designCache.set(d, c);
  }
  return c;
}

/** Task regressors of a design (canonical HRF), sampled at the TR. */
export function taskRegressors(d: TaskDesign): { a: Float64Array; b: Float64Array } {
  const c = cached(d);
  return { a: c.convA, b: c.convB };
}

export function ppiTest(run: CouplingRun, method: PpiMethod, deconv?: Deconvolver, arOrder = PPI_AR_ORDER): PpiResult {
  const d = run.design;
  const c = cached(d);
  const k = kernel(d.tr / d.sub, 0);
  const conv = (x: Float64Array) => sampleEvery(convolve(x, k), d.sub, d.nScans);
  const n = d.nScans;
  const base: Column[] = [constant(n), ...c.drift, run.seed];
  let X: Column[];
  let regs: Float64Array[];
  let cvec: number[];
  const nf = c.boxA.length;
  const psych = Float64Array.from({ length: nf }, (_, i) => c.boxA[i] - c.boxB[i]);
  const convP = Float64Array.from({ length: n }, (_, i) => c.convA[i] - c.convB[i]);
  if (method === 'ppiNoDeconv') {
    const ys = centre(run.seed);
    const pc = centre(convP);
    regs = [Float64Array.from({ length: n }, (_, i) => ys[i] * pc[i])];
    X = [...base, convP, regs[0]];
  } else {
    const dec = deconv ?? makeDeconvolver(n, d.tr, d.sub);
    const s = dec(run.seed);
    if (method === 'gppi') {
      regs = [conv(Float64Array.from(s, (v, i) => v * c.boxA[i])), conv(Float64Array.from(s, (v, i) => v * c.boxB[i]))];
      X = [...base, c.convA, c.convB, ...regs];
    } else {
      regs = [conv(Float64Array.from(s, (v, i) => v * psych[i]))];
      X = method === 'ppi' ? [...base, convP, regs[0]] : [...base, regs[0]];
    }
  }
  cvec = new Array(X.length).fill(0);
  if (method === 'gppi') {
    cvec[X.length - 2] = 1;
    cvec[X.length - 1] = -1;
  } else cvec[X.length - 1] = 1;
  const { fit } = prewhitenedFit(X, run.target, arOrder);
  const r = contrast(fit, cvec);
  return { est: r.est, t: r.t, p: tP(r.t, fit.df), df: fit.df, regressors: regs };
}

/* ------------------------------------------------------------------ beta series */

export type TrialMethod = 'lss' | 'lsa';

const weightCache = new WeakMap<TaskDesign, Partial<Record<TrialMethod, Float64Array[]>>>();

/** Row j of (XᵀX)⁻¹Xᵀ: the weights that give the j-th estimate as a dot product with the data. */
function estimatorRow(X: Column[], j: number): Float64Array | null {
  const inv = invert(gram(X));
  if (!inv) return null;
  const n = X[0].length;
  const w = new Float64Array(n);
  for (let k = 0; k < X.length; k++) {
    const c = inv[j][k];
    const x = X[k];
    for (let i = 0; i < n; i++) w[i] += c * x[i];
  }
  return w;
}

/** Per-trial estimator weights of a design (computed once; the estimates are then dot products). */
function trialWeights(d: TaskDesign, method: TrialMethod): Float64Array[] {
  let m = weightCache.get(d);
  if (!m) weightCache.set(d, (m = {}));
  if (m[method]) return m[method]!;
  const c = cached(d);
  const n = d.nScans;
  const base: Column[] = [constant(n), ...c.drift];
  let out: Float64Array[];
  if (method === 'lsa') {
    const X = [...base, ...c.trials];
    const inv = invert(gram(X));
    out = c.trials.map((_, t) => {
      const w = new Float64Array(n);
      if (!inv) return w.fill(NaN);
      const j = base.length + t;
      for (let k = 0; k < X.length; k++) {
        const cc = inv[j][k];
        const x = X[k];
        for (let i = 0; i < n; i++) w[i] += cc * x[i];
      }
      return w;
    });
  } else {
    const all = new Float64Array(n);
    for (const t of c.trials) for (let i = 0; i < n; i++) all[i] += t[i];
    out = c.trials.map(
      (t) => estimatorRow([...base, t, Float64Array.from(all, (v, i) => v - t[i])], base.length) ?? new Float64Array(n).fill(NaN),
    );
  }
  m[method] = out;
  return out;
}

/** Single-trial estimates for one region: LSS (one model per trial) or LSA (one regressor per trial). */
export function trialBetas(y: ArrayLike<number>, d: TaskDesign, method: TrialMethod): number[] {
  return trialWeights(d, method).map((w) => {
    let s = 0;
    for (let i = 0; i < w.length; i++) s += w[i] * y[i];
    return s;
  });
}

export interface CorrDiff {
  rA: number;
  rB: number;
  /** Fisher z test of rA − rB. */
  z: number;
  p: number;
  nA: number;
  nB: number;
}

const fisher = (r: number) => Math.atanh(Math.max(-0.999999, Math.min(0.999999, r)));

function corrDiff(a: number[][], b: number[][]): CorrDiff {
  const rA = corr(a[0], a[1]);
  const rB = corr(b[0], b[1]);
  const nA = a[0].length;
  const nB = b[0].length;
  const z = (fisher(rA) - fisher(rB)) / Math.sqrt(1 / Math.max(1, nA - 3) + 1 / Math.max(1, nB - 3));
  return { rA, rB, z, p: zP(z), nA, nB };
}

export interface BetaSeries extends CorrDiff {
  seedBetas: number[];
  targetBetas: number[];
}

export function betaSeriesTest(run: CouplingRun, method: TrialMethod): BetaSeries {
  const d = run.design;
  const sb = trialBetas(run.seed, d, method);
  const tb = trialBetas(run.target, d, method);
  const idx = (cond: 0 | 1) => d.events.map((e, i) => (e.cond === cond ? i : -1)).filter((i) => i >= 0);
  const pick = (ix: number[]) => [ix.map((i) => sb[i]), ix.map((i) => tb[i])];
  return { ...corrDiff(pick(idx(0)), pick(idx(1))), seedBetas: sb, targetBetas: tb };
}

/* ------------------------------------------------------------------ task-regressed residual correlation */

/**
 * Correlation of the residuals of both regions after removing the task responses (canonical HRF) and drifts,
 * computed separately over the volumes dominated by each condition (convolved regressor above half its
 * maximum and larger than the other condition's). The Fisher test treats volumes as independent.
 */
export function residualCorrTest(run: CouplingRun): CorrDiff {
  const d = run.design;
  const c = cached(d);
  const n = d.nScans;
  const X: Column[] = [constant(n), ...c.drift, c.convA, c.convB];
  const inv = invert(gram(X))!;
  const res = (y: Float64Array) => {
    const b = ols(X, y, inv).beta;
    return Float64Array.from(y, (v, i) => v - X.reduce((s, x, j) => s + b[j] * x[i], 0));
  };
  const rs = res(run.seed);
  const rt = res(run.target);
  const mA = Math.max(...c.convA);
  const mB = Math.max(...c.convB);
  const a: number[][] = [[], []];
  const b: number[][] = [[], []];
  for (let i = 0; i < n; i++) {
    if (c.convA[i] > 0.5 * mA && c.convA[i] > c.convB[i]) {
      a[0].push(rs[i]);
      a[1].push(rt[i]);
    } else if (c.convB[i] > 0.5 * mB && c.convB[i] > c.convA[i]) {
      b[0].push(rs[i]);
      b[1].push(rt[i]);
    }
  }
  return corrDiff(a, b);
}

/* ------------------------------------------------------------------ arena */

export type TaskConnMethod = 'ppi' | 'gppi' | 'ppiNoDeconv' | 'bsLss' | 'bsLsa' | 'resid';

export const TASK_CONN_METHODS: { id: TaskConnMethod; label: string; detail: string }[] = [
  { id: 'ppi', label: 'Standard PPI', detail: 'Deconvolved seed × (A − B), with the seed and A − B task regressors.' },
  { id: 'gppi', label: 'Generalized PPI', detail: 'One deconvolved interaction per condition, with both task regressors; contrast A − B.' },
  { id: 'ppiNoDeconv', label: 'PPI without deconvolution', detail: 'Seed BOLD × convolved (A − B).' },
  { id: 'bsLss', label: 'Beta series (LSS)', detail: 'Correlation of single-trial estimates across A trials vs across B trials.' },
  { id: 'bsLsa', label: 'Beta series (LSA)', detail: 'The same with one regressor per trial in a single model.' },
  { id: 'resid', label: 'Residual correlation', detail: 'Correlation of task-regressed residuals in A-dominated vs B-dominated volumes.' },
];

/** Signed test of one method on one run: positive z/t means more coupling in A. */
export function methodTest(run: CouplingRun, m: TaskConnMethod): { stat: number; p: number } {
  switch (m) {
    case 'ppi':
    case 'gppi':
    case 'ppiNoDeconv': {
      const r = ppiTest(run, m);
      return { stat: r.t, p: r.p };
    }
    case 'bsLss':
    case 'bsLsa': {
      const r = betaSeriesTest(run, m === 'bsLss' ? 'lss' : 'lsa');
      return { stat: r.z, p: r.p };
    }
    case 'resid': {
      const r = residualCorrTest(run);
      return { stat: r.z, p: r.p };
    }
  }
}

export interface ArenaScenario {
  kind: DesignKind;
  /** HRF delay of the target relative to canonical (s). */
  shiftTarget: number;
  shiftSeed?: number;
  /** Coupling increase during A when present. */
  dc: number;
  /** Shared fluctuations in both regions. */
  shared?: number;
}

export interface ArenaTally {
  /** Runs with a real coupling increase detected (p < 0.05, positive). */
  hits: number;
  /** Runs without a coupling change flagged (p < 0.05, either sign). */
  falseAlarms: number;
  n: number;
  meanStatTrue: number;
  meanStatNull: number;
}

/**
 * Simulate run `i` of a scenario, with (`present`) or without a coupling change. Seeds differ per run but are
 * shared across methods, so every method sees the same data.
 */
const scenarioDesigns = new Map<DesignKind, TaskDesign>();
/** One design per kind, shared by all simulated participants (as when everyone does the same task). */
export function scenarioDesign(kind: DesignKind): TaskDesign {
  if (!scenarioDesigns.has(kind)) scenarioDesigns.set(kind, taskDesign(kind, 11));
  return scenarioDesigns.get(kind)!;
}

export function arenaRun(s: ArenaScenario, i: number, present: boolean): CouplingRun {
  const design = scenarioDesign(s.kind);
  return simulateCoupling(design, {
    dc: present ? s.dc : 0,
    shiftTarget: s.shiftTarget,
    shiftSeed: s.shiftSeed ?? 0,
    shared: s.shared ?? 0,
    seed: (present ? 5000 : 9000) + i,
  });
}

/* ------------------------------------------------------------------ directed coupling (effective connectivity) */

export interface DirectedOptions {
  tr: number;
  /** Run length in seconds. */
  duration?: number;
  /** Neural lag of the A → B influence (s). */
  lag: number;
  /** Fraction of B's neural variance that comes from A (0–1); 0 = independent regions. */
  strength: number;
  /** HRF delay of region B relative to A (s); negative = B's HRF peaks earlier. */
  shiftB: number;
  /** Measurement noise SD relative to the noiseless BOLD SD. */
  noise?: number;
  seed?: number;
}

const DT_DIRECTED = 0.05;
const convCache = new Map<string, (u: ArrayLike<number>) => Float64Array>();

/** Two BOLD series sampled at the TR (z-scored, plus noise) for a directed A → B neural influence. */
export function simulateDirected(o: DirectedOptions): { a: Float64Array; b: Float64Array } {
  const dur = o.duration ?? 600;
  const dt = DT_DIRECTED;
  const nF = Math.round(dur / dt);
  const step = Math.round(o.tr / dt);
  const nS = Math.floor(nF / step);
  const { randn } = rng((o.seed ?? 1) * 104729 + 7);
  // Neural activity: fluctuations with a 0.5-s time constant.
  const xa = arFluct(nF, dt, 0.5, randn);
  const own = arFluct(nF, dt, 0.5, randn);
  const lagN = Math.round(o.lag / dt);
  const w = Math.sqrt(Math.max(0, Math.min(1, o.strength)));
  const xb = Float64Array.from({ length: nF }, (_, i) => w * (i - lagN >= 0 ? xa[i - lagN] : 0) + Math.sqrt(1 - w * w) * own[i]);
  const conv = (shift: number) => {
    const key = `${nF}|${shift}`;
    if (!convCache.has(key)) {
      const kk = hrfKernel(dt, shift);
      const c = fftConvolver(nF, kk);
      // Normalize the FFT convolver's gain once using a constant input.
      const gain = c(new Float64Array(nF).fill(1))[nF - 1];
      convCache.set(key, (u) => c(u).map((v) => v / gain));
    }
    return convCache.get(key)!;
  };
  // Discard the first 32 s so that both series start in steady state.
  const skip = Math.round(32 / o.tr);
  const sample = (x: Float64Array) => zscore(sampleEvery(x, step, nS).slice(skip));
  const noise = o.noise ?? 0.3;
  const { randn: rn } = rng((o.seed ?? 1) * 7 + 3);
  const a = sample(conv(0)(xa)).map((v) => v + noise * rn());
  const b = sample(conv(o.shiftB)(xb)).map((v) => v + noise * rn());
  return { a, b };
}

export interface GrangerResult {
  /** F test that past A improves the prediction of B (A → B), and the reverse. */
  fAB: number;
  pAB: number;
  fBA: number;
  pBA: number;
  /** Difference of the log variance ratios (positive = A → B dominates). */
  index: number;
}

/** Bivariate Granger causality with an autoregressive model of order p (lags in TRs). */
export function granger(a: ArrayLike<number>, b: ArrayLike<number>, p = 1): GrangerResult {
  const n = a.length;
  const m = n - p;
  const lagged = (x: ArrayLike<number>, k: number) => Float64Array.from({ length: m }, (_, i) => x[i + p - k]);
  const one = (target: ArrayLike<number>, self: ArrayLike<number>, other: ArrayLike<number>) => {
    const y = Float64Array.from({ length: m }, (_, i) => target[i + p]);
    const Xr: Column[] = [constant(m)];
    for (let k = 1; k <= p; k++) Xr.push(lagged(self, k));
    const Xf = [...Xr];
    for (let k = 1; k <= p; k++) Xf.push(lagged(other, k));
    const fr = ols(Xr, y);
    const ff = ols(Xf, y);
    const C = Array.from({ length: p }, (_, r) => {
      const c = new Array(Xf.length).fill(0);
      c[Xr.length + r] = 1;
      return c;
    });
    const F = fContrast(ff, C);
    return { F: F.F, p: F.p, lr: Math.log((fr.sigma2 * fr.df) / (ff.sigma2 * ff.df)) };
  };
  const ab = one(b, b, a);
  const ba = one(a, a, b);
  return { fAB: ab.F, pAB: ab.p, fBA: ba.F, pBA: ba.p, index: ab.lr - ba.lr };
}

export interface DirectedTally {
  n: number;
  /** Runs where only A → B is significant (p < 0.05), only B → A, both, neither. */
  ab: number;
  ba: number;
  both: number;
  neither: number;
  meanIndex: number;
  /** Mean lag-0 correlation of the two BOLD series. */
  meanR: number;
}

export function directedTally(o: DirectedOptions, nSim: number, start = 0): DirectedTally {
  const t: DirectedTally = { n: 0, ab: 0, ba: 0, both: 0, neither: 0, meanIndex: 0, meanR: 0 };
  for (let i = start; i < start + nSim; i++) {
    const { a, b } = simulateDirected({ ...o, seed: (o.seed ?? 1) * 1000 + i });
    const g = granger(a, b, 1);
    const sab = g.pAB < 0.05;
    const sba = g.pBA < 0.05;
    if (sab && sba) t.both++;
    else if (sab) t.ab++;
    else if (sba) t.ba++;
    else t.neither++;
    t.meanIndex += g.index;
    t.meanR += corr(a, b);
    t.n++;
  }
  t.meanIndex /= t.n;
  t.meanR /= t.n;
  return t;
}

export function mergeTallies(a: DirectedTally, b: DirectedTally): DirectedTally {
  const n = a.n + b.n;
  return {
    n,
    ab: a.ab + b.ab,
    ba: a.ba + b.ba,
    both: a.both + b.both,
    neither: a.neither + b.neither,
    meanIndex: n ? (a.meanIndex * a.n + b.meanIndex * b.n) / n : 0,
    meanR: n ? (a.meanR * a.n + b.meanR * b.n) / n : 0,
  };
}

export { fCdf };

// ---------------------------------------------------------------------------
// DCM-style model comparison (a deterministic toy, not SPM's DCM)
// ---------------------------------------------------------------------------

/**
 * Two-region deterministic neural model, dx/dt = -x/tau + coupling + input,
 * integrated with Euler steps on the design's fine grid. 'f': the task input
 * drives region A and A drives B. 'b': the input drives B and B drives A.
 * `mod` is the bilinear term: the coupling is multiplied by (1 + mod) during
 * condition A trials.
 */
export type DcmDirection = 'f' | 'b';

export interface DcmNeural {
  a: Float64Array;
  b: Float64Array;
}

export function dcmNeural(d: TaskDesign, dir: DcmDirection, tau = 1, mod = 0): DcmNeural {
  const dt = d.tr / d.sub;
  const n = d.nScans * d.sub;
  const u = boxcar(d, -1);
  const uA = boxcar(d, 0);
  const up = new Float64Array(n);
  const down = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    up[i] = up[i - 1] + dt * (-up[i - 1] / tau + u[i - 1]);
    down[i] = down[i - 1] + dt * (-down[i - 1] / tau + (1 + mod * uA[i - 1]) * up[i - 1]);
  }
  return dir === 'f' ? { a: up, b: down } : { a: down, b: up };
}

export interface DcmSimOptions {
  dir: DcmDirection;
  tau?: number;
  mod?: number;
  /** Shift of region B's HRF in seconds (A always uses the canonical HRF). */
  shiftB?: number;
  /** Noise SD relative to the SD of each region's BOLD signal. */
  noise?: number;
  seed?: number;
}

const dcmPredCache = new WeakMap<TaskDesign, Map<string, Float64Array>>();

/** Sampled BOLD prediction of a fine-grid neural series with an HRF shifted by `shift` s. */
function boldOf(d: TaskDesign, x: Float64Array, shift: number): Float64Array {
  const dt = d.tr / d.sub;
  const k = hrfKernel(dt, shift);
  return sampleEvery(convolve(x, k), d.sub, d.nScans);
}

export function simulateDcm(d: TaskDesign, o: DcmSimOptions): { a: Float64Array; b: Float64Array } {
  const x = dcmNeural(d, o.dir, o.tau ?? 1, o.mod ?? 0);
  const { randn } = rng((o.seed ?? 1) * 3571 + 11);
  const noise = o.noise ?? 1;
  const make = (s: Float64Array) => {
    const z = zscore(s);
    return z.map((v) => v + noise * randn());
  };
  return { a: make(boldOf(d, x.a, 0)), b: make(boldOf(d, x.b, o.shiftB ?? 0)) };
}

/** Delays (s) searched for each region's HRF when the fit estimates them. */
export const DCM_DELAYS = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];

export interface DcmFit {
  /** Residual sum of squares over both regions and the delays chosen for A and B. */
  rss: number;
  delayA: number;
  delayB: number;
  fitA: Float64Array;
  fitB: Float64Array;
}

function fitRegion(d: TaskDesign, y: Float64Array, x: Float64Array, key: string, delays: number[]) {
  let cache = dcmPredCache.get(d);
  if (!cache) dcmPredCache.set(d, (cache = new Map()));
  const drift = cosineDrift(d.nScans, d.tr);
  let best = { rss: Infinity, delay: 0, fit: new Float64Array(d.nScans) };
  for (const s of delays) {
    const k = `${key}|${s}`;
    if (!cache.has(k)) cache.set(k, boldOf(d, x, s));
    const X: Column[] = [cache.get(k)!, constant(d.nScans), ...drift];
    const f = ols(X, y);
    const rss = f.sigma2 * f.df;
    if (rss < best.rss) {
      const fit = new Float64Array(d.nScans);
      X.forEach((c, j) => {
        for (let i = 0; i < d.nScans; i++) fit[i] += f.beta[j] * c[i];
      });
      best = { rss, delay: s, fit };
    }
  }
  return best;
}

/**
 * Fit one direction model to the two regional series. Scale, offset and drift
 * are free for each region; `estimateDelay` lets each region's HRF shift by
 * up to 2 s, the way DCM estimates regional haemodynamics.
 */
export function fitDcm(
  d: TaskDesign,
  y: { a: Float64Array; b: Float64Array },
  dir: DcmDirection,
  estimateDelay: boolean,
  tau = 1,
  mod = 0,
): DcmFit {
  const x = dcmNeural(d, dir, tau, mod);
  const delays = estimateDelay ? DCM_DELAYS : [0];
  const fa = fitRegion(d, y.a, x.a, `${dir}|${tau}|${mod}|a`, delays);
  const fb = fitRegion(d, y.b, x.b, `${dir}|${tau}|${mod}|b`, delays);
  return { rss: fa.rss + fb.rss, delayA: fa.delay, delayB: fb.delay, fitA: fa.fit, fitB: fb.fit };
}

/**
 * Approximate log Bayes factor of model 1 over model 2 from the BIC (both
 * models have the same number of parameters, so it reduces to the ratio of
 * residual sums of squares over the 2n observations).
 */
export function logBayesFactor(rss1: number, rss2: number, nObs: number): number {
  return -(nObs / 2) * Math.log(rss1 / rss2);
}

export interface DcmCompare {
  logBF: number;
  forward: DcmFit;
  backward: DcmFit;
}

export function compareDirections(d: TaskDesign, y: { a: Float64Array; b: Float64Array }, estimateDelay: boolean, tau = 1): DcmCompare {
  const forward = fitDcm(d, y, 'f', estimateDelay, tau);
  const backward = fitDcm(d, y, 'b', estimateDelay, tau);
  return { logBF: logBayesFactor(forward.rss, backward.rss, 2 * d.nScans), forward, backward };
}

export interface DcmTally {
  n: number;
  /** Runs with log BF > 3 for the true model, < -3 (wrong model), or in between. */
  right: number;
  wrong: number;
  unsure: number;
  meanLogBF: number;
}

export function dcmTally(d: TaskDesign, o: DcmSimOptions, estimateDelay: boolean, nSim: number, start = 0): DcmTally {
  const t: DcmTally = { n: 0, right: 0, wrong: 0, unsure: 0, meanLogBF: 0 };
  for (let i = start; i < start + nSim; i++) {
    const y = simulateDcm(d, { ...o, seed: (o.seed ?? 1) * 1000 + i });
    const c = compareDirections(d, y, estimateDelay, o.tau ?? 1);
    const lbf = o.dir === 'f' ? c.logBF : -c.logBF;
    if (lbf > 3) t.right++;
    else if (lbf < -3) t.wrong++;
    else t.unsure++;
    t.meanLogBF += lbf;
    t.n++;
  }
  t.meanLogBF /= t.n;
  return t;
}

// ---------------------------------------------------------------------------
// Granger causality for every pair of regions (order 1, closed form)
// ---------------------------------------------------------------------------

export interface GrangerMatrix {
  n: number;
  /** log(RSS restricted / RSS full) for source i → target j, stored at [i * n + j]. */
  lr: Float64Array;
  /** p value of the F test for i → j at [i * n + j]. */
  p: Float64Array;
}

/**
 * Order-1 Granger tests for all ordered pairs, from lag-0 and lag-1 covariances
 * (equivalent to `granger(x_i, x_j, 1)` for every pair, much faster).
 */
export function grangerMatrix(series: ArrayLike<number>[]): GrangerMatrix {
  const N = series.length;
  const T = series[0].length;
  const m = T - 1;
  const cur = series.map((x) => centre(Array.from({ length: m }, (_, t) => x[t + 1])));
  const lag = series.map((x) => centre(Array.from({ length: m }, (_, t) => x[t])));
  const dot = (a: Float64Array, b: Float64Array) => {
    let s = 0;
    for (let t = 0; t < m; t++) s += a[t] * b[t];
    return s;
  };
  const L = new Float64Array(N * N); // lag-window covariances
  const C = new Float64Array(N * N); // C[j * N + i] = cur_j · lag_i
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      if (j >= i) L[i * N + j] = L[j * N + i] = dot(lag[i], lag[j]);
      C[j * N + i] = dot(cur[j], lag[i]);
    }
  const lr = new Float64Array(N * N);
  const p = new Float64Array(N * N).fill(1);
  const df2 = m - 3;
  for (let j = 0; j < N; j++) {
    const syy = dot(cur[j], cur[j]);
    const a = C[j * N + j];
    const ljj = L[j * N + j];
    const rssR = syy - (a * a) / ljj;
    for (let i = 0; i < N; i++) {
      if (i === j) continue;
      const b = C[j * N + i];
      const lii = L[i * N + i];
      const lji = L[j * N + i];
      const det = ljj * lii - lji * lji;
      const rssF = syy - (a * a * lii - 2 * a * b * lji + b * b * ljj) / det;
      lr[i * N + j] = Math.log(rssR / rssF);
      const F = (rssR - rssF) / (rssF / df2);
      p[i * N + j] = 1 - fCdf(F, 1, df2);
    }
  }
  return { n: N, lr, p };
}
