/**
 * A simulated resting-state or task run on the 2D brain phantom, for the quality-control and
 * denoising demos. Each brain pixel's series is the sum of: thermal noise, physiological noise
 * (proportional to signal, partly shared across grey matter), scanner drift (stronger where the image
 * has steep intensity gradients), residual head-motion artifacts (signal drops that persist for ~10 s
 * after a movement, plus partial-volume changes at edges), deep-breath signal dips in grey matter, an
 * optional RF spike, and an optional task response in one grey-matter region. The amplitudes are
 * illustrative, chosen so that the artifacts look the way they do in published carpet plots.
 */
import { LABEL, brainPhantom, gaussianBlur, renderPhantom } from './image';
import { ar1Noise, regressor, rng } from './glm';
import { imageGradient } from './preproc';
import type { StimEvent } from './hrf';

export interface RunOptions {
  n?: number;
  nVol?: number;
  tr?: number;
  seed?: number;
  /** Head movements: volume index and peak displacement (mm). */
  bursts?: { vol: number; mm: number }[];
  /** Background frame-to-frame jitter (mm, standard deviation of each translation step). */
  jitter?: number;
  /** Volumes at which the participant takes a deep breath. */
  breaths?: number[];
  /** Volume with an RF spike. */
  spike?: number | null;
  /** Drift over the run, as a fraction of the signal at a typical edge. */
  drift?: number;
  /** Task events; the response appears in a posterior grey-matter region. */
  task?: StimEvent[];
  taskAmp?: number;
}

export interface Run {
  n: number;
  nVol: number;
  tr: number;
  pixelMm: number;
  lab: Uint8Array;
  s0: Float64Array;
  /** Indices of brain pixels, and the series of each (same order). */
  idx: number[];
  series: Float64Array[];
  tissue: ('gm' | 'wm' | 'csf')[];
  /** True if the pixel is in the task region. */
  taskMask: boolean[];
  /** Translations (mm) as a realignment would report them. */
  dx: number[];
  dy: number[];
  fd: number[];
  /** The task regressor (unit amplitude) if a task was given. */
  taskReg?: Float64Array;
}

/** Gamma-shaped impulse response (peak near `peak` seconds), normalized to a peak of 1. */
function slowResponse(tr: number, nVol: number, peak: number): Float64Array {
  const k = 4;
  const theta = peak / (k - 1);
  const out = new Float64Array(nVol);
  let mx = 0;
  for (let i = 0; i < nVol; i++) {
    const t = i * tr;
    out[i] = t ** (k - 1) * Math.exp(-t / theta);
    mx = Math.max(mx, out[i]);
  }
  return out.map((v) => v / mx);
}

export function simulateRun(o: RunOptions = {}): Run {
  const n = o.n ?? 40;
  const nVol = o.nVol ?? 200;
  const tr = o.tr ?? 2;
  const pixelMm = 170 / n;
  const { rand, randn } = rng(o.seed ?? 7);
  const lab = brainPhantom(n);
  const s0 = gaussianBlur(renderPhantom(lab, { csf: 1, gm: 0.78, wm: 0.62 }), n, n, 0.6);
  const { gx, gy } = imageGradient(s0, n);

  // Motion: background jitter plus bursts (a quick displacement that partly returns).
  const jitter = o.jitter ?? 0.04;
  const dx = new Array(nVol).fill(0);
  const dy = new Array(nVol).fill(0);
  let ax = 0;
  let ay = 0;
  for (let t = 0; t < nVol; t++) {
    ax = 0.97 * ax + jitter * randn();
    ay = 0.97 * ay + jitter * randn();
    dx[t] = ax;
    dy[t] = ay;
  }
  const bursts = o.bursts ?? [];
  for (const b of bursts) {
    const dirx = 0.5 + 0.5 * rand();
    for (let t = b.vol; t < nVol; t++) {
      const k = t - b.vol;
      // Up and partly back: a jerk with a lasting 30 % offset.
      const prof = k === 0 ? 1 : k === 1 ? -0.6 : k === 2 ? 0.8 : 0.3;
      dx[t] += b.mm * dirx * prof;
      dy[t] += b.mm * (1 - dirx) * prof * (k % 2 ? -1 : 1);
    }
  }
  const fd = dx.map((v, t) => (t ? Math.abs(v - dx[t - 1]) + Math.abs(dy[t] - dy[t - 1]) : 0));

  // Residual motion artifact: a widespread signal drop after each large frame-to-frame movement.
  const motionDrop = new Float64Array(nVol);
  for (let t = 0; t < nVol; t++) {
    const kick = Math.max(0, fd[t] - 0.15);
    if (kick > 0) for (let k = 0; t + k < nVol; k++) motionDrop[t + k] += kick * Math.exp(-(k * tr) / 8) * (k === 0 ? 1.5 : 1);
  }
  // Deep breaths: grey-matter signal dips peaking ~10 s later.
  const hBreath = slowResponse(tr, nVol, 10);
  const breath = new Float64Array(nVol);
  for (const b of o.breaths ?? []) for (let t = b; t < nVol; t++) breath[t] += hBreath[t - b];
  // Shared physiological fluctuation in grey matter (slow) and drift shape.
  const globalPhys = ar1Noise(nVol, Math.exp(-tr / 6), 1, randn);
  const drift = Float64Array.from({ length: nVol }, (_, t) => t / (nVol - 1) - 0.5 + 0.6 * ((t / (nVol - 1)) ** 2 - 1 / 3));
  const taskReg = o.task ? regressor(o.task, tr, nVol) : undefined;

  const idx: number[] = [];
  const series: Float64Array[] = [];
  const tissue: ('gm' | 'wm' | 'csf')[] = [];
  const taskMask: boolean[] = [];
  const rho = Math.exp(-tr / 2);
  for (let i = 0; i < n * n; i++) {
    const l = lab[i];
    if (l === LABEL.background) continue;
    const x = i % n;
    const y = Math.floor(i / n);
    const t0 = l === LABEL.gm ? 'gm' : l === LABEL.wm ? 'wm' : 'csf';
    const S = s0[i];
    const grad = Math.hypot(gx[i], gy[i]);
    const edge = Math.min(1, grad / 0.25);
    const phys = ar1Noise(nVol, rho, S * (t0 === 'gm' ? 0.008 : t0 === 'csf' ? 0.011 : 0.0045), randn);
    const inTask = !!taskReg && t0 === 'gm' && x < n * 0.45 && y > n * 0.62;
    const v = new Float64Array(nVol);
    for (let t = 0; t < nVol; t++) {
      let s = S;
      s += 0.006 * randn(); // thermal
      s += phys[t];
      if (t0 === 'gm') s += 0.0035 * S * globalPhys[t];
      s += (o.drift ?? 0.02) * drift[t] * (0.3 * S + 2 * grad);
      // Motion: partial-volume change at edges (first order in displacement) and a global drop.
      s -= (gx[i] * dx[t] + gy[i] * dy[t]) / pixelMm * 0.35;
      s -= motionDrop[t] * S * (0.012 + 0.02 * edge);
      s -= breath[t] * S * (t0 === 'gm' ? 0.02 : t0 === 'csf' ? 0.012 : 0.006);
      if (o.spike === t) s += 0.06 * Math.sin((2 * Math.PI * y) / 5 + x / 3);
      if (inTask && taskReg) s += (o.taskAmp ?? 0.01) * S * taskReg[t];
      v[t] = s;
    }
    idx.push(i);
    series.push(v);
    tissue.push(t0);
    taskMask.push(inTask);
  }
  return { n, nVol, tr, pixelMm, lab, s0, idx, series, tissue, taskMask, dx, dy, fd, taskReg };
}

/** Rows for a carpet plot: z-scored series ordered grey matter, white matter, CSF. */
export function carpetRows(run: Run, series: Float64Array[] = run.series, maxRows = 180) {
  const order: number[] = [];
  const groups: { label: string; rows: number; color: string }[] = [];
  const spec = [
    { key: 'gm', label: 'grey matter', color: 'var(--accent)' },
    { key: 'wm', label: 'white matter', color: 'var(--c-decide)' },
    { key: 'csf', label: 'CSF', color: 'var(--c-math)' },
  ] as const;
  const total = run.tissue.length;
  for (const s of spec) {
    const members = run.tissue.map((t, k) => (t === s.key ? k : -1)).filter((k) => k >= 0);
    const take = Math.max(4, Math.round((members.length / total) * maxRows));
    const picked = Array.from({ length: Math.min(take, members.length) }, (_, j) => members[Math.floor((j * members.length) / Math.min(take, members.length))]);
    order.push(...picked);
    groups.push({ label: s.label, rows: picked.length, color: s.color });
  }
  const cols = run.nVol;
  const data = new Float64Array(order.length * cols);
  order.forEach((k, r) => {
    const v = series[k];
    let m = 0;
    for (let t = 0; t < cols; t++) m += v[t];
    m /= cols;
    let sd = 0;
    for (let t = 0; t < cols; t++) sd += (v[t] - m) ** 2;
    sd = Math.sqrt(sd / (cols - 1)) || 1;
    for (let t = 0; t < cols; t++) data[r * cols + t] = (v[t] - m) / sd;
  });
  return { data, rows: order.length, cols, groups };
}
