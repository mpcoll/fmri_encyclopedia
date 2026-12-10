/**
 * Resting-state and seed-based measures on the real ds000228 data (src/lib/fmri/realruns.ts for the voxel
 * slices, src/lib/fmri/realgroup.ts for the 155-participant region data): confound regression of a slice,
 * spectra, ALFF, fALFF, ReHo, seed correlation maps, scan-length stability, and the motion–connectivity
 * comparison of high- and low-motion participants.
 */
import { constant, corr, type Column } from './glm';
import { makeResidualizer, mean } from './preproc';
import { runColumn, pixelMni, type Run } from './realruns';
import { realClean, realEdges, type RealGroup, type RealModel, type RealSubject } from './realgroup';

/* ---------------------------------------------------------------- slice confound regression */

export type SliceModel = 'none' | 'drift' | '24P+2P' | '24P+2P+GSR';
export const SLICE_MODEL_LABELS: Record<SliceModel, string> = {
  none: 'As preprocessed',
  drift: 'Drift only',
  '24P+2P': '24P + WM/CSF',
  '24P+2P+GSR': '24P + WM/CSF + GSR',
};

const deriv = (a: ArrayLike<number>) => Float64Array.from(a as ArrayLike<number>, (v, t) => (t ? v - a[t - 1] : 0));
const sq = (a: ArrayLike<number>) => {
  const m = mean(a);
  return Float64Array.from(a as ArrayLike<number>, (v) => (v - m) ** 2);
};

/** Regressors of a slice model from the run's fMRIPrep confounds (without the constant). */
export function sliceConfounds(run: Run, model: SliceModel): Column[] {
  if (model === 'none') return [];
  const cos = Object.keys(run.confounds)
    .filter((k) => k.startsWith('cosine'))
    .map((k) => runColumn(run, k));
  if (model === 'drift') return cos;
  const p6 = ['trans_x', 'trans_y', 'trans_z', 'rot_x', 'rot_y', 'rot_z'].map((k) => runColumn(run, k));
  const p24 = [...p6, ...p6.map(deriv), ...p6.map(sq), ...p6.map((p) => sq(deriv(p)))];
  const out = [...cos, ...p24, runColumn(run, 'white_matter'), runColumn(run, 'csf')];
  if (model === '24P+2P+GSR') out.push(runColumn(run, 'global_signal'));
  return out;
}

function standardize(X: Column[]): Column[] {
  return X.flatMap((x) => {
    const m = mean(x);
    const sd = Math.sqrt(mean(Array.from(x, (v) => (v - m) ** 2)));
    return sd > 1e-10 ? [Float64Array.from(x, (v) => (v - m) / sd)] : [];
  });
}

const cleanCache = new WeakMap<Run, Map<SliceModel, Float64Array[]>>();
/** Voxel series after regressing out a slice model; the voxel mean is kept (needed for ALFF in % units). */
export function cleanSlice(run: Run, model: SliceModel): Float64Array[] {
  let m = cleanCache.get(run);
  if (!m) cleanCache.set(run, (m = new Map()));
  if (!m.has(model)) {
    if (model === 'none') m.set(model, run.data);
    else {
      const res = makeResidualizer([constant(run.nVol), ...standardize(sliceConfounds(run, model))]);
      m.set(
        model,
        run.data.map((y) => {
          const mu = mean(y);
          return res(y).map((v) => v + mu);
        }),
      );
    }
  }
  return m.get(model)!;
}

/** Number of regressors (constant included) of a slice model. */
export const sliceRegressorCount = (run: Run, model: SliceModel) => 1 + standardize(sliceConfounds(run, model)).length;

/** Series centred and scaled to unit norm, so that a dot product is a correlation. */
export function unitSeries(series: ArrayLike<number>[]): Float64Array[] {
  return series.map((y) => {
    const m = mean(y);
    let v = 0;
    for (let i = 0; i < y.length; i++) v += (y[i] - m) ** 2;
    const k = v > 0 ? 1 / Math.sqrt(v) : 0;
    return Float64Array.from(y as ArrayLike<number>, (a) => (a - m) * k);
  });
}

/* ---------------------------------------------------------------- seeds */

/** Indices of voxels within `radiusMm` of an MNI (x, y) position, optionally only of one tissue. */
export function voxelsNear(run: Run, x: number, y: number, radiusMm: number, tissue?: number): number[] {
  const out: number[] = [];
  run.voxels.forEach((p, v) => {
    const c = pixelMni(run, p);
    if ((c.x - x) ** 2 + (c.y - y) ** 2 <= radiusMm ** 2 && (tissue === undefined || run.tissue[v] === tissue)) out.push(v);
  });
  return out;
}

/**
 * Seed voxels around an MNI (x, y) position: the grey-matter voxels within `radiusMm`, or all brain voxels
 * there when fewer than 3 are grey matter.
 */
export function seedVoxels(run: Run, x: number, y: number, radiusMm = 6): number[] {
  const gm = voxelsNear(run, x, y, radiusMm, 1);
  return gm.length >= 3 ? gm : voxelsNear(run, x, y, radiusMm);
}

/** Correlation of every voxel with the mean series of the seed voxels. */
export function seedMap(unit: Float64Array[], seed: number[]): { r: Float64Array; seedSeries: Float64Array } {
  const n = unit[0].length;
  const s = new Float64Array(n);
  for (const v of seed) for (let t = 0; t < n; t++) s[t] += unit[v][t];
  const [su] = unitSeries([s]);
  const r = Float64Array.from(unit, (u) => {
    let a = 0;
    for (let t = 0; t < n; t++) a += u[t] * su[t];
    return a;
  });
  return { r, seedSeries: su };
}

/* ---------------------------------------------------------------- spectra, ALFF, fALFF, ReHo */

const trigCache = new Map<number, { cos: Float64Array; sin: Float64Array }>();
function trig(n: number) {
  if (!trigCache.has(n)) {
    const cos = new Float64Array(n);
    const sin = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / n);
      sin[i] = Math.sin((2 * Math.PI * i) / n);
    }
    trigCache.set(n, { cos, sin });
  }
  return trigCache.get(n)!;
}

/** Amplitude spectrum |Y(f)| (one-sided, mean removed) at frequencies k / (n·TR), k = 0 … n/2. */
export function amplitudeSpectrum(y: ArrayLike<number>, tr: number): { f: number[]; a: Float64Array } {
  const n = y.length;
  const m = mean(y);
  const { cos, sin } = trig(n);
  const K = Math.floor(n / 2);
  const a = new Float64Array(K + 1);
  for (let k = 0; k <= K; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const j = (k * i) % n;
      re += (y[i] - m) * cos[j];
      im -= (y[i] - m) * sin[j];
    }
    a[k] = Math.sqrt(re * re + im * im) / n;
  }
  return { f: Array.from({ length: K + 1 }, (_, k) => k / (n * tr)), a };
}

export const ALFF_BAND: [number, number] = [0.01, 0.08];

/**
 * ALFF: mean amplitude in the band (Zang et al., 2007), here in percent of the voxel's mean signal so that
 * voxels with different baseline intensities can be compared; fALFF: the band's share of the summed amplitude
 * over all frequencies above 0 (Zou et al., 2008).
 */
export function alffFalff(y: ArrayLike<number>, tr: number, band = ALFF_BAND): { alff: number; falff: number } {
  const { f, a } = amplitudeSpectrum(y, tr);
  const m = Math.abs(mean(y)) || 1;
  let inBand = 0;
  let nIn = 0;
  let all = 0;
  for (let k = 1; k < f.length; k++) {
    all += a[k];
    if (f[k] >= band[0] && f[k] <= band[1]) {
      inBand += a[k];
      nIn++;
    }
  }
  return { alff: (100 * 2 * inBand) / (nIn || 1) / m, falff: all > 0 ? inBand / all : 0 };
}

/** Ranks (1 … n, ties averaged) of a series. */
function ranks(y: ArrayLike<number>): Float64Array {
  const idx = Array.from({ length: y.length }, (_, i) => i).sort((a, b) => y[a] - y[b]);
  const r = new Float64Array(y.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && y[idx[j + 1]] === y[idx[i]]) j++;
    for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}

/** Kendall's coefficient of concordance W of K series over n time points (Zang et al., 2004). */
export function kendallW(series: ArrayLike<number>[]): number {
  const K = series.length;
  const n = series[0].length;
  const R = new Float64Array(n);
  for (const s of series) {
    const r = ranks(s);
    for (let t = 0; t < n; t++) R[t] += r[t];
  }
  const Rm = mean(R);
  let S = 0;
  for (let t = 0; t < n; t++) S += (R[t] - Rm) ** 2;
  return (12 * S) / (K * K * (n ** 3 - n));
}

/**
 * ReHo on a slice: Kendall's W of each voxel and its in-plane neighbours (3 × 3, so up to 9 voxels; the
 * usual 3D version uses 27). Voxels with fewer than 7 brain voxels in the neighbourhood get NaN.
 */
export function rehoSlice(run: Run, series: Float64Array[]): Float64Array {
  const at = new Map(run.voxels.map((p, v) => [p, v]));
  return Float64Array.from(run.voxels, (p) => {
    const col = p % run.nx;
    const row = Math.floor(p / run.nx);
    const nb: Float64Array[] = [];
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || c >= run.nx || r < 0 || r >= run.ny) continue;
        const v = at.get(r * run.nx + c);
        if (v !== undefined) nb.push(series[v]);
      }
    return nb.length >= 7 ? kendallW(nb) : NaN;
  });
}

export type LocalMeasure = 'alff' | 'falff' | 'reho';

const localCache = new WeakMap<Run, Map<string, Float64Array>>();
/** One local measure for every voxel of a run, after a slice model (cached). */
export function localMeasure(run: Run, measure: LocalMeasure, model: SliceModel): Float64Array {
  let m = localCache.get(run);
  if (!m) localCache.set(run, (m = new Map()));
  const key = `${measure}|${model}`;
  if (!m.has(key)) {
    const s = cleanSlice(run, model);
    if (measure === 'reho') m.set(key, rehoSlice(run, s));
    else {
      const both = s.map((y) => alffFalff(y, run.tr));
      m.set(
        `alff|${model}`,
        Float64Array.from(both, (b) => b.alff),
      );
      m.set(
        `falff|${model}`,
        Float64Array.from(both, (b) => b.falff),
      );
    }
  }
  return m.get(key)!;
}

/** Mean of a voxel measure within one tissue (1 GM, 2 WM, 3 CSF), ignoring NaN. */
export function tissueMean(run: Run, values: ArrayLike<number>, tissue: number): number {
  let s = 0;
  let k = 0;
  run.tissue.forEach((t, v) => {
    if (t === tissue && Number.isFinite(values[v])) {
      s += values[v];
      k++;
    }
  });
  return k ? s / k : NaN;
}

/**
 * Mean amplitude (or, with `power`, squared-amplitude) spectrum of the voxels of one tissue, normalized to sum
 * to 1 over f > 0.
 */
export function tissueSpectrum(run: Run, series: Float64Array[], tissue: number, power = false): { f: number[]; a: number[] } {
  let f: number[] = [];
  let acc: Float64Array | null = null;
  let k = 0;
  series.forEach((y, v) => {
    if (run.tissue[v] !== tissue) return;
    const s = amplitudeSpectrum(y, run.tr);
    f = s.f;
    if (!acc) acc = new Float64Array(s.a.length);
    for (let i = 0; i < s.a.length; i++) acc[i] += power ? s.a[i] * s.a[i] : s.a[i];
    k++;
  });
  if (!acc || !k) return { f: [], a: [] };
  const a = Array.from(acc as Float64Array, (v) => v / k);
  const tot = a.slice(1).reduce((x, y) => x + y, 0) || 1;
  return { f, a: a.map((v, i) => (i ? v / tot : 0)) };
}

/** Share of a spectrum's sum (f > 0) that lies below a frequency. */
export function shareBelow(sp: { f: number[]; a: number[] }, fMax: number): number {
  let s = 0;
  let all = 0;
  for (let i = 1; i < sp.f.length; i++) {
    all += sp.a[i];
    if (sp.f[i] < fMax) s += sp.a[i];
  }
  return all ? s / all : 0;
}

/* ---------------------------------------------------------------- group: scan length */

const groupCleanCache = new WeakMap<RealGroup, Map<string, Float64Array[][]>>();
function cleanStore(g: RealGroup, model: RealModel): Float64Array[][] {
  let m = groupCleanCache.get(g);
  if (!m) groupCleanCache.set(g, (m = new Map()));
  if (!m.has(model)) m.set(model, []);
  return m.get(model)!;
}

/**
 * Cleans participants for a model into the page cache for about `budgetMs`, so that a demo can spread the
 * work (about 0.7 s for all 155 participants) over several animation frames. Returns the fraction done.
 */
export function groupCleanStep(g: RealGroup, model: RealModel, budgetMs = 50): number {
  const done = cleanStore(g, model);
  const t0 = Date.now();
  while (done.length < g.subjects.length && Date.now() - t0 < budgetMs)
    done.push(realClean(g.subjects[done.length], model, undefined, g.tr));
  return done.length / g.subjects.length;
}

/** Fraction of participants already cleaned for a model (1 when groupClean would return at once). */
export function groupCleanProgress(g: RealGroup, model: RealModel): number {
  return cleanStore(g, model).length / g.subjects.length;
}

/** Every participant's region series after a model (whole run), cached per model. */
export function groupClean(g: RealGroup, model: RealModel): Float64Array[][] {
  while (groupCleanStep(g, model, Infinity) < 1);
  return cleanStore(g, model);
}

/** Means of y within bins of x ([edges[k], edges[k+1])); NaN for empty bins. */
export function binMeans(x: ArrayLike<number>, y: ArrayLike<number>, edges: number[]): number[] {
  const s = new Float64Array(edges.length - 1);
  const k = new Float64Array(edges.length - 1);
  for (let i = 0; i < x.length; i++)
    for (let b = 0; b < edges.length - 1; b++)
      if (x[i] >= edges[b] && x[i] < edges[b + 1]) {
        s[b] += y[i];
        k[b]++;
        break;
      }
  return Array.from(s, (v, b) => (k[b] ? v / k[b] : NaN));
}

const seg = (series: Float64Array[], a: number, b: number) => series.map((x) => x.subarray(a, b));

export interface ScanLengthPoint {
  nVol: number;
  minutes: number;
  /** Mean over participants of r(edges from the first nVol volumes, edges from the reference half). */
  individual: number;
  /** r between the group-mean matrices of the two parts. */
  group: number;
}

export interface ScanLengthReference {
  /** Indices of the included participants. */
  idx: number[];
  /** Each included participant's edges from their last `ref` volumes. */
  refEdges: number[][];
  /** Group mean (Fisher z) of the reference edges. */
  refGroup: number[];
}

const atanhC = (r: number) => Math.atanh(Math.max(-0.999, Math.min(0.999, r)));

/** The reference half of the scan-length comparison: every included participant's last `ref` volumes. */
export function scanLengthReference(g: RealGroup, model: RealModel, ref = 80, include?: (s: RealSubject) => boolean): ScanLengthReference {
  const all = groupClean(g, model);
  const idx = g.subjects.map((s, i) => (!include || include(s) ? i : -1)).filter((i) => i >= 0);
  const refEdges = idx.map((i) => {
    const s = g.subjects[i];
    return realEdges(g, seg(all[i], s.nVol - ref, s.nVol));
  });
  return { idx, refEdges, refGroup: g.edges.map((_, e) => mean(refEdges.map((x) => atanhC(x[e])))) };
}

/** Edges from each participant's first nVol volumes compared with the reference (individually and as group means). */
export function scanLengthPoint(g: RealGroup, model: RealModel, nVol: number, ref: ScanLengthReference): ScanLengthPoint {
  const all = groupClean(g, model);
  const es = ref.idx.map((i) => realEdges(g, seg(all[i], 0, nVol)));
  const groupMean = g.edges.map((_, e) => mean(es.map((x) => atanhC(x[e]))));
  return {
    nVol,
    minutes: (nVol * g.tr) / 60,
    individual: mean(es.map((e, k) => corr(e, ref.refEdges[k]))),
    group: corr(groupMean, ref.refGroup),
  };
}

/**
 * Stability of connectivity as a function of the number of volumes: each participant's edges from the first
 * nVol volumes are compared with their edges from the last `ref` volumes (which do not overlap when nVol ≤
 * nVolMin − ref).
 */
export function scanLengthCurve(
  g: RealGroup,
  model: RealModel,
  lengths: number[],
  ref = 80,
  include?: (s: RealSubject) => boolean,
): ScanLengthPoint[] {
  const r = scanLengthReference(g, model, ref, include);
  return lengths.map((n) => scanLengthPoint(g, model, n, r));
}

/* ---------------------------------------------------------------- group: high vs low motion */

export interface MotionSplit {
  /** Per edge: mean Fisher z of the high-motion half minus the low-motion half. */
  delta: number[];
  nHigh: number;
  nLow: number;
  fdHigh: number;
  fdLow: number;
  ageHigh: number;
  ageLow: number;
  /** Correlation of delta with edge length. */
  distanceR: number;
  /** Mean delta (in r units, approximately) over edges shorter than 50 mm and longer than 100 mm. */
  short: number;
  long: number;
  /** Indices (into g.subjects) of the two halves. */
  high: number[];
  low: number[];
}

/** Linear-regression residuals of y on x (with intercept). */
function residualOn(y: number[], x: number[]): number[] {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  x.forEach((v, i) => {
    sxy += (v - mx) * (y[i] - my);
    sxx += (v - mx) ** 2;
  });
  const b = sxx ? sxy / sxx : 0;
  return y.map((v, i) => v - my - b * (x[i] - mx));
}

/**
 * Splits the included participants at the median of mean FD (or of mean FD adjusted for age when
 * `adjustAge`) and compares their connectivity edge by edge (Power et al., 2012; Satterthwaite et al., 2012).
 */
export function motionSplit(g: RealGroup, model: RealModel, include?: (s: RealSubject) => boolean, adjustAge = false): MotionSplit {
  const all = groupClean(g, model);
  const idx = g.subjects.map((s, i) => (!include || include(s) ? i : -1)).filter((i) => i >= 0);
  const subs = idx.map((i) => g.subjects[i]);
  const fd = subs.map((s) => s.meanFd);
  const score = adjustAge
    ? residualOn(
        fd,
        subs.map((s) => s.age),
      )
    : fd;
  const med = [...score].sort((a, b) => a - b)[Math.floor(score.length / 2)];
  const high = idx.filter((_, k) => score[k] >= med);
  const low = idx.filter((_, k) => score[k] < med);
  const z = (i: number) => realEdges(g, all[i]).map(atanhC);
  const zh = high.map(z);
  const zl = low.map(z);
  const delta = g.edges.map((_, e) => mean(zh.map((x) => x[e])) - mean(zl.map((x) => x[e])));
  const dist = g.edges.map((e) => e.dist);
  const pick = (f: (d: number) => boolean) => mean(delta.filter((_, e) => f(dist[e])));
  const S = (list: number[], f: (s: RealSubject) => number) => mean(list.map((i) => f(g.subjects[i])));
  return {
    delta,
    nHigh: high.length,
    nLow: low.length,
    fdHigh: S(high, (s) => s.meanFd),
    fdLow: S(low, (s) => s.meanFd),
    ageHigh: S(high, (s) => s.age),
    ageLow: S(low, (s) => s.age),
    distanceR: corr(delta, dist),
    short: pick((d) => d < 50),
    long: pick((d) => d > 100),
    high,
    low,
  };
}
