/**
 * Simulations for the denoising demos.
 *
 * 1. `icaScene`: a run on the 2D phantom written as a sum of known components (spatial map × time
 *    course) plus noise, with ICA-AROMA-style features computed for each component. The decomposition
 *    is given, not estimated: real ICA recovers it only approximately.
 * 2. `simulateCohort` / `denoiseCohort`: resting-state runs for a cohort of participants with
 *    network-structured neural signal, physiological noise and motion artifacts (linear in the
 *    realignment parameters, a global signal drop after movements, and a spatially smooth artifact
 *    whose pattern changes from movement to movement), and the benchmarks used by Ciric et al. (2017)
 *    and Parkes et al. (2018) computed after each denoising strategy.
 * All amplitudes are illustrative.
 */
import { LABEL, brainPhantom } from './image';
import { ar1Noise, constant, corr, cosineDrift, regressor, rng } from './glm';
import type { Column } from './glm';
import { makeResidualizer, mean, periodogram, std } from './preproc';

/* ---------- Small linear-algebra helpers ---------- */

/** Eigen-decomposition of a symmetric matrix (cyclic Jacobi). Returns eigenvalues (descending) and eigenvectors (columns). */
export function symEig(A: number[][]): { values: number[]; vectors: number[][] } {
  const n = A.length;
  const a = A.map((r) => r.slice());
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-15) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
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
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  return { values: order.map((i) => a[i][i]), vectors: v.map((row) => order.map((i) => row[i])) };
}

/** Principal component time courses of a set of series (each demeaned and, if `scale`, variance-normalized). */
export function pcaTimecourses(series: ArrayLike<number>[], k: number, scale = true): { tcs: Column[]; explained: number[] } {
  const T = series[0].length;
  const Z = series.map((s) => {
    const m = mean(s);
    const sd = scale ? std(s) || 1 : 1;
    return Float64Array.from(s, (v) => (v - m) / sd);
  });
  const n = Z.length;
  const C = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      let s = 0;
      for (let t = 0; t < T; t++) s += Z[i][t] * Z[j][t];
      C[i][j] = C[j][i] = s / (T - 1);
    }
  const { values, vectors } = symEig(C);
  const total = values.reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const tcs: Column[] = [];
  for (let c = 0; c < Math.min(k, n); c++) {
    const tc = new Float64Array(T);
    for (let i = 0; i < n; i++) {
      const w = vectors[i][c];
      for (let t = 0; t < T; t++) tc[t] += w * Z[i][t];
    }
    tcs.push(tc);
  }
  return { tcs, explained: values.slice(0, k).map((v) => Math.max(0, v) / total) };
}

/**
 * High-frequency content as defined for ICA-AROMA: the frequency (between 0.01 Hz and Nyquist) at which
 * the cumulative power spectrum reaches half its total, as a fraction of that range (0 = slow, 1 = fast).
 */
export function highFreqContent(y: ArrayLike<number>, tr: number): number {
  const { f, p } = periodogram(y, tr);
  const nyq = 1 / (2 * tr);
  const keep = f.map((v, i) => [v, p[i]]).filter(([v]) => v >= 0.01);
  const tot = keep.reduce((s, [, q]) => s + q, 0) || 1;
  let acc = 0;
  for (const [v, q] of keep) {
    acc += q;
    if (acc >= tot / 2) return (v - 0.01) / (nyq - 0.01);
  }
  return 1;
}

/** The 24-parameter expansion of realignment parameters: the parameters, their backward differences, and the squares of both. */
export function expand24(params: number[][]): Column[] {
  const out: Column[] = [];
  for (const p of params) {
    const x = Float64Array.from(p);
    const d = Float64Array.from(p, (v, t) => (t ? v - p[t - 1] : 0));
    out.push(x, d, x.map((v) => v * v), d.map((v) => v * v));
  }
  return out;
}

const maxAbsCorr = (y: ArrayLike<number>, X: Column[]) => Math.max(0, ...X.map((x) => (std(x) > 1e-12 ? Math.abs(corr(y, x)) : 0)));

/* ---------- 1. ICA scene ---------- */

export type IcaKind = 'signal' | 'motion' | 'csf' | 'drift' | 'scanner';

export interface IcaComponent {
  name: string;
  kind: IcaKind;
  map: Float64Array;
  tc: Float64Array;
  /** ICA-AROMA features. */
  maxRP: number;
  hfc: number;
  edge: number;
  csf: number;
  /** AROMA decision and the rule that triggered it. */
  aromaNoise: boolean;
  reason: string;
}

export interface IcaScene {
  n: number;
  nVol: number;
  tr: number;
  lab: Uint8Array;
  edgeMask: Uint8Array;
  taskMask: Uint8Array;
  comps: IcaComponent[];
  taskReg: Float64Array;
  /** Mean series of the task region for each component (map average × time course) and the residual noise. */
  roiParts: Float64Array[];
  roiNoise: Float64Array;
  dx: number[];
}

/** AROMA's fixed linear discriminant on (maximum RP correlation, edge fraction), and its thresholds on CSF fraction and HFC. */
export const AROMA = { lda: [-19.9751070082159, 9.95127547670627, 24.8333160239175], csf: 0.1, hfc: 0.35 };

export function aromaDecision(f: { maxRP: number; edge: number; csf: number; hfc: number }): { noise: boolean; reason: string } {
  if (f.csf > AROMA.csf) return { noise: true, reason: 'CSF fraction' };
  if (f.hfc > AROMA.hfc) return { noise: true, reason: 'high-frequency content' };
  const proj = AROMA.lda[0] + AROMA.lda[1] * f.maxRP + AROMA.lda[2] * f.edge;
  if (proj > 0) return { noise: true, reason: 'motion correlation × edge fraction' };
  return { noise: false, reason: '' };
}

export function icaScene(opts: { taskMotion?: number; seed?: number } = {}): IcaScene {
  const n = 40;
  const nVol = 200;
  const tr = 2;
  const taskMotion = opts.taskMotion ?? 0;
  const { rand, randn } = rng(opts.seed ?? 5);
  const lab = brainPhantom(n);
  const inBrain = (i: number) => lab[i] !== LABEL.background;
  // Distance (in pixels) to the outside of the brain, by repeated erosion.
  const depth = new Float64Array(n * n).fill(0);
  let cur = Uint8Array.from(lab, (l) => (l !== LABEL.background ? 1 : 0));
  for (let d = 1; d <= 6; d++) {
    const next = new Uint8Array(n * n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (!cur[i]) continue;
        depth[i] = d;
        const ok = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => {
          const xx = x + dx;
          const yy = y + dy;
          return xx >= 0 && yy >= 0 && xx < n && yy < n && cur[yy * n + xx];
        });
        if (ok) next[i] = 1;
      }
    cur = next;
  }
  const edgeMask = Uint8Array.from(depth, (d) => (d > 0 && d <= 2 ? 1 : 0));
  // AROMA's CSF mask covers the ventricles and deep CSF, not the thin CSF rim at the brain edge.
  const csfMask = Uint8Array.from(lab, (l, i) => (l === LABEL.csf && depth[i] > 2 ? 1 : 0));
  const px = (i: number) => [((i % n) + 0.5) / n * 2 - 1, 1 - (Math.floor(i / n) + 0.5) / n * 2] as const;
  const map = (f: (x: number, y: number, i: number) => number) => Float64Array.from({ length: n * n }, (_, i) => (inBrain(i) ? f(px(i)[0], px(i)[1], i) : 0));
  const blob = (x: number, y: number, cx: number, cy: number, s: number) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s));
  const isGM = (i: number) => lab[i] === LABEL.gm;

  // Task: 20-s blocks.
  const events = Array.from({ length: 10 }, (_, k) => ({ onset: 20 + 40 * k, duration: 20 }));
  const taskReg = regressor(events, tr, nVol);
  const taskZ = (() => {
    const m = mean(taskReg);
    const s = std(taskReg);
    return Float64Array.from(taskReg, (v) => (v - m) / s);
  })();

  // Realignment parameters: x translation (partly task-locked), y translation, a rotation.
  const walk = (s: number) => {
    let a = 0;
    return Array.from({ length: nVol }, () => (a = 0.95 * a + s * randn()));
  };
  const dx0 = walk(0.05);
  const dy = walk(0.04);
  const rot = walk(0.0006);
  const jerks = [37, 81, 126, 164];
  for (const j of jerks) {
    dy[j] += 0.5;
    dy[j + 1] += 0.15;
  }
  const dx = dx0.map((v, t) => v + taskMotion * 0.25 * taskZ[t]);
  const rp = [dx, dy, rot];
  const RP = expand24(rp);

  // Component time courses.
  const slow = (tau: number, s = 1) => ar1Noise(nVol, Math.exp(-tr / tau), s, randn);
  const tcs: Record<string, Float64Array> = {};
  tcs.task = Float64Array.from(taskZ, (v, t) => v + 0.6 * slow(6)[t]);
  tcs.dmn = slow(8);
  tcs.smn = slow(7);
  tcs.motionX = Float64Array.from(dx);
  tcs.jerk = Float64Array.from({ length: nVol }, (_, t) => (t ? Math.abs(dy[t] - dy[t - 1]) + Math.abs(dx[t] - dx[t - 1]) : 0));
  tcs.csf = Float64Array.from({ length: nVol }, (_, t) => Math.sin(2 * Math.PI * 0.21 * t * tr + 0.3 * Math.sin(0.05 * t)) + 0.4 * randn());
  tcs.drift = Float64Array.from({ length: nVol }, (_, t) => t / nVol - 0.5 + 0.8 * ((t / nVol) ** 2 - 1 / 3));
  tcs.stripe = Float64Array.from({ length: nVol }, () => randn());
  for (const k of Object.keys(tcs)) {
    const m = mean(tcs[k]);
    const s = std(tcs[k]) || 1;
    tcs[k] = tcs[k].map((v) => (v - m) / s);
  }

  // Spatial maps (unit-free weights).
  const gradX = map((x, _y, i) => {
    const xl = i % n;
    const l = (xx: number) => (xx >= 0 && xx < n && lab[Math.floor(i / n) * n + xx] !== LABEL.background ? 1 : 0);
    return (l(xl + 1) - l(xl - 1)) * 1.0 + (depth[i] === 1 ? 0.35 * Math.sign(x) : 0);
  });
  const maps: Record<string, Float64Array> = {
    task: map((x, y, i) => (isGM(i) ? blob(x, y, -0.25, -0.7, 0.28) + blob(x, y, 0.25, -0.7, 0.28) : 0)),
    dmn: map((x, y, i) => (isGM(i) || depth[i] > 2 ? 0.9 * blob(x, y, 0, -0.35, 0.22) + 0.8 * blob(x, y, 0, 0.55, 0.2) + (isGM(i) ? 0.5 * blob(x, y, -0.6, -0.3, 0.2) + 0.5 * blob(x, y, 0.6, -0.3, 0.2) : 0) : 0)),
    smn: map((x, y, i) => (isGM(i) ? blob(x, y, -0.62, 0.15, 0.22) + blob(x, y, 0.62, 0.15, 0.22) : 0)),
    motionX: gradX,
    jerk: map((_x, _y, i) => (depth[i] <= 2 ? 1 : 0.15)),
    csf: map((_x, _y, i) => (csfMask[i] ? 1 : lab[i] === LABEL.csf ? 0.3 : 0)),
    drift: map((_x, y) => 0.5 + 0.5 * (y + 1) / 2),
    stripe: map((_x, _y, i) => Math.sin((2 * Math.PI * Math.floor(i / n)) / 4) * 0.6),
  };
  const spec: { key: string; name: string; kind: IcaKind; amp: number }[] = [
    { key: 'task', name: 'Visual (task) network', kind: 'signal', amp: 1.0 },
    { key: 'dmn', name: 'Default-mode-like network', kind: 'signal', amp: 1.0 },
    { key: 'smn', name: 'Sensorimotor network', kind: 'signal', amp: 1.0 },
    { key: 'motionX', name: 'Head motion (translation)', kind: 'motion', amp: 2.0 },
    { key: 'jerk', name: 'Head motion (jerks)', kind: 'motion', amp: 1.6 },
    { key: 'csf', name: 'CSF pulsation', kind: 'csf', amp: 1.2 },
    { key: 'drift', name: 'Scanner drift', kind: 'drift', amp: 1.0 },
    { key: 'stripe', name: 'Slice artifact', kind: 'scanner', amp: 0.6 },
  ];

  const taskMask = Uint8Array.from(maps.task, (v) => (v > 0.35 ? 1 : 0));
  const taskIdx = Array.from(taskMask.keys()).filter((i) => taskMask[i]);
  const brainIdx = Array.from(lab.keys()).filter(inBrain);
  const comps: IcaComponent[] = spec.map((s) => {
    const m = maps[s.key].map((v) => v * s.amp);
    const tc = tcs[s.key];
    const absAll = brainIdx.reduce((a, i) => a + Math.abs(m[i]), 0) || 1;
    const absCsf = brainIdx.reduce((a, i) => a + (csfMask[i] ? Math.abs(m[i]) : 0), 0);
    const absNonCsf = absAll - absCsf || 1;
    const absEdge = brainIdx.reduce((a, i) => a + (edgeMask[i] ? Math.abs(m[i]) : 0), 0);
    const f = { maxRP: maxAbsCorr(tc, RP), hfc: highFreqContent(tc, tr), edge: absEdge / absNonCsf, csf: absCsf / absAll };
    const d = aromaDecision(f);
    return { name: s.name, kind: s.kind, map: m, tc, ...f, aromaNoise: d.noise, reason: d.reason };
  });
  const roiParts = comps.map((c) => {
    const w = taskIdx.reduce((a, i) => a + c.map[i], 0) / taskIdx.length;
    return c.tc.map((v) => w * v);
  });
  // Unstructured noise, averaged over the region (independent across voxels, so it shrinks with region size).
  const sigma = 3.0 / Math.sqrt(taskIdx.length);
  const roiNoise = Float64Array.from({ length: nVol }, () => sigma * randn());
  void rand;
  return { n, nVol, tr, lab, edgeMask, taskMask, comps, taskReg, roiParts, roiNoise, dx };
}

export type Removal = 'none' | 'nonaggressive' | 'aggressive';

/** Clean the task-region series by removing the components flagged as noise. */
export function icaClean(scene: IcaScene, noise: boolean[], removal: Removal): Float64Array {
  const y = scene.roiParts.reduce((acc, p) => acc.map((v, t) => v + p[t]), Float64Array.from(scene.roiNoise));
  if (removal === 'none' || !noise.some(Boolean)) return y;
  const noiseTcs = scene.comps.filter((_, k) => noise[k]).map((c) => c.tc);
  if (removal === 'aggressive') return makeResidualizer([constant(scene.nVol), ...noiseTcs])(y);
  // Non-aggressive: fit all components jointly, then subtract only the noise components' fitted part.
  const all = [constant(scene.nVol), ...scene.comps.map((c) => c.tc)];
  const inv = invertSym(all);
  const Xty = all.map((x) => x.reduce((s, v, t) => s + v * y[t], 0));
  const beta = inv.map((row) => row.reduce((s, v, j) => s + v * Xty[j], 0));
  const out = Float64Array.from(y);
  scene.comps.forEach((c, k) => {
    if (!noise[k]) return;
    for (let t = 0; t < out.length; t++) out[t] -= beta[k + 1] * c.tc[t];
  });
  return out;
}

function invertSym(X: Column[]): number[][] {
  const p = X.length;
  const G = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => X[i].reduce((s, v, t) => s + v * X[j][t], 0)));
  // Gauss–Jordan.
  const A = G.map((r, i) => [...r, ...Array.from({ length: p }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < p; c++) {
    let piv = c;
    for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    const d = A[c][c];
    for (let j = 0; j < 2 * p; j++) A[c][j] /= d;
    for (let r = 0; r < p; r++) {
      if (r === c) continue;
      const f = A[r][c];
      for (let j = 0; j < 2 * p; j++) A[r][j] -= f * A[c][j];
    }
  }
  return A.map((r) => r.slice(p));
}

/** t statistic of the task regressor (with a constant and cosine drift terms) for one series. */
export function taskT(y: ArrayLike<number>, task: Column, tr: number, extraDf = 0): number {
  const n = y.length;
  const nuis = [constant(n), ...cosineDrift(n, tr, 1 / 128)];
  const X = [task, ...nuis];
  const inv = invertSym(X);
  const Xty = X.map((x) => x.reduce((s, v, t) => s + v * y[t], 0));
  const beta = inv.map((row) => row.reduce((s, v, j) => s + v * Xty[j], 0));
  let rss = 0;
  for (let t = 0; t < n; t++) {
    let f = 0;
    X.forEach((x, j) => (f += beta[j] * x[t]));
    rss += (y[t] - f) ** 2;
  }
  const df = n - X.length - extraDf;
  return beta[0] / Math.sqrt((rss / df) * inv[0][0]);
}

/* ---------- 2. Cohort ---------- */

export interface Subject {
  fd: number[];
  meanFD: number;
  rp: number[][];
  nodes: Float64Array[];
  wm: Float64Array[];
  csf: Float64Array[];
  /** Time course of the global post-movement signal drop (used by the idealized ICA strategy). */
  drop: Float64Array;
}

export interface Cohort {
  tr: number;
  nVol: number;
  pos: [number, number][];
  net: number[];
  trueFC: number[][];
  subjects: Subject[];
}

const NETS = 5;
const PER_CLUSTER = 3;

export function simulateCohort(opts: { motion?: 'low' | 'high'; nSub?: number; seed?: number } = {}): Cohort {
  const nSub = opts.nSub ?? 48;
  const nVol = 240;
  const tr = 2;
  const { rand, randn } = rng(opts.seed ?? 21);
  // Node positions (mm): each network has a left and a right cluster of three nodes.
  const pos: [number, number][] = [];
  const net: number[] = [];
  for (let k = 0; k < NETS; k++) {
    const cx = 20 + 35 * rand();
    const cy = -70 + 140 * ((k + 0.2 + 0.6 * rand()) / NETS);
    for (const side of [-1, 1])
      for (let j = 0; j < PER_CLUSTER; j++) {
        pos.push([side * cx + 9 * randn(), cy + 9 * randn()]);
        net.push(k);
      }
  }
  const wmPos: [number, number][] = Array.from({ length: 16 }, () => [30 * (2 * rand() - 1), 50 * (2 * rand() - 1)]);
  const csfPos: [number, number][] = Array.from({ length: 8 }, (_, j) => (j < 4 ? [(j % 2 ? 1 : -1) * 8, 10 + 10 * (j >> 1)] : [(j % 2 ? 1 : -1) * 62, 30 * ((j >> 1) - 2.5)]));
  const nNodes = pos.length;
  const lambda = 0.6;
  const gamma = 0.3;
  const sNode = 0.75;
  const V = lambda ** 2 + gamma ** 2 + sNode ** 2;
  const trueFC = pos.map((_, i) => pos.map((__, j) => (i === j ? 1 : ((net[i] === net[j] ? lambda ** 2 : 0) + gamma ** 2) / V)));
  const scale = opts.motion === 'high' ? 1.7 : 1;

  const subjects: Subject[] = [];
  for (let s = 0; s < nSub; s++) {
    // Motion propensity: log-normal across participants.
    const prop = Math.exp(0.6 * randn()) * scale;
    const jit = 0.025 * Math.sqrt(prop);
    const rp: number[][] = Array.from({ length: 6 }, () => new Array(nVol).fill(0));
    for (let k = 0; k < 6; k++) {
      let a = 0;
      for (let t = 0; t < nVol; t++) {
        a = 0.96 * a + (k < 3 ? jit : jit / 50) * randn();
        rp[k][t] = a;
      }
    }
    const nBursts = Math.round(prop * 3 * (0.5 + rand()));
    for (let b = 0; b < nBursts; b++) {
      const t0 = Math.floor(rand() * (nVol - 3));
      const mm = 0.2 + 0.7 * prop * -Math.log(1 - rand() * 0.95);
      const k = Math.floor(rand() * 6);
      const amp = k < 3 ? mm : mm / 50;
      for (let t = t0; t < nVol; t++) {
        const d = t - t0;
        rp[k][t] += amp * (d === 0 ? 1 : d === 1 ? -0.5 : 0.35);
      }
    }
    const fd = Array.from({ length: nVol }, (_, t) => (t ? rp.reduce((a, p, k) => a + (k < 3 ? 1 : 50) * Math.abs(p[t] - p[t - 1]), 0) : 0));
    const meanFD = mean(fd.slice(1));
    // Motion artifacts: a decaying drop after each frame-to-frame movement, global and spatially patterned.
    const kicks = fd.map((f) => Math.max(0, f - 0.1));
    const drop = new Float64Array(nVol);
    const fields: { t: number; k: number; ux: number; uy: number; ph: number }[] = [];
    kicks.forEach((k, t) => {
      if (k <= 0) return;
      for (let d = 0; t + d < nVol; d++) drop[t + d] += k * Math.exp(-(d * tr) / 4);
      const th = 2 * Math.PI * rand();
      fields.push({ t, k, ux: Math.cos(th), uy: Math.sin(th), ph: 2 * Math.PI * rand() });
    });
    const local = (p: [number, number]) => {
      const out = new Float64Array(nVol);
      for (const f of fields) {
        const w = Math.cos((2 * Math.PI * (f.ux * p[0] + f.uy * p[1])) / 140 + f.ph);
        for (let d = 0; f.t + d < nVol; d++) out[f.t + d] += f.k * w * Math.exp(-(d * tr) / 4);
      }
      return out;
    };
    const pv = () => Array.from({ length: 6 }, (_, k) => (k < 3 ? 1 : 50) * 0.5 * randn());
    const linearPV = (w: number[]) => Float64Array.from({ length: nVol }, (_, t) => w.reduce((a, wk, k) => a + wk * rp[k][t], 0));
    // Physiological noise: a shared slow fluctuation whose amplitude is mildly related to motion.
    const physAmp = 0.4 * Math.exp(0.1 * (Math.log(prop / scale) / 0.6) + 0.3 * randn());
    const phys = ar1Noise(nVol, Math.exp(-tr / 5), physAmp, randn);
    const cardiac = Float64Array.from({ length: nVol }, (_, t) => Math.sin(2 * Math.PI * 0.19 * t * tr + rand()));
    // Neural signal.
    const fac = Array.from({ length: NETS }, () => ar1Noise(nVol, Math.exp(-tr / 4), 1, randn));
    const glob = ar1Noise(nVol, Math.exp(-tr / 4), 1, randn);
    const G = 0.7;
    const L = 0.3;
    const nodes = pos.map((p, i) => {
      const loc = local(p);
      const lin = linearPV(pv());
      const own = ar1Noise(nVol, 0.3, sNode, randn);
      const gain = 1 + 0.2 * randn();
      return Float64Array.from({ length: nVol }, (_, t) => lambda * fac[net[i]][t] + gamma * glob[t] + own[t] + gain * phys[t] - G * drop[t] * (0.8 + 0.4 * rand()) + L * loc[t] + lin[t]);
    });
    const noiseVox = (p: [number, number], physG: number, cardG: number, linG: number, dropG: number) => {
      const loc = local(p);
      const lin = linearPV(pv().map((v) => v * linG));
      return Float64Array.from({ length: nVol }, (_, t) => physG * phys[t] + cardG * cardiac[t] - G * dropG * drop[t] + L * loc[t] + lin[t] + 0.6 * randn());
    };
    const wm = wmPos.map((p) => noiseVox(p, 0.3, 0, 0.6, 0.3));
    const csf = csfPos.map((p) => noiseVox(p, 0.8, 0.8, 1.5, 0.5));
    subjects.push({ fd, meanFD, rp, nodes, wm, csf, drop });
  }
  void nNodes;
  return { tr, nVol, pos, net, trueFC, subjects };
}

export type Strategy = 'p24' | 'p24wc' | 'acompcor' | 'aroma' | 'gsr' | 'scrub';

export const STRATEGIES: { id: Strategy; label: string; detail: string }[] = [
  { id: 'p24', label: '24P', detail: 'Motion parameters, derivatives and squares.' },
  { id: 'p24wc', label: '24P + WM/CSF', detail: 'Adds the mean white-matter and CSF signals (2P).' },
  { id: 'acompcor', label: '24P + aCompCor', detail: 'Adds 5 principal components of white matter and CSF.' },
  { id: 'aroma', label: 'ICA-based + WM/CSF', detail: 'Removes motion components (idealized classification), then WM and CSF means.' },
  { id: 'gsr', label: '24P + WM/CSF + GSR', detail: 'Adds the global signal.' },
  { id: 'scrub', label: '24P + WM/CSF + GSR + scrubbing', detail: 'Also censors high-motion volumes.' },
];

export interface Benchmarks {
  /** Fraction of edges whose connectivity correlates with mean FD across participants (p < 0.05). */
  qcfcSig: number;
  qcfcMedian: number;
  /** Correlation between QC-FC and inter-node distance (negative: motion inflates short-range connectivity more). */
  distDep: number;
  /** Mean regressors + censored volumes per participant. */
  dfLost: number;
  /** Mean over participants of the correlation between their connectivity pattern and the true neural pattern. */
  identify: number;
  meanFC: number;
  nIncluded: number;
  nExcludedByCensoring: number;
}

function censorMask(fd: number[], thr: number, minSeg = 5): boolean[] {
  const T = fd.length;
  const bad = new Array(T).fill(false);
  fd.forEach((f, t) => {
    if (f > thr) for (const d of [-1, 0, 1, 2]) if (t + d >= 0 && t + d < T) bad[t + d] = true;
  });
  // Remove retained segments shorter than minSeg volumes.
  let t = 0;
  while (t < T) {
    if (bad[t]) {
      t++;
      continue;
    }
    let e = t;
    while (e < T && !bad[e]) e++;
    if (e - t < minSeg) for (let k = t; k < e; k++) bad[k] = true;
    t = e;
  }
  return bad.map((b) => !b);
}

const fisher = (r: number) => 0.5 * Math.log((1 + Math.min(0.999999, r)) / (1 - Math.min(0.999999, r)));

function tcrit(df: number) {
  const z = 1.959964;
  return z + (z ** 3 + z) / (4 * df);
}

export function denoiseCohort(c: Cohort, strategy: Strategy, opts: { fdThr?: number; excludeMeanFD?: number | null } = {}): Benchmarks {
  const fdThr = opts.fdThr ?? 0.5;
  const T = c.nVol;
  const nN = c.pos.length;
  const fcs: number[][] = [];
  const mfd: number[] = [];
  let dfSum = 0;
  let excludedCensor = 0;
  let idSum = 0;
  const truthVec: number[] = [];
  for (let i = 0; i < nN; i++) for (let j = i + 1; j < nN; j++) truthVec.push(c.trueFC[i][j]);
  for (const s of c.subjects) {
    if (opts.excludeMeanFD != null && s.meanFD > opts.excludeMeanFD) continue;
    const keep = strategy === 'scrub' ? censorMask(s.fd, fdThr) : new Array(T).fill(true);
    const nKeep = keep.filter(Boolean).length;
    if (nKeep < T / 2) {
      excludedCensor++;
      continue;
    }
    const sel = (y: ArrayLike<number>) => Float64Array.from(Array.from(keep.keys()).filter((t) => keep[t]), (t) => y[t]);
    const wmMean = Float64Array.from({ length: T }, (_, t) => mean(s.wm.map((v) => v[t])));
    const csfMean = Float64Array.from({ length: T }, (_, t) => mean(s.csf.map((v) => v[t])));
    const all = [...s.nodes, ...s.wm, ...s.csf];
    const gs = Float64Array.from({ length: T }, (_, t) => mean(all.map((v) => v[t])));
    let X: Column[] = [];
    const data = s.nodes as ArrayLike<number>[];
    let nReg = 0;
    const P24 = expand24(s.rp);
    if (strategy === 'aroma') {
      // Idealized ICA-based removal: the components that a perfect ICA classification would flag as motion,
      // i.e. the global post-movement signal drop and the motion-locked (partial-volume) signals. The
      // spatially patterned artifact, whose pattern changes with every movement, does not form a few
      // stable components, so it is not removed.
      X = [s.drop, ...s.rp.map((p) => Float64Array.from(p))];
      X.push(wmMean, csfMean);
    } else {
      X = [...P24];
      if (strategy !== 'p24') X.push(...(strategy === 'acompcor' ? pcaTimecourses([...s.wm, ...s.csf], 5).tcs : [wmMean, csfMean]));
      if (strategy === 'gsr' || strategy === 'scrub') X.push(gs);
    }
    nReg += X.length;
    const Xs = [constant(nKeep), ...X.map(sel).filter((x) => std(x) > 1e-12).map((x) => {
      const m = mean(x);
      const sd = std(x);
      return x.map((v) => (v - m) / sd);
    })];
    const res = makeResidualizer(Xs);
    const clean = data.map((y) => res(sel(y)));
    const fc: number[] = [];
    for (let i = 0; i < nN; i++) for (let j = i + 1; j < nN; j++) fc.push(fisher(corr(clean[i], clean[j])));
    fcs.push(fc);
    mfd.push(s.meanFD);
    idSum += corr(fc, truthVec);
    dfSum += nReg + (T - nKeep);
  }
  const N = fcs.length;
  const nE = fcs[0]?.length ?? 0;
  const qcfc: number[] = [];
  const groupFC: number[] = [];
  for (let e = 0; e < nE; e++) {
    const col = fcs.map((f) => f[e]);
    qcfc.push(corr(col, mfd));
    groupFC.push(Math.tanh(mean(col)));
  }
  const rc = tcrit(N - 2);
  const rcrit = rc / Math.sqrt(N - 2 + rc * rc);
  const dist: number[] = [];
  const truth: number[] = [];
  for (let i = 0; i < nN; i++)
    for (let j = i + 1; j < nN; j++) {
      dist.push(Math.hypot(c.pos[i][0] - c.pos[j][0], c.pos[i][1] - c.pos[j][1]));
      truth.push(c.trueFC[i][j]);
    }
  const absQ = qcfc.map(Math.abs).sort((a, b) => a - b);
  return {
    qcfcSig: qcfc.filter((r) => Math.abs(r) > rcrit).length / nE,
    qcfcMedian: absQ[Math.floor(absQ.length / 2)],
    distDep: corr(qcfc, dist),
    dfLost: dfSum / Math.max(1, N),
    identify: idSum / Math.max(1, N),
    meanFC: mean(groupFC),
    nIncluded: N,
    nExcludedByCensoring: excludedCensor,
  };
}
