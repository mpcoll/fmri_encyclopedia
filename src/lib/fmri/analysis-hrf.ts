/**
 * Simulations for the HRF-modelling, model-based, adaptation and ROI pages: regressors built from
 * arbitrary response kernels (canonical HRF, its derivatives, shifted or stretched "true" responses,
 * FIR bins), F and t critical values, a Rescorla–Wagner learner, a population model of fMRI
 * adaptation, and an ROI-selection simulation. Amplitudes are illustrative.
 */
import { SPM_HRF, hrfValue, type StimEvent } from './hrf';
import { gram, invert, ols, rng, type Column, type Fit } from './glm';

/* ---------- Kernels and regressors ---------- */

const PEAK_T = (() => {
  let best = 0;
  let bt = 0;
  for (let t = 0; t <= 20; t += 0.01) {
    const v = hrfValue(t, SPM_HRF);
    if (v > best) {
      best = v;
      bt = t;
    }
  }
  return { value: best, time: bt };
})();

/** SPM canonical HRF scaled to a peak of 1. */
export function canonical(t: number): number {
  return t <= 0 ? 0 : hrfValue(t, SPM_HRF) / PEAK_T.value;
}

/** Time to peak of the canonical HRF (s). */
export const CANONICAL_PEAK = PEAK_T.time;

/**
 * A "true" response: the canonical shape delayed by `shift` seconds and stretched in time by
 * `width` (1 = canonical), peak 1. Stretching widens the response and delays its peak.
 */
export function trueResponse(shift: number, width: number): (t: number) => number {
  return (t: number) => canonical((t - shift) / width);
}

/** Temporal derivative of the canonical HRF, as in SPM and Nilearn (finite difference, 1-s step scaled). */
export function temporalDerivative(t: number): number {
  return canonical(t) - canonical(t - 1);
}

/** Dispersion derivative: change of the canonical HRF with a 1 % change of its dispersion. */
export function dispersionDerivative(t: number): number {
  const p = { ...SPM_HRF, dispersion: SPM_HRF.dispersion * 1.01 };
  return (canonical(t) - (t <= 0 ? 0 : hrfValue(t, p) / PEAK_T.value)) * 50;
}

/** Regressor sampled at scan times s·TR: events (boxcars) convolved with kernel k on a fine grid. */
export function kernelRegressor(events: StimEvent[], tr: number, nScans: number, k: (t: number) => number, dt = 0.1): Column {
  const kLen = Math.round(32 / dt);
  const kern = Float64Array.from({ length: kLen }, (_, i) => k(i * dt));
  const out = new Float64Array(nScans);
  for (const e of events) {
    const a = e.amplitude ?? 1;
    // The response to an event of duration D is the kernel averaged over the event (so a 1-s event of
    // a peak-1 kernel peaks near 1); zero-duration events use the kernel itself.
    const nSub = Math.max(1, Math.round(e.duration / dt));
    for (let s = 0; s < nScans; s++) {
      const t = s * tr;
      let acc = 0;
      for (let j = 0; j < nSub; j++) {
        const lag = t - (e.onset + j * dt);
        if (lag < 0 || lag >= 32) continue;
        acc += kern[Math.min(kLen - 1, Math.round(lag / dt))];
      }
      out[s] += (a * acc) / nSub;
    }
  }
  return out;
}

/** FIR basis with bins of one TR, onsets assumed on the TR grid. */
export function firColumns(onsets: number[], tr: number, nScans: number, nBins: number): Column[] {
  return Array.from({ length: nBins }, (_, d) => {
    const c = new Float64Array(nScans);
    for (const o of onsets) {
      const i = Math.round(o / tr) + d;
      if (i >= 0 && i < nScans) c[i] += 1;
    }
    return c;
  });
}

/* ---------- Distributions ---------- */

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 300;
  const EPS = 3e-14;
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function logGammaFn(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  let ser = 1.000000000190015;
  for (const cj of c) ser += cj / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** Regularized incomplete beta function I_x(a, b). */
export function incBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGammaFn(a + b) - logGammaFn(a) - logGammaFn(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Upper-tail probability of an F(d1, d2) statistic. */
export function fSurvival(f: number, d1: number, d2: number): number {
  if (f <= 0) return 1;
  return incBeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2);
}

/** Upper-tail probability of a t(df) statistic (one-sided). */
export function tSurvival(t: number, df: number): number {
  const p = 0.5 * incBeta(df / (df + t * t), df / 2, 0.5);
  return t >= 0 ? p : 1 - p;
}

/** Critical value with upper-tail probability alpha, by bisection on a survival function. */
function critical(surv: (x: number) => number, alpha: number): number {
  let lo = 0;
  let hi = 1;
  while (surv(hi) > alpha) hi *= 2;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (surv(mid) > alpha) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export const fCritical = (alpha: number, d1: number, d2: number) => critical((f) => fSurvival(f, d1, d2), alpha);
export const tCritical = (alpha: number, df: number) => critical((t) => tSurvival(t, df), alpha);

/** F statistic for the hypothesis that the coefficients in `idx` are all zero. */
export function fStat(fit: Fit, idx: number[]): number {
  const b = idx.map((i) => fit.beta[i]);
  const C = idx.map((i) => idx.map((j) => fit.inv[i][j]));
  const Ci = invert(C);
  if (!Ci) return 0;
  let q = 0;
  for (let i = 0; i < idx.length; i++) for (let j = 0; j < idx.length; j++) q += b[i] * Ci[i][j] * b[j];
  return q / (idx.length * fit.sigma2);
}

/* ---------- HRF model comparison ---------- */

export type HrfModelId = 'canonical' | 'td' | 'tdBoost' | 'tdd' | 'fir';

export interface HrfModel {
  id: HrfModelId;
  label: string;
  short: string;
  /** Kernels of the task columns (FIR is handled separately). */
  kernels: ((t: number) => number)[];
  fir: boolean;
}

export const FIR_BINS = 12;

export const HRF_MODELS: HrfModel[] = [
  { id: 'canonical', label: 'Canonical HRF', short: 'canonical', kernels: [canonical], fir: false },
  { id: 'td', label: 'Canonical + temporal derivative (canonical β only)', short: '+ derivative, β only', kernels: [canonical, temporalDerivative], fir: false },
  { id: 'tdBoost', label: 'Canonical + temporal derivative (derivative-boosted amplitude)', short: '+ derivative, boosted', kernels: [canonical, temporalDerivative], fir: false },
  { id: 'tdd', label: 'Canonical + temporal and dispersion derivatives', short: '+ both derivatives', kernels: [canonical, temporalDerivative, dispersionDerivative], fir: false },
  { id: 'fir', label: `FIR (${FIR_BINS} bins of one TR)`, short: 'FIR', kernels: [], fir: true },
];

export interface Design {
  tr: number;
  nScans: number;
  events: StimEvent[];
  onsets: number[];
}

/** A rapid event-related design: 1-s events with SOAs of 4–10 s on the TR grid. */
export function hrfDesign(seed = 3, tr = 2, nScans = 240): Design {
  const { rand } = rng(seed);
  const onsets: number[] = [];
  let t = 8;
  while (t < nScans * tr - 30) {
    onsets.push(t);
    t += tr * (2 + Math.floor(rand() * 4));
  }
  return { tr, nScans, onsets, events: onsets.map((o) => ({ onset: o, duration: 1 })) };
}

export interface PreparedModel {
  model: HrfModel;
  X: Column[];
  inv: number[][];
  /** Indices of the task columns in X. */
  task: number[];
  /** Fine-grid shapes of each task column's single-event response (for reconstruction). */
  shapes: number[][];
  shapeT: number[];
}

export function prepareModels(d: Design): PreparedModel[] {
  const shapeT = Array.from({ length: 321 }, (_, i) => i * 0.1);
  return HRF_MODELS.map((m) => {
    let task: Column[];
    let shapes: number[][];
    if (m.fir) {
      task = firColumns(d.onsets, d.tr, d.nScans, FIR_BINS);
      shapes = [];
    } else {
      task = m.kernels.map((k) => kernelRegressor(d.events, d.tr, d.nScans, k));
      // Shapes of a 1-s event's response under each kernel.
      shapes = m.kernels.map((k) => shapeT.map((t) => singleEvent(k, t)));
    }
    const X = [...task, new Float64Array(d.nScans).fill(1)];
    const inv = invert(gram(X));
    if (!inv) throw new Error('singular');
    return { model: m, X, inv, task: task.map((_, i) => i), shapes, shapeT };
  });
}

/** Response at time t to a 1-s event under kernel k (average over the event). */
export function singleEvent(k: (t: number) => number, t: number, duration = 1, dt = 0.1): number {
  let s = 0;
  const n = Math.round(duration / dt);
  for (let j = 0; j < n; j++) s += k(t - j * dt);
  return s / n;
}

export interface ModelEstimate {
  /** Estimated peak amplitude of the response (model-specific definition). */
  amplitude: number;
  /** Detection statistic's p value (one-sided t for single-column tests, F otherwise). */
  p: number;
  /** Estimated time to peak (s), or NaN if the model fixes it. */
  ttp: number;
  /** Reconstructed single-event response on the model's time grid. */
  curve: { t: number[]; y: number[] };
}

/** Fit one prepared model to a time series and summarize it. */
export function estimate(pm: PreparedModel, y: ArrayLike<number>, tr: number): ModelEstimate {
  const fit = ols(pm.X, y, pm.inv);
  const m = pm.model;
  if (m.fir) {
    const b = pm.task.map((i) => fit.beta[i]);
    let k = 0;
    for (let i = 1; i < b.length; i++) if (b[i] > b[k]) k = i;
    const t = b.map((_, i) => i * tr);
    return { amplitude: b[k], p: fSurvival(fStat(fit, pm.task), pm.task.length, fit.df), ttp: k * tr, curve: { t, y: b } };
  }
  const curveY = pm.shapeT.map((_, j) => pm.task.reduce((s, i) => s + fit.beta[i] * pm.shapes[i][j], 0));
  let k = 0;
  for (let j = 1; j < curveY.length; j++) if (curveY[j] > curveY[k]) k = j;
  const peakCanon = Math.max(...pm.shapes[0]);
  if (m.id === 'canonical' || m.id === 'td') {
    const se = Math.sqrt(fit.sigma2 * fit.inv[0][0]);
    return {
      amplitude: fit.beta[0] * peakCanon,
      p: tSurvival(fit.beta[0] / se, fit.df),
      ttp: m.id === 'td' ? pm.shapeT[k] : NaN,
      curve: { t: pm.shapeT, y: curveY },
    };
  }
  if (m.id === 'tdBoost') {
    // Calhoun et al. (2004): combine canonical and derivative betas into one amplitude, scaled by
    // the norms of the two regressors, signed by the canonical beta.
    const n0 = norm(pm.X[0]);
    const n1 = norm(pm.X[1]);
    const amp = Math.sign(fit.beta[0]) * Math.sqrt(fit.beta[0] ** 2 + (fit.beta[1] * n1 / n0) ** 2);
    return { amplitude: amp * peakCanon, p: fSurvival(fStat(fit, pm.task), pm.task.length, fit.df), ttp: pm.shapeT[k], curve: { t: pm.shapeT, y: curveY } };
  }
  return { amplitude: curveY[k], p: fSurvival(fStat(fit, pm.task), pm.task.length, fit.df), ttp: pm.shapeT[k], curve: { t: pm.shapeT, y: curveY } };
}

function norm(x: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < x.length; i++) m += x[i] / x.length;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2;
  return Math.sqrt(s);
}

/** True single-event response (1-s event) to a shifted/stretched HRF, peak value. */
export function truePeak(shift: number, width: number): { value: number; time: number } {
  const k = trueResponse(shift, width);
  let best = -Infinity;
  let bt = 0;
  for (let t = 0; t <= 32; t += 0.1) {
    const v = singleEvent(k, t);
    if (v > best) {
      best = v;
      bt = t;
    }
  }
  return { value: best, time: bt };
}

export interface ArenaResult {
  id: HrfModelId;
  /** Share of single-participant tests significant at p < alpha. */
  power: number;
  /** Mean amplitude estimate relative to the true peak. */
  bias: number;
  /** SD of amplitude estimates relative to the true peak. */
  sd: number;
  /** Mean group t (one-sample t on amplitude estimates). */
  groupT: number;
  /** Share of groups with one-sided p < 0.05. */
  groupPower: number;
  /** Mean absolute error of time-to-peak (s), NaN if not estimated. */
  ttpError: number;
  nTask: number;
}

/**
 * Monte Carlo comparison of HRF models: nGroups groups of nSub participants whose responses have
 * latency shift + N(0, shiftSd) and the given width, amplitude `amp` (peak, in noise SDs), white noise.
 */
export function hrfArena(opts: { shift: number; width: number; shiftSd: number; amp: number; nSub?: number; nGroups?: number; seed?: number; alpha?: number }): ArenaResult[] {
  const d = hrfDesign();
  const pms = prepareModels(d);
  const nSub = opts.nSub ?? 20;
  const nGroups = opts.nGroups ?? 15;
  const alpha = opts.alpha ?? 0.001;
  const { randn } = rng(opts.seed ?? 21);
  const acc = pms.map(() => ({ amps: [] as number[], sig: 0, ttpErr: 0, ttpN: 0, groupTs: [] as number[] }));
  for (let g = 0; g < nGroups; g++) {
    const groupAmps = pms.map(() => [] as number[]);
    for (let s = 0; s < nSub; s++) {
      const sh = opts.shift + opts.shiftSd * randn();
      const tp = truePeak(sh, opts.width);
      const x = kernelRegressor(d.events, d.tr, d.nScans, trueResponse(sh, opts.width));
      const y = Float64Array.from(x, (v) => (opts.amp * v) / tp.value + randn());
      pms.forEach((pm, mi) => {
        const e = estimate(pm, y, d.tr);
        const a = acc[mi];
        a.amps.push(opts.amp > 0 ? e.amplitude / opts.amp : e.amplitude);
        groupAmps[mi].push(e.amplitude);
        if (e.p < alpha) a.sig++;
        if (Number.isFinite(e.ttp)) {
          a.ttpErr += Math.abs(e.ttp - tp.time);
          a.ttpN++;
        }
      });
    }
    groupAmps.forEach((v, mi) => {
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
      acc[mi].groupTs.push(m / (sd / Math.sqrt(v.length)));
    });
  }
  const tc = tCritical(0.05, nSub - 1);
  return pms.map((pm, mi) => {
    const a = acc[mi];
    const n = a.amps.length;
    const m = a.amps.reduce((x, y) => x + y, 0) / n;
    const sd = Math.sqrt(a.amps.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1));
    return {
      id: pm.model.id,
      power: a.sig / n,
      bias: m,
      sd,
      groupT: a.groupTs.reduce((x, y) => x + y, 0) / a.groupTs.length,
      groupPower: a.groupTs.filter((t) => t > tc).length / a.groupTs.length,
      ttpError: a.ttpN ? a.ttpErr / a.ttpN : NaN,
      nTask: pm.task.length,
    };
  });
}

/* ---------- Model-based fMRI: Rescorla–Wagner ---------- */

export interface LearningTask {
  cue: number[];
  outcome: number[];
  reward: number[];
  tr: number;
  nScans: number;
}

/** A conditioning task: 80 trials, reward probability 0.8 that reverses to 0.2 halfway. */
export function learningTask(seed = 5): LearningTask {
  const { rand } = rng(seed);
  const cue: number[] = [];
  const outcome: number[] = [];
  const reward: number[] = [];
  let t = 6;
  for (let i = 0; i < 80; i++) {
    cue.push(t);
    const o = t + 3 + Math.round(rand() * 6) / 2;
    outcome.push(o);
    reward.push(rand() < (i < 40 ? 0.8 : 0.2) ? 1 : 0);
    t = o + 3 + Math.round(rand() * 8) / 2;
  }
  const tr = 2;
  return { cue, outcome, reward, tr, nScans: Math.ceil((t + 16) / tr) };
}

/** Rescorla–Wagner values (before each outcome) and prediction errors. */
export function rescorlaWagner(reward: number[], alpha: number, v0 = 0.5): { V: number[]; pe: number[] } {
  const V: number[] = [];
  const pe: number[] = [];
  let v = v0;
  for (const r of reward) {
    V.push(v);
    const d = r - v;
    pe.push(d);
    v += alpha * d;
  }
  return { V, pe };
}

export const centre = (a: number[]) => {
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return a.map((v) => v - m);
};

/* ---------- fMRI adaptation: population model ---------- */

export type AdaptModel = 'fatigue' | 'specific';

/**
 * Response of a voxel to S2 (feature Δ degrees from S1) after adaptation to S1, relative to its
 * unadapted response. Neurons have Gaussian tuning (SD `tuning`) with preferences spread uniformly;
 * a share `invariant` of neurons respond equally to every stimulus. Fatigue: each neuron's gain falls
 * in proportion to its response to S1. Stimulus-specific: the gain loss also requires S2 to resemble
 * S1 (Gaussian of SD `tuning / 2` in Δ), as single-cell data suggest.
 */
export function adaptedResponse(delta: number, opts: { tuning: number; strength: number; model: AdaptModel; invariant: number }): number {
  const { tuning, strength, model, invariant } = opts;
  const transfer = model === 'specific' ? Math.exp(-(delta * delta) / (2 * (tuning / 2) ** 2)) : 1;
  let num = 0;
  let den = 0;
  for (let p = -240; p <= 240; p += 1) {
    const r1 = Math.exp(-(p * p) / (2 * tuning * tuning));
    const r2 = Math.exp(-((delta - p) ** 2) / (2 * tuning * tuning));
    num += r2 * (1 - strength * r1 * transfer);
    den += r2;
  }
  const sel = num / den;
  const inv = 1 - strength * transfer;
  return (1 - invariant) * sel + invariant * inv;
}

/** Population response profile to S2 (by preferred feature), before and after adaptation. */
export function populationProfile(delta: number, opts: { tuning: number; strength: number; model: AdaptModel }) {
  const prefs = Array.from({ length: 121 }, (_, i) => -120 + 2 * i);
  const transfer = opts.model === 'specific' ? Math.exp(-(delta * delta) / (2 * (opts.tuning / 2) ** 2)) : 1;
  const before = prefs.map((p) => Math.exp(-((delta - p) ** 2) / (2 * opts.tuning ** 2)));
  const after = prefs.map((p, i) => before[i] * (1 - opts.strength * Math.exp(-(p * p) / (2 * opts.tuning ** 2)) * transfer));
  return { prefs, before, after };
}

/* ---------- ROI analysis: circularity ---------- */

export interface RoiResult {
  method: 'anatomical' | 'circular' | 'localizer' | 'loso';
  /** Mean estimate across simulated studies (effect units). */
  estimate: number;
  /** Share of studies whose ROI effect is significant (one-sided p < 0.05). */
  significant: number;
  /** Mean number of voxels selected. */
  nVox: number;
}

/**
 * nStudies simulated studies of nSub participants and a region of nVox voxels, the first nActive of
 * which carry an effect `effect` (in units of the participant-level noise SD). Voxel estimates per
 * participant: effect + participant offset (shared across voxels, SD 0.25) + voxel noise (SD 1).
 */
export function roiSimulation(opts: { effect: number; topN: number; nSub?: number; nVox?: number; nActive?: number; nStudies?: number; seed?: number }): { results: RoiResult[]; lastMap: Float64Array; lastSelected: Uint8Array } {
  const nSub = opts.nSub ?? 16;
  const nVox = opts.nVox ?? 200;
  const nActive = opts.nActive ?? 40;
  const nStudies = opts.nStudies ?? 200;
  const { randn } = rng(opts.seed ?? 31);
  const sums = { anatomical: [0, 0, 0, 0], circular: [0, 0, 0, 0], localizer: [0, 0, 0, 0], loso: [0, 0, 0, 0] };
  const tc = tCritical(0.05, nSub - 1);
  let lastMap = new Float64Array(nVox);
  let lastSelected = new Uint8Array(nVox);
  const truth = (v: number) => (v < nActive ? opts.effect : 0);
  const simulate = () => {
    const d: Float64Array[] = [];
    for (let s = 0; s < nSub; s++) {
      const off = 0.25 * randn();
      d.push(Float64Array.from({ length: nVox }, (_, v) => truth(v) + off + randn()));
    }
    return d;
  };
  const groupT = (d: Float64Array[], subs: number[]) =>
    Float64Array.from({ length: nVox }, (_, v) => {
      const x = subs.map((s) => d[s][v]);
      const m = x.reduce((a, b) => a + b, 0) / x.length;
      const sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1));
      return m / (sd / Math.sqrt(x.length));
    });
  const roiTest = (vals: number[]) => {
    const m = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / (vals.length - 1));
    return { m, sig: m / (sd / Math.sqrt(vals.length)) > tc };
  };
  const meanOver = (row: Float64Array, sel: number[]) => (sel.length ? sel.reduce((a, v) => a + row[v], 0) / sel.length : NaN);
  const all = Array.from({ length: nSub }, (_, s) => s);
  // A functional ROI: the topN voxels with the highest group t.
  const top = (t: Float64Array) =>
    Array.from(t, (v, i) => [v, i] as const)
      .sort((a, b) => b[0] - a[0])
      .slice(0, opts.topN)
      .map((x) => x[1]);
  for (let st = 0; st < nStudies; st++) {
    const main = simulate();
    const loc = simulate();
    // Anatomical ROI: every voxel of the region.
    const allVox = Array.from({ length: nVox }, (_, v) => v);
    const add = (key: keyof typeof sums, sel: number[], vals: number[]) => {
      if (!sel.length || vals.some((v) => !Number.isFinite(v))) return;
      const r = roiTest(vals);
      sums[key][0] += r.m;
      sums[key][1] += r.sig ? 1 : 0;
      sums[key][2] += sel.length;
      sums[key][3]++;
    };
    add('anatomical', allVox, main.map((row) => meanOver(row, allVox)));
    // Circular: select by group t in the same data.
    const tMain = groupT(main, all);
    const selC = top(tMain);
    add('circular', selC, main.map((row) => meanOver(row, selC)));
    // Independent localizer run.
    const tLoc = groupT(loc, all);
    const selL = top(tLoc);
    add('localizer', selL, main.map((row) => meanOver(row, selL)));
    // Leave one participant out: select from the others, estimate in the left-out participant.
    let nSel = 0;
    const loso = all.map((s) => {
      const tOthers = groupT(main, all.filter((o) => o !== s));
      const sel = top(tOthers);
      nSel += sel.length;
      return sel.length ? meanOver(main[s], sel) : NaN;
    });
    const valid = loso.filter(Number.isFinite);
    if (valid.length > 2) {
      const r = roiTest(valid);
      sums.loso[0] += r.m;
      sums.loso[1] += r.sig ? 1 : 0;
      sums.loso[2] += nSel / nSub;
      sums.loso[3]++;
    }
    if (st === nStudies - 1) {
      lastMap = tMain;
      const chosen = new Set(selC);
      lastSelected = Uint8Array.from(allVox, (v) => (chosen.has(v) ? 1 : 0));
    }
  }
  // Studies in which no voxel was selected count as non-significant and are left out of the estimate.
  const results = (Object.keys(sums) as (keyof typeof sums)[]).map((k) => ({
    method: k,
    estimate: sums[k][3] ? sums[k][0] / sums[k][3] : NaN,
    significant: sums[k][1] / nStudies,
    nVox: sums[k][3] ? sums[k][2] / sums[k][3] : 0,
  }));
  return { results, lastMap, lastSelected };
}
