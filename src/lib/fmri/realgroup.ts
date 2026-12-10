/**
 * Real resting-state-like data for the denoising demos: 155 participants of OpenNeuro ds000228 (Richardson et
 * al., 2018; 122 children aged 3–12 and 33 adults watching a short animated film, 168 volumes, TR 2 s),
 * preprocessed with fMRIPrep 21.0.2 by the OpenNeuro team. scripts/extract_group_rois.py and
 * scripts/make_real_group.py extract 40 regions of the Seitzman et al. (2020) atlas (8 in each of 5 networks)
 * and the fMRIPrep confounds; this module decodes them and implements the confound models, censoring and
 * the QC-FC benchmarks (Ciric et al., 2017; Parkes et al., 2018) in the browser.
 */
import { constant, corr, type Column } from './glm';
import { makeResidualizer, mean } from './preproc';
import { censorMask, criticalR } from './connectivity';

export const NET_LABELS: Record<string, string> = {
  DefaultMode: 'Default',
  DorsalAttention: 'Dorsal attention',
  FrontoParietal: 'Frontoparietal',
  SomatomotorDorsal: 'Somatomotor',
  Visual: 'Visual',
};
export const NET_COLORS: Record<string, string> = {
  DefaultMode: '#c2410c',
  DorsalAttention: '#0f766e',
  FrontoParietal: '#be185d',
  SomatomotorDorsal: '#a16207',
  Visual: '#6d28d9',
};

export interface Roi {
  net: string;
  x: number;
  y: number;
  z: number;
}
export interface Edge {
  i: number;
  j: number;
  dist: number;
  within: boolean;
}
export interface RealSubject {
  id: string;
  age: number;
  sex: 'M' | 'F';
  group: 'child' | 'adult';
  nVol: number;
  meanFd: number;
  /** ICA-AROMA: components estimated and classified as motion. */
  nComp: number;
  nNoise: number;
  /** One series per region. */
  roi: Float64Array[];
  /** Region series after non-aggressive ICA-AROMA (once the ICA-AROMA file is loaded). */
  aroma?: Float64Array[];
  /** White-matter, CSF and global signals after the same non-aggressive ICA-AROMA cleaning. */
  aromaConf?: Record<string, Float64Array>;
  conf: Record<string, Float64Array>;
  fd: number[];
  /** Standardized DVARS from fMRIPrep (≈1 for a typical volume). */
  dvars: number[];
}
export interface RealGroup {
  tr: number;
  rois: Roi[];
  nets: string[];
  edges: Edge[];
  subjects: RealSubject[];
}

interface CoreFile {
  tr: number;
  rois: Roi[];
  confNames: string[];
  subjects: (Omit<RealSubject, 'roi' | 'conf' | 'fd' | 'dvars' | 'aroma'> & { ts: string; tsScale: number[]; conf: string; confScale: number[] })[];
}
interface AromaFile {
  confNames: string[];
  subjects: { id: string; ts: string; tsScale: number[]; conf: string; confScale: number[] }[];
}

function bytes(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Columns of a time-major (nVol × nCol) quantized matrix. */
function columns(q: Int8Array | Int16Array, scale: number[], nVol: number): Float64Array[] {
  const nc = scale.length;
  return scale.map((s, c) => {
    const out = new Float64Array(nVol);
    for (let t = 0; t < nVol; t++) out[t] = q[t * nc + c] * s;
    return out;
  });
}

export function decodeGroup(f: CoreFile): RealGroup {
  const nets = [...new Set(f.rois.map((r) => r.net))];
  const edges: Edge[] = [];
  for (let i = 0; i < f.rois.length; i++)
    for (let j = i + 1; j < f.rois.length; j++) {
      const a = f.rois[i];
      const b = f.rois[j];
      edges.push({ i, j, dist: Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), within: a.net === b.net });
    }
  const subjects = f.subjects.map(({ ts, tsScale, conf, confScale, ...s }) => {
    const roi = columns(new Int8Array(bytes(ts)), tsScale, s.nVol);
    const cols = columns(new Int16Array(bytes(conf)), confScale, s.nVol);
    const c = Object.fromEntries(f.confNames.map((n, k) => [n, cols[k]]));
    // Packed series are centred; FD and DVARS need their level back (both are 0 at the first volume).
    const fd = Array.from(c.framewise_displacement, (v) => v - c.framewise_displacement[0]);
    const dvars = Array.from(c.std_dvars, (v) => v - c.std_dvars[0]);
    return { ...s, roi, conf: c, fd, dvars };
  });
  return { tr: f.tr, rois: f.rois, nets, edges, subjects };
}

export function attachAroma(g: RealGroup, f: AromaFile) {
  const byId = new Map(f.subjects.map((s) => [s.id, s]));
  for (const s of g.subjects) {
    const a = byId.get(s.id);
    if (!a) continue;
    s.aroma = columns(new Int8Array(bytes(a.ts)), a.tsScale, s.nVol);
    const cols = columns(new Int16Array(bytes(a.conf)), a.confScale, s.nVol);
    s.aromaConf = Object.fromEntries(f.confNames.map((n, k) => [n, cols[k]]));
  }
}

const base = () => {
  const b = import.meta.env.BASE_URL;
  return `${b.endsWith('/') ? b : `${b}/`}demo-data/real-group/`;
};
let groupPromise: Promise<RealGroup> | null = null;
let aromaPromise: Promise<RealGroup> | null = null;
export function loadGroup(): Promise<RealGroup> {
  groupPromise ??= fetch(`${base()}core.json`)
    .then((r) => r.json())
    .then(decodeGroup);
  return groupPromise;
}
export function loadGroupWithAroma(): Promise<RealGroup> {
  aromaPromise ??= Promise.all([loadGroup(), fetch(`${base()}aroma.json`).then((r) => r.json())]).then(([g, a]) => {
    attachAroma(g, a);
    return g;
  });
  return aromaPromise;
}

// ---------------------------------------------------------------- confound models

export type RealModel = 'drift' | '6P' | '24P' | '24P+2P' | 'aCompCor' | '36P' | '24P+2P+GSR' | 'AROMA+2P' | 'AROMA+2P+GSR';

export const REAL_MODEL_LABELS: Record<RealModel, string> = {
  drift: 'Drift only',
  '6P': '6P',
  '24P': '24P',
  '24P+2P': '24P + WM/CSF',
  aCompCor: 'aCompCor',
  '36P': '36P',
  '24P+2P+GSR': '24P + WM/CSF + GSR',
  'AROMA+2P': 'ICA-AROMA + WM/CSF',
  'AROMA+2P+GSR': 'ICA-AROMA + WM/CSF + GSR',
};

const MOTION = ['trans_x', 'trans_y', 'trans_z', 'rot_x', 'rot_y', 'rot_z'];
const deriv = (a: ArrayLike<number>) => Float64Array.from(a as ArrayLike<number>, (v, t) => (t ? v - a[t - 1] : 0));
const square = (a: ArrayLike<number>) => {
  const m = mean(a);
  return Float64Array.from(a as ArrayLike<number>, (v) => (v - m) ** 2);
};
const expand4 = (cols: Column[]) => [...cols, ...cols.map(deriv), ...cols.map(square), ...cols.map((c) => square(deriv(c)))];

/** fMRIPrep's discrete cosine basis (period ≥ 128 s, without the constant): 4 columns for these runs. */
export function fmriprepCosines(n: number, tr: number): Column[] {
  const order = Math.floor((2 * n * tr) / 128);
  return Array.from({ length: Math.max(0, order - 1) }, (_, k) => Float64Array.from({ length: n }, (_, i) => Math.sqrt(2 / n) * Math.cos((Math.PI / n) * (i + 0.5) * (k + 1))));
}

const isAroma = (m: RealModel) => m.startsWith('AROMA');

const confCache = new WeakMap<RealSubject, Map<string, Column[]>>();

/**
 * Nuisance regressors of a model (all models also include the cosine drift terms). With ICA-AROMA, the
 * white-matter, CSF and global signals are those of the AROMA-cleaned data.
 */
export function realConfounds(s: RealSubject, model: RealModel, tr = 2): Column[] {
  const key = `${model}|${tr}`;
  let m = confCache.get(s);
  if (!m) confCache.set(s, (m = new Map()));
  if (!m.has(key)) m.set(key, buildConfounds(s, model, tr));
  return m.get(key)!;
}

function buildConfounds(s: RealSubject, model: RealModel, tr: number): Column[] {
  const c = s.conf;
  const p6 = MOTION.map((k) => c[k]);
  const t = isAroma(model) && s.aromaConf ? s.aromaConf : c;
  const tissue = [t.white_matter, t.csf];
  const comps = Object.keys(c)
    .filter((k) => /^[wc]_comp_cor_0[0-4]$/.test(k))
    .map((k) => c[k])
    .filter((x) => x.some((v) => v !== 0));
  const drift = fmriprepCosines(s.nVol, tr);
  const extra: Record<RealModel, Column[]> = {
    drift: [],
    '6P': p6,
    '24P': expand4(p6),
    '24P+2P': [...expand4(p6), ...tissue],
    aCompCor: [...p6, ...comps],
    '36P': [...expand4(p6), ...expand4([...tissue, c.global_signal])],
    '24P+2P+GSR': [...expand4(p6), ...tissue, c.global_signal],
    'AROMA+2P': tissue,
    'AROMA+2P+GSR': [...tissue, t.global_signal],
  };
  return [...drift, ...extra[model]];
}

export interface CensorOptions {
  fdThr: number;
  dvThr?: number | null;
  before?: number;
  after?: number;
  minSegment?: number;
}

export function realCensorMask(s: RealSubject, o: CensorOptions): boolean[] {
  return censorMask(s.fd, o.dvThr != null ? s.dvars : null, o);
}

/** Z-score columns over the kept volumes (keeps the inverse well conditioned), dropping constant ones. */
function standardize(X: Column[]): Column[] {
  const out: Column[] = [];
  for (const x of X) {
    const m = mean(x);
    let v = 0;
    for (const a of x) v += (a - m) ** 2;
    const sd = Math.sqrt(v / x.length);
    if (sd > 1e-10) out.push(Float64Array.from(x, (a) => (a - m) / sd));
  }
  return out;
}

/** Residual region series of one participant, fitting only the kept volumes; returns the kept residuals. */
export function realClean(s: RealSubject, model: RealModel, keep?: boolean[], tr = 2): Float64Array[] {
  const idx = keep ? keep.flatMap((k, t) => (k ? [t] : [])) : Array.from({ length: s.nVol }, (_, t) => t);
  const sub = (a: ArrayLike<number>) => Float64Array.from(idx, (t) => a[t]);
  const X = [constant(idx.length), ...standardize(realConfounds(s, model, tr).map(sub))];
  const res = makeResidualizer(X);
  const series = isAroma(model) ? s.aroma ?? s.roi : s.roi;
  return series.map((r) => res(sub(r)));
}

/** Correlation of every edge (series are centred and scaled once, then each edge is a dot product). */
export function realEdges(g: RealGroup, series: Float64Array[]): number[] {
  const z = series.map((x) => {
    const m = mean(x);
    let v = 0;
    for (const a of x) v += (a - m) ** 2;
    const k = v > 0 ? 1 / Math.sqrt(v) : 0;
    return Float64Array.from(x, (a) => (a - m) * k);
  });
  const n = series[0].length;
  return g.edges.map((e) => {
    const a = z[e.i];
    const b = z[e.j];
    let s = 0;
    for (let t = 0; t < n; t++) s += a[t] * b[t];
    return s;
  });
}

const atanhR = (r: number) => Math.atanh(Math.max(-0.999999, Math.min(0.999999, r)));

/** Fewest participants for which QC-FC is computed. */
export const MIN_QCFC_N = 10;

export interface RealBenchmarks {
  meanFc: number[];
  /** Partial correlation of each edge with mean FD across participants, controlling for age and sex. */
  qcfc: number[];
  pctSig: number;
  medianAbsQcfc: number;
  distanceDependence: number;
  separation: number;
  /** Mean regressors plus censored volumes per included participant. */
  dofLost: number;
  meanRegressors: number;
  nIncluded: number;
  /** Participants excluded because too few volumes were left after censoring. */
  nTooShort: number;
  meanR: number;
  pctNegative: number;
  /** Mean FD of the included participants. */
  meanFdIncluded: number;
  includedIds: Set<string>;
}

export interface BenchmarkOptions {
  censor?: CensorOptions | null;
  /** Minimum volumes left after censoring (default 120 = 4 min). */
  minVolumes?: number;
  /** Which participants to consider. */
  include?: (s: RealSubject) => boolean;
}

/** Residualize v on the columns of Z (with constant), across participants. */
function partialOut(Z: Column[], v: number[]): Float64Array {
  return makeResidualizer(Z)(v);
}

export function realBenchmark(g: RealGroup, model: RealModel, o: BenchmarkOptions = {}): RealBenchmarks {
  const minV = o.minVolumes ?? 120;
  const fcs: number[][] = [];
  const used: RealSubject[] = [];
  let dof = 0;
  let nReg = 0;
  let tooShort = 0;
  for (const s of g.subjects) {
    if (o.include && !o.include(s)) continue;
    const keep = o.censor ? realCensorMask(s, o.censor) : undefined;
    const nk = keep ? keep.filter(Boolean).length : s.nVol;
    const p = realConfounds(s, model, g.tr).length + (isAroma(model) ? s.nNoise : 0);
    if (nk < minV || nk < p + 20) {
      tooShort++;
      continue;
    }
    dof += p + (s.nVol - nk);
    nReg += p;
    fcs.push(realEdges(g, realClean(s, model, keep, g.tr)));
    used.push(s);
  }
  const n = fcs.length;
  const E = g.edges.length;
  const z = fcs.map((f) => f.map(atanhR));
  const meanFc = g.edges.map((_, e) => Math.tanh(mean(z.map((f) => f[e]))));
  // With too few participants QC-FC is undefined (NaN), not zero.
  let qcfc = g.edges.map(() => NaN);
  if (n >= MIN_QCFC_N) {
    const Z = [constant(n), Float64Array.from(used, (s) => s.age), Float64Array.from(used, (s) => (s.sex === 'F' ? 1 : 0))];
    const fdR = partialOut(Z, used.map((s) => s.meanFd));
    qcfc = g.edges.map((_, e) => corr(partialOut(Z, z.map((f) => f[e])), fdR));
  }
  // Partial correlation with 2 covariates: df = n − 2 − 2.
  const rc = criticalR(Math.max(n - 2, 4));
  const abs = qcfc.map(Math.abs).sort((a, b) => a - b);
  const within = meanFc.filter((_, e) => g.edges[e].within);
  const between = meanFc.filter((_, e) => !g.edges[e].within);
  return {
    meanFc,
    qcfc,
    pctSig: n >= MIN_QCFC_N ? qcfc.filter((r) => Math.abs(r) > rc).length / E : NaN,
    medianAbsQcfc: n >= MIN_QCFC_N ? abs[Math.floor(E / 2)] : NaN,
    distanceDependence: n >= MIN_QCFC_N
      ? corr(
          qcfc,
          g.edges.map((e) => e.dist),
        )
      : NaN,
    separation: mean(within) - mean(between),
    dofLost: n ? dof / n : 0,
    meanRegressors: n ? nReg / n : 0,
    nIncluded: n,
    nTooShort: tooShort,
    meanR: mean(meanFc),
    pctNegative: meanFc.filter((r) => r < 0).length / E,
    meanFdIncluded: n ? mean(used.map((s) => s.meanFd)) : 0,
    includedIds: new Set(used.map((s) => s.id)),
  };
}

/** Critical |r| for the age- and sex-partialled QC-FC of n participants. */
export const qcfcCritical = (n: number) => criticalR(Math.max(n - 2, 4));

/** Symmetric matrix (row-major) from an edge vector. */
export function realEdgeMatrix(g: RealGroup, edges: number[], diag = NaN): Float64Array {
  const N = g.rois.length;
  const M = new Float64Array(N * N);
  for (let i = 0; i < N; i++) M[i * N + i] = diag;
  g.edges.forEach((e, k) => {
    M[e.i * N + e.j] = edges[k];
    M[e.j * N + e.i] = edges[k];
  });
  return M;
}
