/**
 * Caption tests, preprocessing section: each demo's key caption numbers recomputed with the same library calls,
 * seeds, data and settings as the component (see helpers.ts for the approach). Several of these demos compute
 * their readouts inside the component without an exported helper; those few lines are replicated below,
 * faithfully, and marked as such. Qualitative claims that rest on computed values ("close to chance", "about a
 * third") are checked with plain expectations next to the caption fragments.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aliasFreq } from '../../acq';
import { EDGES, ROIS, benchmark, cachedGroup, type ConfoundModel } from '../../connectivity';
import { STRATEGIES, denoiseCohort, icaClean, icaScene, simulateCohort, taskT } from '../../denoise';
import { bandPass, convolveFn, crf, dct, dctFreq, fourierTerms, phaseFromPeaks, rrf, stopBandFraction } from '../../filtering';
import { ar1Noise, constant, corr, cosineDrift, eventOnsets, gram, invert, ols, regressor, rng, type Column } from '../../glm';
import type { StimEvent } from '../../hrf';
import { brainPhantom, gaussianBlur, gaussianNoise, renderPhantom, seededRandom } from '../../image';
import { downsample, framewiseDisplacement, makeResidualizer, mean, moveImage, realign2D, type Rigid2D } from '../../preproc';
import {
  attachAroma,
  decodeGroup,
  realBenchmark,
  realCensorMask,
  type BenchmarkOptions,
  type RealBenchmarks,
  type RealGroup,
  type RealModel,
  type RealSubject,
} from '../../realgroup';
import { decodeRun, runColumn, type Run, type RunFile } from '../../realruns';
import { expectInCaption, num, pct } from './helpers';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

// ---------------------------------------------------------------- real group (ds000228, 155 runs)
let realGroup: RealGroup | null = null;
/** The real group with the ICA-AROMA series attached (only the AROMA strategies read them). */
function group(): RealGroup {
  if (!realGroup) {
    realGroup = decodeGroup(JSON.parse(readFileSync('public/demo-data/real-group/core.json', 'utf8')));
    attachAroma(realGroup, JSON.parse(readFileSync('public/demo-data/real-group/aroma.json', 'utf8')));
  }
  return realGroup;
}
// RealGroupParts.SAMPLE_FILTER (a .tsx module; replicated).
type SampleId = 'all' | 'children' | 'adults';
const SAMPLE: Record<SampleId, ((s: RealSubject) => boolean) | undefined> = {
  all: undefined,
  children: (s) => s.group === 'child',
  adults: (s) => s.group === 'adult',
};
const benchCache = new Map<string, RealBenchmarks>();
/** realBenchmark cached under a key that describes the model and every option (as the demos' useBenchmarks does). */
function rb(key: string, model: RealModel, opts?: BenchmarkOptions): RealBenchmarks {
  const k = `${model}|${key}`;
  if (!benchCache.has(k)) benchCache.set(k, realBenchmark(group(), model, opts));
  return benchCache.get(k)!;
}
const censorOpts = (fdThr: number, expand = true, minSeg = true, dvThr: number | null = null) => ({
  fdThr,
  dvThr,
  before: expand ? 1 : 0,
  after: expand ? 2 : 0,
  minSegment: minSeg ? 5 : 0,
});

// ---------------------------------------------------------------- PhysioDemo (computation lives in the component; replicated)
const P_DUR = 300;
const P_DT = 0.05;
const cardWave = (p: number) => Math.cos(p) + 0.6 * Math.cos(2 * p + 0.8) + 0.3 * Math.cos(3 * p + 1.5);
const respWave = (p: number) => Math.cos(p) + 0.25 * Math.cos(2 * p + 0.5);
function slowFluct(seed: number, tau: number) {
  const { randn } = rng(seed);
  const n = P_DUR + 60;
  const v = new Float64Array(n);
  const r = Math.exp(-1 / tau);
  v[0] = randn();
  for (let i = 1; i < n; i++) v[i] = r * v[i - 1] + Math.sqrt(1 - r * r) * randn();
  return (t: number) => {
    const i = Math.max(0, Math.min(n - 2, Math.floor(t)));
    const f = t - i;
    return v[i] * (1 - f) + v[i + 1] * f;
  };
}
function physiology() {
  const { randn } = rng(3);
  const hrSlow = slowFluct(8, 15);
  const rrSlow = slowFluct(9, 25);
  const depthSlow = slowFluct(10, 12);
  const hr = (t: number) => 66 + 4 * hrSlow(t);
  const rr = (t: number) => 15 + 2 * rrSlow(t);
  const deep = [70, 190];
  const beats: number[] = [-0.5];
  while (beats[beats.length - 1] < P_DUR + 2) {
    const t = beats[beats.length - 1];
    beats.push(t + 60 / hr(t) + 0.02 * randn());
  }
  const breaths: number[] = [-2];
  while (breaths[breaths.length - 1] < P_DUR + 6) {
    const t = breaths[breaths.length - 1];
    breaths.push(t + 60 / rr(t) + 0.3 * randn());
  }
  const depth = (t: number) => 1 + 0.2 * depthSlow(t) + deep.reduce((a, d) => a + 1.6 * Math.exp(-((t - d) ** 2) / (2 * 2.5 ** 2)), 0);
  const nFine = Math.round((P_DUR + 10) / P_DT);
  const tFine = Float64Array.from({ length: nFine }, (_, i) => i * P_DT);
  const rv = Float64Array.from(tFine, (t) => depth(t) * (rr(t) / 15));
  const hrF = Float64Array.from(tFine, (t) => hr(t));
  const mRv = rv.reduce((a, b) => a + b, 0) / nFine;
  const mHr = hrF.reduce((a, b) => a + b, 0) / nFine;
  const rvConv = convolveFn(
    rv.map((v) => v - mRv),
    P_DT,
    rrf,
  );
  const hrConv = convolveFn(
    hrF.map((v) => v - mHr),
    P_DT,
    crf,
  );
  const rvTrue = convolveFn(
    rv.map((v) => v - mRv),
    P_DT,
    (t) => rrf(t / 1.15) / 1.15,
  );
  return { beats, breaths, depth, rvConv, hrConv, rvTrue };
}
const PHYS_REGIONS = { cortex: { card: 0.5, resp: 0.6, rv: 0.9, hr: 0.6 }, brainstem: { card: 1.8, resp: 1.1, rv: 0.9, hr: 0.6 } } as const;
function zsc(a: ArrayLike<number>): Float64Array {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  s = Math.sqrt(s / a.length) || 1;
  return Float64Array.from(a, (v) => (v - m) / s);
}
/** Variance removed and physiological noise captured, as the demo's readout computes them. */
function physioFit(
  phys: ReturnType<typeof physiology>,
  o: { tr?: number; cOrder?: number; rOrder?: number; slowRegs?: boolean; region?: keyof typeof PHYS_REGIONS } = {},
) {
  const { tr = 2, cOrder = 3, rOrder = 4, slowRegs = false, region = 'cortex' } = o;
  const R = PHYS_REGIONS[region];
  const n = Math.floor(P_DUR / tr);
  const t = Float64Array.from({ length: n }, (_, i) => i * tr);
  const phC = phaseFromPeaks(phys.beats, t);
  const phR = phaseFromPeaks(phys.breaths, t);
  const at = (a: Float64Array) => Float64Array.from(t, (ti) => a[Math.min(a.length - 1, Math.round(ti / P_DT))]);
  const rvReg = zsc(at(phys.rvConv));
  const hrReg = zsc(at(phys.hrConv));
  const rvTrue = zsc(at(phys.rvTrue));
  const { randn } = rng(31);
  const card = Float64Array.from(phC, (p) => R.card * cardWave(p));
  const resp = Float64Array.from(phR, (p, i) => R.resp * phys.depth(t[i]) * respWave(p));
  const slowPart = Float64Array.from(t, (_, i) => R.rv * rvTrue[i] + R.hr * hrReg[i]);
  const physio = Float64Array.from(t, (_, i) => card[i] + resp[i] + slowPart[i]);
  const y = Float64Array.from(physio, (v) => 100 + v + randn());
  const X = [constant(n), ...fourierTerms(phC, cOrder), ...fourierTerms(phR, rOrder), ...(slowRegs ? [rvReg, hrReg] : [])];
  const b = ols(X, y).beta;
  const fitted = Float64Array.from(t, (_, i) => X.slice(1).reduce((a, c, j) => a + b[1 + j] * c[i], 0));
  const ym = mean(y);
  const vY = y.reduce((a, v) => a + (v - ym) ** 2, 0);
  const vR = y.reduce((a, v, i) => a + (v - b[0] - fitted[i]) ** 2, 0);
  const pm = mean(physio);
  const vP = physio.reduce((a, v) => a + (v - pm) ** 2, 0);
  const miss = physio.reduce((a, v, i) => a + (v - pm - fitted[i]) ** 2, 0);
  return { removed: 1 - vR / vY, captured: 1 - miss / vP };
}

// ---------------------------------------------------------------- PipelineOrderDemo (replicated)
const PO_N = 300;
const PO_TR = 2;
const PO_LO = 0.009;
const PO_HI = 0.08;
const PO_V = 30;
function meanPairCorr(ys: ArrayLike<number>[]): number {
  const z = ys.map((y) => {
    const m = mean(y);
    const c = Float64Array.from(y, (v) => v - m);
    const s = Math.sqrt(c.reduce((a, v) => a + v * v, 0)) || 1;
    return c.map((v) => v / s);
  });
  let acc = 0;
  let k = 0;
  for (let i = 0; i < z.length; i++)
    for (let j = i + 1; j < z.length; j++) {
      let d = 0;
      for (let t = 0; t < PO_N; t++) d += z[i][t] * z[j][t];
      acc += d;
      k++;
    }
  return acc / k;
}
function pipelineSim(k = 9, strength = 1) {
  const { randn, rand } = rng(41);
  const shared = ar1Noise(PO_N, 0.2, 1, randn);
  const nuis: Column[] = Array.from({ length: k }, () => {
    const a = ar1Noise(PO_N, 0.5, 1, randn);
    const w = 0.4 + 0.6 * rand();
    return Float64Array.from(a, (v, t) => w * v + (1 - w) * shared[t]);
  });
  const clean: Float64Array[] = [];
  const ys: Float64Array[] = [];
  for (let v = 0; v < PO_V; v++) {
    const s = bandPass(
      Float64Array.from({ length: PO_N }, () => randn()),
      PO_TR,
      PO_LO,
      PO_HI,
    ).map((x) => x * 2.2);
    const c = Float64Array.from(s, (x) => x + randn());
    const y = Float64Array.from(c);
    nuis.forEach((nj) => {
      const g = (strength * (0.6 + 0.8 * rand())) / Math.sqrt(k);
      for (let t = 0; t < PO_N; t++) y[t] += 1.5 * g * nj[t];
    });
    clean.push(c);
    ys.push(y);
  }
  const bp = (y: ArrayLike<number>) => bandPass(y, PO_TR, PO_LO, PO_HI);
  const resN = makeResidualizer([new Float64Array(PO_N).fill(1), ...nuis]);
  const resFN = makeResidualizer(nuis.map(bp));
  const m = (arr: Float64Array[]) => ({
    r: meanPairCorr(arr),
    stop: arr.reduce((a, y) => a + stopBandFraction(y, PO_TR, PO_LO, PO_HI), 0) / PO_V,
  });
  return {
    rf: m(ys.map((y) => bp(resN(y)))),
    fr: m(ys.map((y) => resN(bp(y)))),
    one: m(ys.map((y) => resFN(bp(y)))),
    none: meanPairCorr(ys.map(bp)),
    ref: meanPairCorr(clean.map(bp)),
  };
}

// ---------------------------------------------------------------- TemporalFilterDemo (replicated)
const TF_N = 240;
const TF_TR = 2;
const TF_BETA = 0.8;
const TF_CUTOFFS = Array.from({ length: 59 }, (_, i) => 16 + 8 * i);
function noiseWeights(drift: number): Float64Array {
  return Float64Array.from({ length: TF_N }, (_, k) => {
    if (k === 0) return 0;
    const f = dctFreq(k, TF_N, TF_TR);
    return 1 + drift * (0.02 / f) + (k <= 2 ? 40 * drift : 0);
  });
}
/** GLM t (white-noise model) and honest t of the task contrast with cosine regressors below 1/cutoff. */
function sensitivity(x: Column, w: Float64Array, cutoff: number | null) {
  const N = TF_N;
  const X = [x, ...(cutoff ? cosineDrift(N, TF_TR, 1 / cutoff) : []), constant(N)];
  const inv = invert(gram(X));
  if (!inv) return { t: 0, honest: 0 };
  const a = new Float64Array(N);
  X.forEach((c, j) => {
    for (let t = 0; t < N; t++) a[t] += inv[0][j] * c[t];
  });
  const ca = dct(a);
  let vTrue = 0;
  for (let k = 0; k < N; k++) vTrue += w[k] * ca[k] * ca[k];
  const Q: Float64Array[] = [];
  for (const c of X) {
    const q = Float64Array.from(c);
    for (const e of Q) {
      let d = 0;
      for (let t = 0; t < N; t++) d += e[t] * q[t];
      for (let t = 0; t < N; t++) q[t] -= d * e[t];
    }
    const nn = Math.sqrt(q.reduce((s, v) => s + v * v, 0));
    if (nn > 1e-9) Q.push(q.map((v) => v / nn));
  }
  const lev = new Float64Array(N);
  for (const q of Q) {
    const cq = dct(q);
    for (let k = 0; k < N; k++) lev[k] += cq[k] * cq[k];
  }
  let tr = 0;
  for (let k = 0; k < N; k++) tr += w[k] * (1 - lev[k]);
  const s2 = tr / (N - Q.length);
  return { t: TF_BETA / Math.sqrt(s2 * inv[0][0]), honest: TF_BETA / Math.sqrt(vTrue) };
}
function tfDesign(design: 'blocks' | 'events', period = 60): Column {
  if (design === 'blocks') {
    const ev: StimEvent[] = [];
    for (let t = 0; t < TF_N * TF_TR; t += period) ev.push({ onset: t + period / 2, duration: period / 2 });
    return regressor(ev, TF_TR, TF_N);
  }
  const { rand } = rng(5);
  const ev = eventOnsets({ duration: TF_N * TF_TR - 20, meanSoa: 8, minSoa: 4, jitter: 'exponential', start: 6, rand }).map((o) => ({
    onset: o,
    duration: 1,
  }));
  const r = regressor(ev, TF_TR, TF_N);
  const mx = Math.max(...r);
  return r.map((v) => v / mx);
}
/** Task variance kept and noise variance removed by the filter, for the demo's simulated voxel (seed 21). */
function tfVoxel(x: Column, w: Float64Array, cutoff: number) {
  const N = TF_N;
  const { randn } = rng(21);
  const coefs = Float64Array.from(w, (v) => Math.sqrt(v) * randn());
  const noise = new Float64Array(N);
  for (let k = 1; k < N; k++) for (let t = 0; t < N; t++) noise[t] += coefs[k] * Math.sqrt(2 / N) * Math.cos((Math.PI / N) * (t + 0.5) * k);
  const res = makeResidualizer([constant(N), ...cosineDrift(N, TF_TR, 1 / cutoff)]);
  const xr = res(x);
  const xm = mean(x);
  const keep = xr.reduce((a, v) => a + v * v, 0) / x.reduce((a, v) => a + (v - xm) ** 2, 0);
  const nm = mean(noise);
  const removed = 1 - res(noise).reduce((a, v) => a + v * v, 0) / noise.reduce((a, v) => a + (v - nm) ** 2, 0);
  return { keep, removed };
}

// ---------------------------------------------------------------- RealRunDemo (replicated: confound model and median grey-matter tSNR)
const loadRealRun = (id: string) => decodeRun(JSON.parse(readFileSync(`public/demo-data/real-runs/${id}.json`, 'utf8')) as RunFile);
/** The default confound model (cosines, 24 motion parameters, WM and CSF), optionally with spike regressors for FD > 0.5 mm. */
function runModel(run: Run, spikes = false): Column[] {
  const n = run.nVol;
  const X: Float64Array[] = [new Float64Array(n).fill(1)];
  Object.keys(run.confounds)
    .filter((k) => k.startsWith('cosine'))
    .forEach((k) => X.push(runColumn(run, k)));
  for (const k of ['trans_x', 'trans_y', 'trans_z', 'rot_x', 'rot_y', 'rot_z']) {
    const c = runColumn(run, k);
    const d = c.map((v, t) => (t ? v - c[t - 1] : 0));
    X.push(
      c,
      d,
      c.map((v) => v * v),
      d.map((v) => v * v),
    );
  }
  X.push(runColumn(run, 'white_matter'), runColumn(run, 'csf'));
  if (spikes)
    runColumn(run, 'framewise_displacement').forEach((f, t) => {
      if (f <= 0.5) return;
      const s = new Float64Array(n);
      s[t] = 1;
      X.push(s);
    });
  return X.map((c, j) => {
    if (j === 0) return c;
    const m = mean(c);
    const sd = Math.sqrt(c.reduce((a, v) => a + (v - m) ** 2, 0) / c.length) || 1;
    return c.map((v) => (v - m) / sd);
  });
}
/** Median grey-matter tSNR as preprocessed, or after the default confound model (residual SD over the df left). */
function medianGmTsnr(run: Run, clean: boolean): number {
  const X = runModel(run);
  const res = makeResidualizer(X);
  const dfLeft = clean ? run.nVol - X.length : run.nVol - 1;
  const gm: number[] = [];
  run.data.forEach((v0, v) => {
    if (run.tissue[v] !== 1) return;
    const y = clean ? res(v0).map((x) => x + mean(v0)) : v0;
    const m = mean(y);
    const sd = Math.sqrt(y.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, dfLeft));
    gm.push(run.mean[v] / (sd || 1));
  });
  gm.sort((a, b) => a - b);
  return gm[Math.floor(gm.length / 2)];
}

// ---------------------------------------------------------------- MotionCorrectionDemo (replicated: realignment and FD)
const MC_N = 48;
const MC_MM = 170 / MC_N;
const MC_NV = 80;
const MC_F = 4;
const MC_DEG = 180 / Math.PI;
function trueMotion(amp: number): Rigid2D[] {
  return Array.from({ length: MC_NV }, (_, t) => {
    const slow = t / MC_NV;
    const jerk1 = t >= 30 ? (t === 30 ? 1 : 0.45) : 0;
    const jerk2 = t >= 56 ? (t === 56 ? -0.8 : -0.25) : 0;
    const wob = 0.04 * Math.sin(t / 2.3);
    return {
      tx: ((0.3 * slow + 0.3 * jerk1 + 0.2 * jerk2 + wob) * amp) / MC_MM,
      ty: ((0.8 * slow + 0.6 * jerk1 + 0.5 * jerk2) * amp) / MC_MM,
      rot: ((1.2 * slow + 0.5 * jerk1 + 0.4 * jerk2) * amp) / MC_DEG,
    };
  });
}
let mcHi: Float64Array | null = null;
/** FD from the estimated realignment parameters, as the demo plots it (spin-history effects on, the default). */
function motionFd(amp: number): number[] {
  mcHi ??= gaussianBlur(renderPhantom(brainPhantom(MC_N * MC_F), { csf: 1, gm: 0.78, wm: 0.62 }), MC_N * MC_F, MC_N * MC_F, 2);
  const hi = mcHi;
  const { randn } = rng(2);
  const frames = trueMotion(amp).map((m, t) => {
    const img = downsample(moveImage(hi, MC_N * MC_F, { tx: m.tx * MC_F, ty: m.ty * MC_F, rot: m.rot }), MC_N, MC_F);
    const kick = (t >= 30 ? Math.exp(-(t - 30) / 2.5) : 0) + (t >= 56 ? 0.8 * Math.exp(-(t - 56) / 2.5) : 0);
    return img.map((v, i) => v * (1 - (kick * amp * 0.03 * (1 + Math.sin(Math.floor(i / MC_N) / 2.2))) / 2) + 0.01 * randn());
  });
  const est: Rigid2D[] = [];
  let prev: Rigid2D = { tx: 0, ty: 0, rot: 0 };
  for (const f of frames) {
    prev = realign2D(frames[0], f, MC_N, prev);
    est.push(prev);
  }
  return framewiseDisplacement(
    est.map((m) => [m.tx * MC_MM, m.ty * MC_MM, 0]),
    est.map((m) => [0, 0, m.rot]),
  );
}

// ---------------------------------------------------------------- SmoothingDemo and SmoothingArenaDemo (replicated: expected peak z)
const sigPx = (fwhm: number) => fwhm / 2.355 / 2; // 2-mm pixels in both demos
function smoothNoiseSd(s: number) {
  if (s < 1e-3) return 1;
  const r = Math.ceil(3 * s);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s)));
  const t = k.reduce((a, b) => a + b, 0);
  return k.reduce((a, b) => a + b * b, 0) / (t * t);
}
function blobImage(n: number, blobs: { x: number; y: number; fwhm: number; a: number }[]) {
  const s = new Float64Array(n * n);
  for (const b of blobs) {
    const sg = sigPx(b.fwhm);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) s[y * n + x] += b.a * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * sg * sg));
  }
  return s;
}
/** Expected z at pixel (x, y) of a noise-free signal image after smoothing with a kernel of the given FWHM. */
const peakZ = (img: Float64Array, n: number, x: number, y: number, fwhm: number) =>
  gaussianBlur(img, n, n, sigPx(fwhm))[y * n + x] / smoothNoiseSd(sigPx(fwhm));
const argmax = (xs: number[], v: number[]) => xs[v.indexOf(Math.max(...v))];

// ================================================================ tests

describe('preprocessing/censoring', () => {
  const page = 'preprocessing/censoring';

  it('Censoring thresholds and their costs', () => {
    // CensoringDemo: cachedGroup(), base model 24P+WM/CSF, minVolumes 150 (5 min), defaults FD 0.5 mm with 1 before / 2 after.
    const g = cachedGroup();
    const cens = (fdThr: number, expand = true) =>
      benchmark(g, '24P+WM/CSF', { fdThr, dvThr: null, before: expand ? 1 : 0, after: expand ? 2 : 0, minSegment: 0, minVolumes: 150 });
    const base = benchmark(g, '24P+WM/CSF');
    const c5 = cens(0.5);
    const c3 = cens(0.3);
    const c2 = cens(0.2);
    const about10 = (x: number) => `about ${10 * Math.round(10 * x)} %`;
    expectInCaption(
      page,
      'Censoring thresholds and their costs',
      `from ${about10(base.pctSig)} to under 30 %`,
      `falls to ${about10(c3.pctSig)}, but ${WORDS[g.length - c3.nIncluded]} participants have less than 5 minutes left`,
      'At 0.2 mm more than a third of the group is excluded and QC-FC does not improve further',
    );
    expect(c5.pctSig).toBeLessThan(0.3);
    expect(g.length - c2.nIncluded).toBeGreaterThan(g.length / 3);
    expect(c2.pctSig).toBeGreaterThanOrEqual(c3.pctSig);
    // "Without the neighbouring volumes, residual QC-FC is somewhat larger."
    expect(cens(0.5, false).pctSig).toBeGreaterThan(c5.pctSig);
  }, 60_000);

  it('Censoring 155 real runs', () => {
    // RealCensoringDemo: base 24P+2P, minVolumes 120, defaults FD 0.5, 1 before / 2 after, segments < 5 dropped.
    const base = rb('all', '24P+2P');
    const c = (thr: number, expand = true, minSeg = true, dv: number | null = null) =>
      rb(`cens|${thr}|${expand}|${minSeg}|${dv}`, '24P+2P', { censor: censorOpts(thr, expand, minSeg, dv), minVolumes: 120 });
    const same = (b: RealBenchmarks) => rb(`same|${[...b.includedIds].join(',')}`, '24P+2P', { include: (s) => b.includedIds.has(s.id) });
    const c5 = c(0.5);
    const s5 = same(c5);
    const cu = c(0.5, false, false);
    const su = same(cu);
    const child = group().subjects.find((s) => s.id === 'sub-pixar012')!;
    const nCens = realCensorMask(child, censorOpts(0.5)).filter((k) => !k).length;
    expectInCaption(
      page,
      'Censoring 155 real runs',
      `same ${group().subjects.length} real runs`,
      `falls from ${pct(base.pctSig)} to ${pct(c5.pctSig)}`,
      `(r from ${num(base.distanceDependence)} to ${num(c5.distanceDependence)})`,
      `But ${c5.nTooShort} participants are left with less than 4 minutes`,
      `in the ${c5.nIncluded} who remain already gives ${pct(s5.pctSig)}, with a distance dependence of ${num(s5.distanceDependence)}`,
      `only ${c(0.3).nIncluded} participants remain; at 0.2 mm, ${c(0.2).nIncluded}.`,
      `${cu.nIncluded} participants remain, with ${pct(cu.pctSig)} QC-FC against ${pct(su.pctSig)} for regression alone`,
      `loses ${nCens} of ${child.nVol} volumes`,
      `${WORDS[c(0.5, true, true, 1.5).nIncluded]} participant keeps 4 minutes`,
    );
    // "a typical volume in these data is near that value (1.5)": median over participants of the median standardized DVARS.
    const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    expect(Math.abs(med(group().subjects.map((s) => med(s.dvars))) - 1.5)).toBeLessThan(0.1);
  }, 60_000);
});

describe('preprocessing/compare-denoising', () => {
  const page = 'preprocessing/compare-denoising';

  it('Six strategies, one cohort', () => {
    // DenoisingArenaDemo: simulateCohort({ motion }), censoring at FD 0.5 by default, exclusion at mean FD 0.25.
    const high = simulateCohort({ motion: 'high' });
    const low = simulateCohort({ motion: 'low' });
    const run = (c: typeof high, excl: number | null = null, fdThr = 0.5) =>
      Object.fromEntries(STRATEGIES.map((s) => [s.id, denoiseCohort(c, s.id, { fdThr, excludeMeanFD: excl })])) as Record<
        (typeof STRATEGIES)[number]['id'],
        ReturnType<typeof denoiseCohort>
      >;
    const h = run(high);
    const l = run(low);
    const hx = run(high, 0.25);
    const nHigh = high.subjects.filter((s) => s.meanFD > 0.25).length;
    expectInCaption(page, 'Six strategies, one cohort', `at the cost of ${nHigh} of ${high.subjects.length} participants`);
    // Higher-motion sample.
    expect(h.p24.qcfcSig).toBeGreaterThan(0.95); // nearly every connection
    expect(Math.min(h.p24wc.qcfcSig, h.acompcor.qcfcSig)).toBeGreaterThan(0.5); // still most of them
    for (const s of ['aroma', 'gsr'] as const) {
      expect(h[s].qcfcSig / h.p24.qcfcSig).toBeGreaterThan(0.35); // roughly halve
      expect(h[s].qcfcSig / h.p24.qcfcSig).toBeLessThan(0.65);
      expect(Math.abs(h[s].distDep)).toBeGreaterThan(Math.abs(h.p24.distDep)); // stronger distance dependence
    }
    expect(h.scrub.qcfcSig).toBeLessThan(0.1); // close to 5 %
    expect(Math.abs(h.scrub.distDep)).toBeLessThan(0.1);
    const regDf = mean(['p24', 'p24wc', 'acompcor', 'gsr'].map((s) => h[s as 'p24'].dfLost));
    expect(h.scrub.dfLost / regDf).toBeGreaterThan(1.6); // about twice
    expect(h.scrub.dfLost / regDf).toBeLessThan(2.5);
    expect(h.scrub.nExcludedByCensoring).toBeGreaterThan(0);
    // Low-motion sample: every strategy beyond 24P does much better than 24P; ICA, GSR and censoring close together.
    for (const s of ['p24wc', 'acompcor', 'aroma', 'gsr', 'scrub'] as const) expect(l[s].qcfcSig).toBeLessThan(l.p24.qcfcSig / 2);
    expect(
      Math.max(l.aroma.qcfcSig, l.gsr.qcfcSig, l.scrub.qcfcSig) - Math.min(l.aroma.qcfcSig, l.gsr.qcfcSig, l.scrub.qcfcSig),
    ).toBeLessThan(0.06);
    // Exclusion: QC-FC falls for every strategy, and GSR now matches censoring.
    for (const s of STRATEGIES) expect(hx[s.id].qcfcSig).toBeLessThan(h[s.id].qcfcSig);
    expect(hx.gsr.qcfcSig).toBeLessThanOrEqual(hx.scrub.qcfcSig + 0.02);
    // Censoring at 0.2 mm in the higher-motion sample loses about half the participants.
    const lost = denoiseCohort(high, 'scrub', { fdThr: 0.2 }).nExcludedByCensoring / high.subjects.length;
    expect(lost).toBeGreaterThan(0.4);
    expect(lost).toBeLessThan(0.6);
  }, 60_000);

  it('Six strategies, 155 real runs', () => {
    // RealArenaDemo: strategies below, censoring 1 before / 2 after / segments < 5, minVolumes 120 (default), exclusion at mean FD 0.25.
    const STRATS: { id: string; model: RealModel; censor?: boolean }[] = [
      { id: 'p24', model: '24P' },
      { id: 'p24wc', model: '24P+2P' },
      { id: 'acc', model: 'aCompCor' },
      { id: 'aroma', model: 'AROMA+2P' },
      { id: 'gsr', model: '24P+2P+GSR' },
      { id: 'cens', model: '24P+2P', censor: true },
    ];
    const g = group();
    const arena = (sample: SampleId, exclude = false) => {
      const f = SAMPLE[sample];
      const include = (s: RealSubject) => (!f || f(s)) && (!exclude || s.meanFd <= 0.25);
      return Object.fromEntries(
        STRATS.map((st) => [
          st.id,
          rb(`${sample}|${exclude}|${st.censor ? 'cens0.5' : ''}`, st.model, { include, censor: st.censor ? censorOpts(0.5) : null }),
        ]),
      );
    };
    const all = arena('all');
    const adults = arena('adults');
    const children = arena('children');
    const excl = arena('all', true);
    const range = (r: Record<string, RealBenchmarks>, ids: string[]) => {
      const v = ids.map((id) => Math.round(100 * r[id].pctSig));
      return `${Math.min(...v)} to ${Math.max(...v)} %`;
    };
    const nChildren = g.subjects.filter(SAMPLE.children!).length;
    const REG = ['p24', 'p24wc', 'acc', 'aroma', 'gsr'];
    expectInCaption(
      page,
      'Six strategies, 155 real runs',
      `regression strategies leave ${range(all, REG)} of connections`,
      `to ${pct(all.cens.pctSig)}, by analysing ${all.cens.nIncluded} of ${g.subjects.length} participants`,
      `aCompCor (${pct(adults.acc.pctSig)}), GSR (${pct(adults.gsr.pctSig)}), censoring (${pct(adults.cens.pctSig)}) and ICA-AROMA (${pct(adults.aroma.pctSig)},`,
      `only censoring helps (${pct(children.cens.pctSig)}), and it keeps ${children.cens.nIncluded} of ${nChildren}`,
      `(${g.subjects.filter((s) => s.meanFd > 0.25).length} of ${g.subjects.length}): every regression strategy improves (${range(excl, REG)}), and censoring stays low (${pct(excl.cens.pctSig)})`,
    );
    expect(Math.abs(adults.aroma.distanceDependence)).toBeLessThan(0.1); // almost no distance dependence
    for (const id of REG) expect(excl[id].pctSig).toBeLessThan(all[id].pctSig);
  }, 60_000);
});

describe('preprocessing/compare-smoothing', () => {
  const page = 'preprocessing/compare-smoothing';

  it('Five kernels, five criteria', () => {
    // SmoothingArenaDemo: 64 × 64 map of 2-mm pixels, kernels 0–10 mm, default misalignment 4 mm (seededRandom(5)).
    const KERNELS = [0, 4, 6, 8, 10];
    const N = 64;
    const small = blobImage(N, [{ x: 32, y: 32, fwhm: 4, a: 2 }]);
    const large = blobImage(N, [{ x: 32, y: 32, fwhm: 16, a: 0.5 }]);
    const zs = KERNELS.map((f) => peakZ(small, N, 32, 32, f));
    const zl = KERNELS.map((f) => peakZ(large, N, 32, 32, f));
    expectInCaption(
      page,
      'Five kernels, five criteria',
      `detected best with a ${argmax(KERNELS, zs)}-mm kernel, the large effect with ${argmax(KERNELS, zl)} mm`,
    );
    // "The group z for misaligned participants rises with smoothing."
    const g = gaussianNoise(seededRandom(5));
    const offs = Array.from({ length: 16 }, () => [g() * (4 / 2), g() * (4 / 2)]);
    const groupImg = blobImage(
      N,
      offs.map(([dx, dy]) => ({ x: 32 + dx, y: 32 + dy, fwhm: 6, a: 0.6 })),
    );
    const zg = KERNELS.map((f) => (peakZ(groupImg, N, 32, 32, f) / 16) * 4);
    for (let i = 1; i < zg.length; i++) expect(zg[i]).toBeGreaterThan(zg[i - 1]);
  });
});

describe('preprocessing/fmriprep', () => {
  it('From the confounds file to code', () => {
    // FmriprepConfoundsDemo (count computed in the component; replicated): cosines floor(2·n·TR/128) − 1, 'simple' preset
    // = 24 motion + 2 tissue regressors, defaults 300 volumes at TR 2 s.
    const nCos = (nVol: number, tr: number) => Math.floor((2 * nVol * tr) / 128) - 1;
    expectInCaption(
      'preprocessing/fmriprep',
      'From the confounds file to code',
      `${nCos(300, 2) + 24 + 2} regressors for 300 volumes at TR 2 s`,
    );
    // "Double the run's duration, by doubling the volumes or the TR, and the number of cosine terms roughly doubles."
    expect(nCos(600, 2) / nCos(300, 2)).toBeGreaterThan(1.8);
    expect(nCos(600, 2) / nCos(300, 2)).toBeLessThan(2.3);
    expect(nCos(300, 4) / nCos(300, 2)).toBeGreaterThan(1.8);
    expect(nCos(300, 4) / nCos(300, 2)).toBeLessThan(2.3);
  });
});

describe('preprocessing/global-signal', () => {
  const page = 'preprocessing/global-signal';

  it('Global signal regression', () => {
    // GlobalSignalDemo: cachedGroup({ neuralGlobal, anticorrelated, artifacts }), defaults moderate (0.35), off, on.
    const dmnDan = EDGES.map((e, k) => ({ e, k })).filter(
      ({ e }) => (ROIS[e.i].net === 0 && ROIS[e.j].net === 1) || (ROIS[e.i].net === 1 && ROIS[e.j].net === 0),
    );
    const run = (neuralGlobal: number, anticorrelated: boolean, artifacts: number) => {
      const g = cachedGroup({ neuralGlobal, anticorrelated, artifacts });
      const b = benchmark(g, '24P+WM/CSF');
      const a = benchmark(g, '24P+WM/CSF+GSR');
      const dd = (x: typeof b) => mean(dmnDan.map(({ k }) => x.meanFc[k]));
      return { b, a, ddB: dd(b), ddA: dd(a) };
    };
    const d = run(0.35, false, 1);
    expectInCaption(
      page,
      'Global signal regression',
      'Before GSR, almost all correlations are positive',
      'removes most of the motion–connectivity relationship',
    );
    expect(d.b.pctNegative).toBeLessThan(0.05);
    expect(d.a.meanR).toBeLessThan(0); // the distribution shifts below zero
    expect(d.ddA).toBeLessThan(-0.05); // default and dorsal attention negatively correlated, though independent
    expect(d.a.pctSig).toBeLessThan(d.b.pctSig / 2); // removes most of QC-FC
    expect(Math.abs(d.a.distanceDependence)).toBeGreaterThan(Math.abs(d.b.distanceDependence)); // more distance-dependent
    // True anticorrelation: hidden before GSR (near zero), negative after it.
    const anti = run(0.35, true, 1);
    expect(Math.abs(anti.ddB)).toBeLessThan(0.05);
    expect(anti.ddA).toBeLessThan(-0.05);
  }, 60_000);

  it('Global signal regression on 155 real runs', () => {
    // RealGlobalSignalDemo: 24P+2P before, 24P+2P+GSR after; participant shown by default sub-pixar012.
    const g = group();
    const before = rb('all', '24P+2P');
    const after = rb('all', '24P+2P+GSR');
    const adB = rb('adults', '24P+2P', { include: SAMPLE.adults });
    const adA = rb('adults', '24P+2P+GSR', { include: SAMPLE.adults });
    const dmnDan = g.edges.flatMap((e, k) => {
      const a = g.rois[e.i].net;
      const b = g.rois[e.j].net;
      return (a === 'DefaultMode' && b === 'DorsalAttention') || (a === 'DorsalAttention' && b === 'DefaultMode') ? [k] : [];
    });
    const dd = (b: RealBenchmarks) => mean(dmnDan.map((k) => b.meanFc[k]));
    const s = g.subjects.find((x) => x.id === 'sub-pixar012')!;
    const gs = zsc(s.conf.global_signal);
    expectInCaption(
      page,
      'Global signal regression on 155 real runs',
      `(mean r ${num(before.meanR)}); after it the mean is ${num(after.meanR)} and ${pct(after.pctNegative)} of connections are negative`,
      `attention connectivity falls from ${num(dd(before))} to ${num(dd(after))}`,
      `between from ${num(before.separation)} to ${num(after.separation)})`,
      `(${pct(before.pctSig)} to ${pct(after.pctSig)}, distance dependence unchanged)`,
      `lowers QC-FC from ${pct(adB.pctSig)} to ${pct(adA.pctSig)}`,
      `(r = ${num(corr(gs, s.fd))})`,
    );
    expect(before.pctNegative).toBeLessThan(0.02); // almost every connection positive
    expect(Math.abs(after.distanceDependence - before.distanceDependence)).toBeLessThan(0.02);
  }, 60_000);
});

describe('preprocessing/ica-denoising', () => {
  it('Classify, then remove', () => {
    // IcaDemo: icaScene({ taskMotion }), default 0.4 (slider 0–0.8), AROMA labels, extraDf = number of removed components.
    const tOf = (taskMotion: number, override?: (k: number) => boolean) => {
      const sc = icaScene({ taskMotion });
      const lab = sc.comps.map((c, k) => (override ? override(k) || c.aromaNoise : c.aromaNoise));
      const n = lab.filter(Boolean).length;
      return {
        sc,
        none: taskT(icaClean(sc, lab, 'none'), sc.taskReg, sc.tr),
        non: taskT(icaClean(sc, lab, 'nonaggressive'), sc.taskReg, sc.tr, n),
        agg: taskT(icaClean(sc, lab, 'aggressive'), sc.taskReg, sc.tr, n),
      };
    };
    const d = tOf(0.4);
    expectInCaption(
      'preprocessing/ica-denoising',
      'Classify, then remove',
      `raises the task t in the task region from ${num(d.none, 1)} to ${num(d.non, 1)} with non-aggressive removal`,
    );
    // Flags the two motion components, the CSF component and the slice artifact; keeps three networks and the drift.
    const flagged = d.sc.comps
      .filter((c) => c.aromaNoise)
      .map((c) => c.kind)
      .sort();
    expect(flagged).toEqual(['csf', 'motion', 'motion', 'scanner']);
    expect(d.agg).toBeLessThan(d.non); // aggressive removal gains less
    expect(d.agg).toBeGreaterThan(d.none);
    const zero = tOf(0);
    expect(Math.abs(zero.agg - zero.non) / zero.non).toBeLessThan(0.05); // nearly the same result
    const max = tOf(0.8);
    expect(max.agg / max.non).toBeGreaterThan(0.25); // about a third
    expect(max.agg / max.non).toBeLessThan(0.4);
    expect(max.sc.comps.find((c) => /task/.test(c.name))!.aromaNoise).toBe(false); // AROMA still keeps the task component
    // Overriding the task component's label destroys the effect.
    const taskIdx = d.sc.comps.findIndex((c) => /task/.test(c.name));
    expect(tOf(0.4, (k) => k === taskIdx).non).toBeLessThan(2);
  });
});

describe('preprocessing/motion-correction', () => {
  it('Realigning a moving head', () => {
    // MotionCorrectionDemo: default movement size 1.5 mm (slider 0–3, step 0.1); FD threshold 0.5 mm.
    const fd = motionFd(1.5);
    const max = Math.max(...fd);
    expectInCaption(
      'preprocessing/motion-correction',
      'Realigning a moving head',
      `the FD peaks reach about ${Math.round(max)} mm`,
      'reduce the movement size to 0.3 mm and they stay below it',
    );
    // FD peaks at the two movements (volumes 30 and 56).
    const top2 = fd
      .map((v, i) => [v, i])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 2)
      .map((p) => p[1])
      .sort((a, b) => a - b);
    expect(top2).toEqual([30, 56]);
    // 0.3 mm is the largest slider value at which no FD exceeds 0.5 mm.
    expect(Math.max(...motionFd(0.3))).toBeLessThan(0.5);
    expect(Math.max(...motionFd(0.4))).toBeGreaterThan(0.5);
  }, 60_000);
});

describe('preprocessing/noise-sources', () => {
  it('Taking a voxel apart', () => {
    // NoiseSourcesDemo (constants from the component): heart rate 1.1 Hz, breathing 0.25 Hz, task blocks every 40 s.
    expectInCaption(
      'preprocessing/noise-sources',
      'Taking a voxel apart',
      `folds back to around ${num(aliasFreq(1.1, 2), 1)} Hz`,
      `task frequency (${num(1 / 40, 3)} Hz)`,
      `the cardiac peak, still slightly aliased, to about ${num(aliasFreq(1.1, 0.5), 1)} Hz`,
    );
    // TR 0.5 s: the breathing peak at its true frequency.
    expect(aliasFreq(0.25, 0.5)).toBeCloseTo(0.25, 6);
  });
});

describe('preprocessing/nuisance-regression', () => {
  const page = 'preprocessing/nuisance-regression';

  it('Confound models in a simulated resting-state group', () => {
    // NuisanceDemo: cachedGroup(), benchmark per model.
    const g = cachedGroup();
    const b = Object.fromEntries(
      (['none', '6P', '24P', '24P+WM/CSF', 'aCompCor', '36P'] as ConfoundModel[]).map((m) => [m, benchmark(g, m)]),
    ) as Record<ConfoundModel, ReturnType<typeof benchmark>>;
    expectInCaption(
      page,
      'Confound models in a simulated resting-state group',
      'a third or more of the edges still show QC-FC',
      '36P, which includes the global signal, brings QC-FC down to chance',
    );
    expect(b.none.pctSig).toBeGreaterThan(0.85); // almost all edges
    expect(b.none.distanceDependence).toBeLessThan(-0.2); // most strongly the short ones
    expect(Math.min(b['6P'].pctSig, b['24P'].pctSig)).toBeGreaterThanOrEqual(1 / 3);
    expect(b.aCompCor.pctSig).toBeLessThan(b['24P+WM/CSF'].pctSig); // aCompCor does better
    expect(b['36P'].pctSig).toBeLessThan(0.08); // chance
    expect(b['36P'].distanceDependence).toBeLessThan(-0.2); // what remains still depends on distance
    expect(b['36P'].separation).toBeGreaterThan(b.none.separation);
  }, 60_000);

  it('Confound models on 155 real runs', () => {
    // RealNuisanceDemo: six models, each per sample (all, children, adults).
    const MODELS: RealModel[] = ['drift', '6P', '24P', '24P+2P', 'aCompCor', '36P'];
    const r = (m: RealModel, sample: SampleId) => rb(sample, m, { include: SAMPLE[sample] });
    const P = (x: number) => Math.round(100 * x);
    const g = group();
    const kidsAll = (['children', 'all'] as const).flatMap((s) => MODELS.map((m) => r(m, s)));
    const v = kidsAll.map((b) => P(b.pctSig));
    expectInCaption(
      page,
      'Confound models on 155 real runs',
      `${g.subjects.filter(SAMPLE.children!).length} children aged 3 to 12 and ${g.subjects.filter(SAMPLE.adults!).length} adults`,
      `${pct(r('drift', 'adults').pctSig)} of connections show QC-FC with drift terms only and ${pct(r('6P', 'adults').pctSig)} with 6P, ${pct(r('24P', 'adults').pctSig)} with 24P, ${pct(r('24P+2P', 'adults').pctSig)} with 24P + WM/CSF`,
      `and ${Math.min(P(r('aCompCor', 'adults').pctSig), P(r('36P', 'adults').pctSig))} to ${Math.max(P(r('aCompCor', 'adults').pctSig), P(r('36P', 'adults').pctSig))} % with aCompCor or 36P`,
      `every model leaves ${Math.min(...v)} to ${Math.max(...v)} % of connections`,
      `falls from ${num(r('drift', 'all').meanR)} with drift terms only to ${num(r('36P', 'all').meanR)} with 36P`,
      `between from ${num(r('drift', 'all').separation)} to ${num(r('36P', 'all').separation)})`,
    );
    // QC-FC vs distance about −0.4 to −0.5.
    for (const b of kidsAll) expect([-0.4, -0.5]).toContain(Math.round(10 * b.distanceDependence) / 10);
    // With 36P a fifth of the connections become negative.
    expect(r('36P', 'all').pctNegative).toBeGreaterThan(0.15);
    expect(r('36P', 'all').pctNegative).toBeLessThan(0.25);
  }, 60_000);
});

describe('preprocessing/physio-correction', () => {
  it('RETROICOR: noise as a function of phase', () => {
    // PhysioDemo defaults: TR 2 s, cardiac order 3, respiratory order 4, no slow regressors, cortical voxel.
    const phys = physiology();
    const d = physioFit(phys);
    const slow = physioFit(phys, { slowRegs: true });
    const stem = physioFit(phys, { region: 'brainstem' });
    expectInCaption(
      'preprocessing/physio-correction',
      'RETROICOR: noise as a function of phase',
      'aliases to about 0.1 Hz',
      `the variance removed rises to about ${pct(slow.removed)}`,
      `one harmonic per cycle removes ${pct(physioFit(phys, { region: 'brainstem', cOrder: 1, rOrder: 1 }).removed)}, two remove ${pct(physioFit(phys, { region: 'brainstem', cOrder: 2, rOrder: 2 }).removed)}`,
    );
    expect(aliasFreq(66 / 60, 2)).toBeCloseTo(0.1, 1);
    expect(d.removed).toBeCloseTo(0.2, 1); // about a fifth
    expect(d.captured).toBeCloseTo(0.25, 1); // about a quarter
    expect(slow.captured).toBeGreaterThan(0.9); // over 90 %
    expect(stem.removed).toBeGreaterThan(0.6); // nearly two thirds
    expect(stem.removed).toBeLessThan(2 / 3);
  });
});

describe('preprocessing/pipeline-order', () => {
  it('Filter, regress, or both at once', () => {
    // PipelineOrderDemo: defaults 9 regressors, nuisance strength 1 (seed 41).
    const d = pipelineSim();
    expectInCaption(
      'preprocessing/pipeline-order',
      'Filter, regress, or both at once',
      `correlate them at about ${num(d.none)} after band-pass filtering`,
      `leaves a correlation of about ${num(d.fr.r)} and puts ${pct(d.fr.stop)} of the power back outside the pass band`,
      `(${num(pipelineSim(3).fr.r)} with 3 regressors, ${num(pipelineSim(24).fr.r)} with 24)`,
    );
    for (const p of [d.rf, d.one]) {
      expect(Math.abs(p.r - d.ref)).toBeLessThan(0.02); // back to the true value near zero
      expect(p.stop).toBeLessThan(0.005);
    }
    expect(Math.abs(d.ref)).toBeLessThan(0.05);
    const z = pipelineSim(9, 0); // nuisance strength zero: the three correlations agree
    expect(Math.max(z.rf.r, z.fr.r, z.one.r) - Math.min(z.rf.r, z.fr.r, z.one.r)).toBeLessThan(0.02);
    expect(z.fr.stop).toBeGreaterThan(z.rf.stop);
  });
});

describe('preprocessing/quality-control', () => {
  it('Real runs: an adult and two children', () => {
    // RealRunDemo: default confound model (cosines, 24 motion parameters, WM/CSF); spike regressors for FD > 0.5 mm.
    const adult = loadRealRun('adult-low');
    const mod = loadRealRun('child-moderate');
    const high = loadRealRun('child-high');
    const fd = (r: Run) => Array.from(runColumn(r, 'framewise_displacement'));
    const fdMod = fd(mod);
    const maxMod = Math.max(...fdMod);
    const fdHigh = fd(high);
    const nCens = fdHigh.filter((f) => f > 0.5).length;
    const nReg = runModel(high, true).length - 1;
    const ts = (r: Run) => `from ${Math.round(medianGmTsnr(r, false))} to ${Math.round(medianGmTsnr(r, true))}`;
    expectInCaption(
      'preprocessing/quality-control',
      'Real runs: an adult and two children',
      `(mean FD ${num(mean(fd(adult)))} mm)`,
      `FD reaches ${Math.round(maxMod)} mm`,
      `(${nCens} of ${high.nVol} volumes with FD above 0.5 mm)`,
      `${ts(adult)} in the adult, ${ts(mod)} in the first child and ${ts(high)} in the second`,
      `${nCens} volumes go`,
      `leaving ${high.nVol - 1 - nReg} of ${high.nVol} degrees of freedom`,
    );
    expect(fdMod.indexOf(maxMod) * mod.tr).toBeLessThan(20); // in the first 20 s
    expect(medianGmTsnr(high, true)).toBeLessThan(medianGmTsnr(adult, false)); // short of the adult before cleaning
    // "including a stretch of more than 30 s" of consecutive volumes above threshold.
    let run = 0;
    let longest = 0;
    for (const f of fdHigh) longest = Math.max(longest, (run = f > 0.5 ? run + 1 : 0));
    expect(longest * high.tr).toBeGreaterThan(30);
  });
});

describe('preprocessing/smoothing', () => {
  it('Smoothing as a matched filter', () => {
    // SmoothingDemo: 100 × 100 map of 2-mm pixels, kernels 0–16 mm, threshold z 3.5; expected peak z per effect.
    const N = 100;
    const sig = blobImage(N, [
      { x: 25, y: 28, fwhm: 4, a: 4.2 },
      { x: 72, y: 26, fwhm: 10, a: 1.6 },
      { x: 70, y: 72, fwhm: 20, a: 0.7 },
      { x: 22, y: 68, fwhm: 6, a: 2.2 },
      { x: 29, y: 68, fwhm: 6, a: 2.2 },
    ]);
    const F = Array.from({ length: 17 }, (_, i) => i);
    const curve = (x: number, y: number) => F.map((f) => peakZ(sig, N, x, y, f));
    const [small, medium, large] = [curve(25, 28), curve(72, 26), curve(70, 72)];
    // The demo's apparent width: FWHMs add in quadrature.
    expectInCaption(
      'preprocessing/smoothing',
      'Smoothing as a matched filter',
      `a 10-mm effect seen through a 10-mm kernel looks ${Math.round(Math.hypot(10, 10))} mm wide`,
    );
    // Without smoothing only the strong small effect exceeds the threshold (expected z).
    expect(small[0]).toBeGreaterThan(3.5);
    for (const z of [medium[0], large[0], peakZ(sig, N, 22, 68, 0), peakZ(sig, N, 29, 68, 0)]) expect(z).toBeLessThan(3.5);
    // Peak z is highest when the kernel is about as wide as the effect; the large effect needs the widest kernel.
    expect(argmax(F, small)).toBe(4);
    expect(argmax(F, medium)).toBe(10);
    expect(argmax(F, large)).toBe(16);
  });
});

describe('preprocessing/temporal-filtering', () => {
  it('Choosing a high-pass cutoff', () => {
    // TemporalFilterDemo defaults: blocks with a 60-s cycle, cutoff 128 s, drift 1.
    const w = noiseWeights(1);
    const x = tfDesign('blocks', 60);
    const none = sensitivity(x, w, null);
    const at128 = sensitivity(x, w, 128);
    const vox = tfVoxel(x, w, 128);
    const x200 = tfDesign('blocks', 200);
    const none200 = sensitivity(x200, w, null);
    expectInCaption(
      'preprocessing/temporal-filtering',
      'Choosing a high-pass cutoff',
      `keeps ${pct(vox.keep)} of the task`,
      `the honest t rises from ${num(none.honest, 1)} to ${num(at128.honest, 1)}`,
      `rises more, from ${num(none.t, 1)} to ${num(at128.t, 1)}`,
      `the honest t falls to ${num(sensitivity(x, w, 32).honest, 1)}`,
      `the GLM reports t = ${num(none200.t, 1)} when the honest value is ${num(none200.honest, 1)}`,
    );
    expect(vox.removed).toBeCloseTo(1 / 3, 1); // about a third of the noise variance
    expect(tfVoxel(x, w, 32).keep).toBeLessThan(0.5); // removes most of the task
    // Flat once the cutoff exceeds about 1.5 times the cycle.
    const h = TF_CUTOFFS.map((c) => sensitivity(x, w, c).honest);
    const flat = h.filter((_, i) => TF_CUTOFFS[i] >= 90);
    expect(Math.min(...flat) / Math.max(...flat)).toBeGreaterThan(0.99);
    expect(tfVoxel(x200, w, 128).keep).toBeCloseTo(0.25, 1); // only a quarter
    // Jittered events: over 80 % of the task survives any cutoff of 32 s or more.
    const xe = tfDesign('events');
    for (const c of TF_CUTOFFS.filter((c) => c >= 32)) expect(tfVoxel(xe, w, c).keep).toBeGreaterThan(0.8);
    // Whenever there is drift, the white-noise GLM t exceeds the honest t.
    for (const drift of [0.25, 1, 3])
      for (const des of [x, x200, xe])
        for (const c of [null, 32, 128, 480]) {
          const s = sensitivity(des, noiseWeights(drift), c);
          expect(s.t).toBeGreaterThan(s.honest);
        }
  });
});
