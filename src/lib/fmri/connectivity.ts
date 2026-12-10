/**
 * A simulated resting-state study for the denoising demos: 16 regions in four networks, each with a
 * few voxels, plus white-matter and CSF voxels, in a group of participants who move by different
 * amounts. Each voxel's series is the sum of:
 *  - neural signal: a network factor, a region-specific factor and, optionally, a fluctuation shared
 *    by all grey matter (the neural part of the global signal);
 *  - physiological noise: three shared factors, strongest in CSF;
 *  - head-motion artifacts: a linear function of the six realignment parameters and of their squares,
 *    with spatially smooth loadings (what motion regressors can model), plus a signal drop after each
 *    abrupt movement that decays over about 8 s, with a widespread component and a spatially smooth,
 *    event-specific component (what they cannot model);
 *  - grey-matter signal dips after deep breaths, which are more frequent in participants who move;
 *  - thermal noise.
 * Units are arbitrary; amplitudes are chosen so that the benchmarks behave as in published comparisons
 * of denoising strategies (Ciric et al., 2017; Parkes et al., 2018), not to match any dataset.
 */
import { ar1Noise, constant, corr, rng, type Column } from './glm';
import { makeResidualizer, mean } from './preproc';

export const NETWORKS = [
  { name: 'Default', color: '#c2410c' },
  { name: 'Dorsal attention', color: '#0f766e' },
  { name: 'Visual', color: '#6d28d9' },
  { name: 'Somatomotor', color: '#a16207' },
] as const;

/** Region centres in mm on an axial-like plane (x: left–right, y: posterior–anterior). */
export const ROIS: { name: string; net: number; x: number; y: number }[] = [
  { name: 'mPFC', net: 0, x: 0, y: 60 },
  { name: 'PCC', net: 0, x: 0, y: -45 },
  { name: 'L angular', net: 0, x: -48, y: -55 },
  { name: 'R angular', net: 0, x: 48, y: -55 },
  { name: 'L FEF', net: 1, x: -30, y: 8 },
  { name: 'R FEF', net: 1, x: 30, y: 8 },
  { name: 'L IPS', net: 1, x: -30, y: -40 },
  { name: 'R IPS', net: 1, x: 30, y: -40 },
  { name: 'L V1', net: 2, x: -10, y: -82 },
  { name: 'R V1', net: 2, x: 10, y: -82 },
  { name: 'L MT', net: 2, x: -44, y: -68 },
  { name: 'R MT', net: 2, x: 44, y: -68 },
  { name: 'L M1', net: 3, x: -36, y: -16 },
  { name: 'R M1', net: 3, x: 36, y: -16 },
  { name: 'SMA', net: 3, x: 0, y: -4 },
  { name: 'R S1', net: 3, x: 50, y: -28 },
];
export const N_ROI = ROIS.length;
const VOX_PER_ROI = 6;
const N_WM = 40;
const N_CSF = 20;

/** Edges (i < j) in a fixed order, with their length in mm and whether both ends share a network. */
export const EDGES: { i: number; j: number; dist: number; within: boolean }[] = [];
for (let i = 0; i < N_ROI; i++)
  for (let j = i + 1; j < N_ROI; j++)
    EDGES.push({ i, j, dist: Math.hypot(ROIS[i].x - ROIS[j].x, ROIS[i].y - ROIS[j].y), within: ROIS[i].net === ROIS[j].net });

type Field = (x: number, y: number) => number;

/**
 * A smooth random field with roughly unit variance: a sum of Gaussian bumps of random sign at random
 * positions (width 25 mm), so that values at two points become less similar with distance.
 */
function smoothField(rand: () => number): Field {
  const bumps = Array.from({ length: 30 }, () => ({ x: 180 * (rand() - 0.5), y: 220 * (rand() - 0.5), a: rand() < 0.5 ? -1 : 1 }));
  const raw = (x: number, y: number) => bumps.reduce((s, b) => s + b.a * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * 25 * 25)), 0);
  let m = 0;
  let m2 = 0;
  let n = 0;
  for (let gx = -60; gx <= 60; gx += 15)
    for (let gy = -80; gy <= 80; gy += 20) {
      const v = raw(gx, gy);
      m += v;
      m2 += v * v;
      n++;
    }
  m /= n;
  const sd = Math.sqrt(Math.max(1e-9, m2 / n - m * m));
  return (x, y) => (raw(x, y) - m) / sd;
}

/** Squared normalized distance from the centre of the brain ellipse: ~0 deep, ~1 at the cortex edge. */
const edgeness = (x: number, y: number) => (x / 70) ** 2 + (y / 88) ** 2;

/** Gamma-shaped response to a deep breath, peaking near 10 s, normalized to a peak of 1. */
function breathResponse(tr: number, n: number): Float64Array {
  const out = new Float64Array(n);
  let mx = 0;
  for (let i = 0; i < n; i++) {
    const t = i * tr;
    out[i] = t ** 3 * Math.exp(-t / (10 / 3));
    mx = Math.max(mx, out[i]);
  }
  return out.map((v) => v / mx);
}

/** Amplitudes of the motion artifacts (per mm of displacement, per mm² of squared displacement, per mm of FD above 0.15 mm). */
export const AMP = { lin: 4, sq: 8, drop: 0.5, dropField: 0.5, dropEdge: 0.1, dropWm: 0.4, dropCsf: 0.5, dropTau: 8, breath: 1 };

export interface SubjectOptions {
  seed: number;
  /** Motion scale: standard deviation (mm) of each frame-to-frame change in the realignment parameters. */
  motion: number;
  nVol?: number;
  tr?: number;
  /** Amplitude of the neural fluctuation shared by all grey matter. */
  neuralGlobal?: number;
  /** Make the default and dorsal attention networks truly anticorrelated. */
  anticorrelated?: boolean;
  /** Scale of the motion and breathing artifacts (1 = default). */
  artifacts?: number;
}

export interface Subject {
  nVol: number;
  tr: number;
  /** Realignment parameters: 3 translations (mm), 3 rotations (rad), each nVol long. */
  params: Float64Array[];
  fd: number[];
  meanFd: number;
  gm: Float64Array[];
  /** Region index of each grey-matter voxel. */
  gmRoi: number[];
  wm: Float64Array[];
  csf: Float64Array[];
  /** Region series (mean of their voxels). */
  roi: Float64Array[];
  /** Mean over all brain voxels. */
  global: Float64Array;
  wmMean: Float64Array;
  csfMean: Float64Array;
  /** Volumes of abrupt movements and of deep breaths (for reference). */
  bursts: number[];
  breaths: number[];
}

export function simulateSubject(o: SubjectOptions): Subject {
  const nVol = o.nVol ?? 300;
  const tr = o.tr ?? 2;
  const art = o.artifacts ?? 1;
  const ng = o.neuralGlobal ?? 0.35;
  const { rand, randn } = rng(1000 + o.seed * 7919);
  const poisson = (lam: number) => {
    let k = 0;
    let p = Math.exp(-lam);
    let s = p;
    const u = rand();
    while (u > s && k < 50) {
      k++;
      p *= lam / k;
      s += p;
    }
    return k;
  };

  // Realignment parameters: a slowly wandering position plus abrupt movements that partly return.
  const m = o.motion;
  const params = Array.from({ length: 6 }, (_, k) => {
    const p = new Float64Array(nVol);
    const sc = k < 3 ? 1 : 1 / 50;
    let a = 0;
    for (let t = 0; t < nVol; t++) {
      a = 0.97 * a + 0.35 * m * sc * randn();
      p[t] = a;
    }
    return p;
  });
  const nBursts = poisson(150 * m * art);
  const bursts: number[] = [];
  for (let b = 0; b < nBursts; b++) {
    const t0 = 5 + Math.floor(rand() * (nVol - 10));
    bursts.push(t0);
    const size = 0.2 + 1.3 * rand();
    const dir = Array.from({ length: 6 }, () => randn());
    const nd = Math.hypot(...dir);
    for (let t = t0; t < nVol; t++) {
      const k = t - t0;
      const prof = k === 0 ? 1 : k === 1 ? 0.5 : 0.25 * 0.9 ** (k - 2);
      if (prof < 1e-3) break;
      for (let j = 0; j < 6; j++) params[j][t] += ((size * dir[j]) / nd) * prof * (j < 3 ? 1 : 1 / 50);
    }
  }
  bursts.sort((a, b) => a - b);
  const fd = Array.from({ length: nVol }, (_, t) => {
    if (!t) return 0;
    let s = 0;
    for (let j = 0; j < 6; j++) s += Math.abs(params[j][t] - params[j][t - 1]) * (j < 3 ? 1 : 50);
    return s;
  });

  // Signal drop after abrupt movements, each with its own spatial pattern.
  const events = fd
    .map((f, t) => ({ t, kick: Math.max(0, f - 0.15) }))
    .filter((e) => e.kick > 0)
    .map((e) => ({ ...e, field: smoothField(rand) }));
  const decay = Array.from({ length: 12 }, (_, k) => Math.exp(-(k * tr) / AMP.dropTau) * (k === 0 ? 1.3 : 1));

  // Deep breaths, more frequent in participants who move more, often at the time of a movement.
  const nBreaths = poisson((0.5 + 25 * m) * art);
  const breaths = Array.from({ length: nBreaths }, () => (bursts.length && rand() < 0.5 ? bursts[Math.floor(rand() * bursts.length)] : Math.floor(rand() * nVol)));
  const hB = breathResponse(tr, nVol);
  const breath = new Float64Array(nVol);
  for (const b of breaths) for (let t = b; t < nVol; t++) breath[t] += hB[t - b];

  // Neural factors.
  const rhoN = Math.exp(-tr / 6);
  const net = NETWORKS.map(() => ar1Noise(nVol, rhoN, 1, randn));
  if (o.anticorrelated) {
    const e = net[1];
    net[1] = Float64Array.from(e, (v, t) => -0.6 * net[0][t] + 0.8 * v);
  }
  const roiPrivate = ROIS.map(() => ar1Noise(nVol, rhoN, 1, randn));
  const gNeural = ar1Noise(nVol, rhoN, 1, randn);
  const phys = [0, 1, 2].map(() => ar1Noise(nVol, 0.3, 1, randn));
  const physField = phys.map(() => smoothField(rand));
  const linField = params.map(() => smoothField(rand));
  const sqField = params.map(() => smoothField(rand));
  const breathField = smoothField(rand);
  const sq = params.map((p, j) => Float64Array.from(p, (v) => (v * (j < 3 ? 1 : 50)) ** 2));

  const voxel = (x: number, y: number, tissue: 'gm' | 'wm' | 'csf', neural: (t: number) => number) => {
    const e = edgeness(x, y);
    const tw = tissue === 'gm' ? 1 : tissue === 'wm' ? 0.45 : 0.8;
    const dw = tissue === 'gm' ? 1 : tissue === 'wm' ? AMP.dropWm : AMP.dropCsf;
    const lin = linField.map((f) => AMP.lin * art * tw * (0.8 + 0.5 * f(x, y)) * (0.7 + 0.3 * e));
    const qd = sqField.map((f) => AMP.sq * art * tw * (0.5 + 0.6 * f(x, y)) * (0.7 + 0.3 * e));
    const ev = events.map((ev) => AMP.drop * art * dw * ev.kick * (1 + AMP.dropEdge * e) * (0.9 + AMP.dropField * ev.field(x, y)));
    const ph = physField.map((f) => (tissue === 'csf' ? 0.9 * f(x, y) + 0.5 : tissue === 'wm' ? 0.35 * f(x, y) : 0.35 * f(x, y)));
    const br = AMP.breath * art * (tissue === 'gm' ? 2 * (0.8 + 0.25 * breathField(x, y)) : tissue === 'csf' ? 0.6 : 0.3);
    const v = new Float64Array(nVol);
    for (let t = 0; t < nVol; t++) {
      let s = neural(t);
      for (let j = 0; j < 6; j++) s += lin[j] * params[j][t] * (j < 3 ? 1 : 50) + qd[j] * sq[j][t];
      for (let k = 0; k < events.length; k++) {
        const d = t - events[k].t;
        if (d >= 0 && d < decay.length) s -= ev[k] * decay[d];
      }
      for (let j = 0; j < 3; j++) s += ph[j] * phys[j][t];
      s -= br * breath[t];
      s += 1.0 * randn();
      v[t] = s;
    }
    return v;
  };

  const gm: Float64Array[] = [];
  const gmRoi: number[] = [];
  ROIS.forEach((r, ri) => {
    for (let k = 0; k < VOX_PER_ROI; k++) {
      const x = r.x + 8 * (rand() - 0.5);
      const y = r.y + 8 * (rand() - 0.5);
      gm.push(voxel(x, y, 'gm', (t) => 0.6 * net[r.net][t] + 0.6 * roiPrivate[ri][t] + ng * gNeural[t]));
      gmRoi.push(ri);
    }
  });
  const wm = Array.from({ length: N_WM }, () => {
    const th = 2 * Math.PI * rand();
    const rr = 0.2 + 0.35 * Math.sqrt(rand());
    return voxel(70 * rr * Math.cos(th), 88 * rr * Math.sin(th), 'wm', () => 0);
  });
  const csf = Array.from({ length: N_CSF }, () => voxel((rand() < 0.5 ? -1 : 1) * (4 + 8 * rand()), -10 + 35 * rand(), 'csf', () => 0));

  const avg = (arr: Float64Array[]) => {
    const out = new Float64Array(nVol);
    for (const v of arr) for (let t = 0; t < nVol; t++) out[t] += v[t] / arr.length;
    return out;
  };
  const roi = ROIS.map((_, ri) => avg(gm.filter((_, k) => gmRoi[k] === ri)));
  return {
    nVol,
    tr,
    params,
    fd,
    meanFd: mean(fd.slice(1)),
    gm,
    gmRoi,
    wm,
    csf,
    roi,
    global: avg([...gm, ...wm, ...csf]),
    wmMean: avg(wm),
    csfMean: avg(csf),
    bursts,
    breaths,
  };
}

/** Motion scale of participant s of a group (spread so that mean FD ranges from ~0.03 to ~0.55 mm). */
export function groupMotion(s: number, nSub: number): number {
  const u = (s + 0.5) / nSub;
  return 0.01 + 0.17 * u ** 2;
}

export function simulateGroup(nSub: number, opts: Omit<SubjectOptions, 'seed' | 'motion'> = {}): Subject[] {
  return Array.from({ length: nSub }, (_, s) => simulateSubject({ ...opts, seed: s + 1, motion: groupMotion(s, nSub) }));
}

/* ---------- Confound models ---------- */

export type ConfoundModel = 'none' | '6P' | '24P' | '24P+WM/CSF' | 'aCompCor' | '36P' | '24P+WM/CSF+GSR';

export const MODEL_LABELS: Record<ConfoundModel, string> = {
  none: 'None',
  '6P': '6P',
  '24P': '24P',
  '24P+WM/CSF': '24P + WM/CSF',
  aCompCor: '6P + aCompCor',
  '36P': '36P',
  '24P+WM/CSF+GSR': '24P + WM/CSF + GSR',
};

const deriv = (a: ArrayLike<number>) => Float64Array.from(a as ArrayLike<number>, (v, t) => (t ? v - a[t - 1] : 0));
const square = (a: ArrayLike<number>) => Float64Array.from(a as ArrayLike<number>, (v) => v * v);
const centred = (a: ArrayLike<number>) => {
  const m = mean(a);
  return Float64Array.from(a as ArrayLike<number>, (v) => v - m);
};

/** Eigen-decomposition of a small symmetric matrix by cyclic Jacobi rotations; eigenvalues descending. */
export function symmetricEigen(A: number[][]): { values: number[]; vectors: number[][] } {
  const n = A.length;
  const a = A.map((r) => [...r]);
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const order = a.map((r, i) => ({ i, val: r[i] })).sort((x, y) => y.val - x.val);
  return { values: order.map((o) => o.val), vectors: order.map((o) => v.map((row) => row[o.i])) };
}

const compCorCache = new WeakMap<Float64Array[], Map<number, { comps: Column[]; explained: number[] }>>();

/** Temporal principal components of a set of voxel series (anatomical CompCor), cached per voxel set. */
export function compCor(series: Float64Array[], k: number): { comps: Column[]; explained: number[] } {
  let m = compCorCache.get(series);
  if (!m) compCorCache.set(series, (m = new Map()));
  const hit = m.get(k);
  if (hit) return hit;
  const out = compCorUncached(series, k);
  m.set(k, out);
  return out;
}

function compCorUncached(series: Float64Array[], k: number): { comps: Column[]; explained: number[] } {
  const Y = series.map(centred);
  const n = Y.length;
  const C = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let a = 0; a < n; a++)
    for (let b = a; b < n; b++) {
      let s = 0;
      for (let t = 0; t < Y[a].length; t++) s += Y[a][t] * Y[b][t];
      C[a][b] = s;
      C[b][a] = s;
    }
  const { values, vectors } = symmetricEigen(C);
  const total = values.reduce((s, v) => s + Math.max(0, v), 0) || 1;
  const comps = vectors.slice(0, k).map((u) => {
    const c = new Float64Array(Y[0].length);
    u.forEach((w, vi) => {
      for (let t = 0; t < c.length; t++) c[t] += w * Y[vi][t];
    });
    return c;
  });
  return { comps, explained: values.slice(0, k).map((v) => v / total) };
}

/** Nuisance regressors of a confound model (without the constant). */
export function confounds(s: Subject, model: ConfoundModel): Column[] {
  const p6 = s.params.map((p, j) => Float64Array.from(p, (v) => v * (j < 3 ? 1 : 50)));
  const p24 = [...p6, ...p6.map(deriv), ...p6.map(square), ...p6.map((p) => square(deriv(p)))];
  const tissue = [s.wmMean, s.csfMean];
  switch (model) {
    case 'none':
      return [];
    case '6P':
      return p6;
    case '24P':
      return p24;
    case '24P+WM/CSF':
      return [...p24, ...tissue];
    case 'aCompCor':
      return [...p6, ...compCor(s.wm, 5).comps, ...compCor(s.csf, 5).comps];
    case '36P': {
      const t3 = [...tissue, s.global];
      return [...p24, ...t3, ...t3.map(deriv), ...t3.map(square), ...t3.map((x) => square(deriv(x)))];
    }
    case '24P+WM/CSF+GSR':
      return [...p24, ...tissue, s.global];
  }
}

/** Censoring mask (true = keep) from FD and DVARS thresholds, with optional expansion around flagged volumes. */
export function censorMask(fd: number[], dv: number[] | null, opts: { fdThr: number; dvThr?: number | null; before?: number; after?: number; minSegment?: number }): boolean[] {
  const n = fd.length;
  const flag = fd.map((f, t) => f > opts.fdThr || (dv != null && opts.dvThr != null && dv[t] > opts.dvThr));
  const keep = new Array(n).fill(true);
  flag.forEach((f, t) => {
    if (!f) return;
    for (let k = t - (opts.before ?? 0); k <= t + (opts.after ?? 0); k++) if (k >= 0 && k < n) keep[k] = false;
  });
  const minSeg = opts.minSegment ?? 0;
  if (minSeg > 1) {
    let t = 0;
    while (t < n) {
      if (!keep[t]) {
        t++;
        continue;
      }
      let e = t;
      while (e < n && keep[e]) e++;
      if (e - t < minSeg) for (let k = t; k < e; k++) keep[k] = false;
      t = e;
    }
  }
  return keep;
}

/** DVARS of a subject's grey-matter voxels, in units of the median DVARS (≈1 for a quiet volume). */
export function relativeDvars(series: Float64Array[]): number[] {
  const n = series[0].length;
  const out = new Array(n).fill(0);
  for (let t = 1; t < n; t++) {
    let s = 0;
    for (const v of series) s += (v[t] - v[t - 1]) ** 2;
    out[t] = Math.sqrt(s / series.length);
  }
  const med = [...out.slice(1)].sort((a, b) => a - b)[Math.floor((n - 1) / 2)] || 1;
  return out.map((v) => v / med);
}

/** Residualize the region series with the given regressors, fitting only the kept volumes; returns the kept residuals. */
export function cleanRegions(s: Subject, X: Column[], keep?: boolean[]): Float64Array[] {
  const idx = keep ? keep.map((k, t) => (k ? t : -1)).filter((t) => t >= 0) : Array.from({ length: s.nVol }, (_, t) => t);
  const sub = (a: ArrayLike<number>) => Float64Array.from(idx, (t) => a[t]);
  const Xk = [constant(idx.length), ...X.map(sub)];
  const res = makeResidualizer(Xk);
  return s.roi.map((r) => res(sub(r)));
}

/** Correlation matrix (as edge vector in EDGES order) of a set of region series. */
export function edgeCorrelations(series: Float64Array[]): number[] {
  return EDGES.map((e) => corr(series[e.i], series[e.j]));
}

/** Two-sided critical |r| for p < 0.05 with n observations (Cornish–Fisher approximation of the t quantile). */
export function criticalR(n: number): number {
  const df = n - 2;
  const z = 1.959964;
  const t = z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df * df);
  return t / Math.sqrt(df + t * t);
}

export interface Benchmarks {
  /** Group-mean correlation per edge. */
  meanFc: number[];
  /** QC-FC: across-participant correlation of each edge with mean FD. */
  qcfc: number[];
  /** Fraction of edges with significant QC-FC (p < 0.05, uncorrected). */
  pctSig: number;
  medianAbsQcfc: number;
  /** Correlation between QC-FC and edge length. */
  distanceDependence: number;
  /** Mean within-network minus mean between-network correlation. */
  separation: number;
  /** Mean regressors plus censored volumes per participant. */
  dofLost: number;
  /** Participants included (enough data after censoring). */
  nIncluded: number;
  /** Mean correlation over all edges. */
  meanR: number;
  /** Fraction of group-mean edges below zero. */
  pctNegative: number;
}

const atanhR = (r: number) => 0.5 * Math.log((1 + Math.max(-0.999999, Math.min(0.999999, r))) / (1 - Math.max(-0.999999, Math.min(0.999999, r))));

/** Benchmarks of a denoising strategy across a group (Ciric et al., 2017; Parkes et al., 2018). */
export function benchmark(
  group: Subject[],
  model: ConfoundModel,
  censor?: { fdThr: number; dvThr?: number | null; before?: number; after?: number; minSegment?: number; minVolumes?: number },
): Benchmarks {
  const fcs: number[][] = [];
  const fds: number[] = [];
  let dof = 0;
  for (const s of group) {
    const X = confounds(s, model);
    let keep: boolean[] | undefined;
    if (censor) {
      const dv = censor.dvThr != null ? relativeDvars(s.gm) : null;
      keep = censorMask(s.fd, dv, censor);
      const nk = keep.filter(Boolean).length;
      if (nk < (censor.minVolumes ?? 0) || nk < X.length + 20) continue;
      dof += s.nVol - nk;
    }
    dof += X.length;
    fcs.push(edgeCorrelations(cleanRegions(s, X, keep)));
    fds.push(s.meanFd);
  }
  const n = fcs.length;
  const meanFc = EDGES.map((_, e) => Math.tanh(mean(fcs.map((f) => atanhR(f[e])))));
  const qcfc = n > 3 ? EDGES.map((_, e) => corr(fcs.map((f) => atanhR(f[e])), fds)) : EDGES.map(() => 0);
  const rc = criticalR(Math.max(n, 4));
  const abs = qcfc.map(Math.abs).sort((a, b) => a - b);
  const within = meanFc.filter((_, e) => EDGES[e].within);
  const between = meanFc.filter((_, e) => !EDGES[e].within);
  return {
    meanFc,
    qcfc,
    pctSig: qcfc.filter((r) => Math.abs(r) > rc).length / qcfc.length,
    medianAbsQcfc: abs[Math.floor(abs.length / 2)],
    distanceDependence: corr(
      qcfc,
      EDGES.map((e) => e.dist),
    ),
    separation: mean(within) - mean(between),
    dofLost: n ? dof / n : 0,
    nIncluded: n,
    meanR: mean(meanFc),
    pctNegative: meanFc.filter((r) => r < 0).length / meanFc.length,
  };
}

/** A symmetric N_ROI × N_ROI matrix (row-major) from an edge vector, with `diag` on the diagonal. */
export function edgeMatrix(edges: number[], diag = 1): Float64Array {
  const M = new Float64Array(N_ROI * N_ROI);
  for (let i = 0; i < N_ROI; i++) M[i * N_ROI + i] = diag;
  EDGES.forEach((e, k) => {
    M[e.i * N_ROI + e.j] = edges[k];
    M[e.j * N_ROI + e.i] = edges[k];
  });
  return M;
}

/** Carpet rows (z-scored voxel series: grey matter, white matter, CSF) for one participant, optionally cleaned. */
export function subjectCarpet(s: Subject, clean?: (y: Float64Array) => Float64Array) {
  const groups = [
    { label: 'grey matter', vox: s.gm, color: 'var(--accent)' },
    { label: 'white matter', vox: s.wm, color: 'var(--c-decide)' },
    { label: 'CSF', vox: s.csf, color: 'var(--c-math)' },
  ];
  const rows = groups.reduce((a, g) => a + g.vox.length, 0);
  const cols = s.nVol;
  const data = new Float64Array(rows * cols);
  let r = 0;
  for (const g of groups)
    for (const v0 of g.vox) {
      const v = clean ? clean(v0) : v0;
      const m = mean(v);
      let sd = 0;
      for (let t = 0; t < cols; t++) sd += (v[t] - m) ** 2;
      sd = Math.sqrt(sd / (cols - 1)) || 1;
      for (let t = 0; t < cols; t++) data[r * cols + t] = (v[t] - m) / sd;
      r++;
    }
  return { data, rows, cols, groups: groups.map((g) => ({ label: g.label, rows: g.vox.length, color: g.color })) };
}

const groupCache = new Map<string, Subject[]>();

/** A simulated group of 40 participants, cached by its options (simulation takes about a second). */
export function cachedGroup(opts: Omit<SubjectOptions, 'seed' | 'motion'> = {}, nSub = 40): Subject[] {
  const key = JSON.stringify([nSub, opts]);
  let g = groupCache.get(key);
  if (!g) {
    g = simulateGroup(nSub, opts);
    groupCache.set(key, g);
  }
  return g;
}
