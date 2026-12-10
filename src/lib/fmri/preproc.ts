/**
 * Helpers for the preprocessing demos: rigid-body resampling and realignment of 2D images,
 * framewise displacement and DVARS, regression of nuisance columns, periodograms, and
 * sub-TR time shifts for slice-timing correction.
 */
import { invert, gram, type Column } from './glm';

/* ---------- Rigid-body motion in 2D ---------- */

export interface Rigid2D {
  /** Translation along x (columns) and y (rows), in pixels. */
  tx: number;
  ty: number;
  /** In-plane rotation about the image centre, in radians. */
  rot: number;
}

export const NO_MOTION: Rigid2D = { tx: 0, ty: 0, rot: 0 };

/** Bilinear sample of an n × n image at (x, y) in pixel coordinates; 0 outside. */
export function sampleBilinear(img: ArrayLike<number>, n: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const ax = x - x0;
  const ay = y - y0;
  const at = (xx: number, yy: number) => (xx >= 0 && xx < n && yy >= 0 && yy < n ? img[yy * n + xx] : 0);
  return (1 - ay) * ((1 - ax) * at(x0, y0) + ax * at(x0 + 1, y0)) + ay * ((1 - ax) * at(x0, y0 + 1) + ax * at(x0 + 1, y0 + 1));
}

/**
 * The image as seen after the head moves by `m`: output(x) = img(R⁻¹(x − c − t) + c), i.e. the
 * object is rotated by `rot` about the centre c and then translated by (tx, ty).
 */
export function moveImage(img: ArrayLike<number>, n: number, m: Rigid2D): Float64Array {
  const out = new Float64Array(n * n);
  const c = (n - 1) / 2;
  const cs = Math.cos(m.rot);
  const sn = Math.sin(m.rot);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x - c - m.tx;
    const dy = y - c - m.ty;
    out[y * n + x] = sampleBilinear(img, n, cs * dx + sn * dy + c, -sn * dx + cs * dy + c);
  }
  return out;
}

/** Inverse of `moveImage`: resamples a moved image back into the reference position. */
export function unmoveImage(img: ArrayLike<number>, n: number, m: Rigid2D): Float64Array {
  const out = new Float64Array(n * n);
  const c = (n - 1) / 2;
  const cs = Math.cos(m.rot);
  const sn = Math.sin(m.rot);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x - c;
    const dy = y - c;
    out[y * n + x] = sampleBilinear(img, n, cs * dx - sn * dy + c + m.tx, sn * dx + cs * dy + c + m.ty);
  }
  return out;
}

/**
 * Rigid-body realignment of `moving` to `ref` by Gauss–Newton minimization of the sum of squared
 * differences (as in SPM and, with other cost functions, FSL's MCFLIRT), with finite-difference
 * derivatives. The volumes should be sampled from a smooth object (see `downsample`): realigning an
 * image that was itself produced by interpolation biases the estimate towards zero. Returns the estimated motion of `moving` relative to `ref`.
 */
export function realign2D(ref: ArrayLike<number>, moving: ArrayLike<number>, n: number, init: Rigid2D = NO_MOTION, iters = 12): Rigid2D {
  let p = [init.tx, init.ty, init.rot];
  // Central differences with steps of about half a pixel: bilinear interpolation makes the cost
  // piecewise smooth between pixel positions, and small steps would see only its local slope.
  const h = [0.5, 0.5, 0.5 / (n / 2)];
  const toM = (q: number[]): Rigid2D => ({ tx: q[0], ty: q[1], rot: q[2] });
  for (let it = 0; it < iters; it++) {
    const base = unmoveImage(moving, n, toM(p));
    const J = h.map((hk, k) => {
      const qa = [...p];
      const qb = [...p];
      qa[k] += hk;
      qb[k] -= hk;
      const wa = unmoveImage(moving, n, toM(qa));
      const wb = unmoveImage(moving, n, toM(qb));
      return wa.map((v, i) => (v - wb[i]) / (2 * hk));
    });
    const r = base.map((v, i) => v - ref[i]);
    const JtJ = J.map((a) => J.map((b) => a.reduce((s, v, i) => s + v * b[i], 0)));
    const Jtr = J.map((a) => a.reduce((s, v, i) => s + v * r[i], 0));
    const inv = invert(JtJ);
    if (!inv) break;
    const step = inv.map((row) => row.reduce((s, v, j) => s + v * Jtr[j], 0));
    p = p.map((v, k) => v - step[k]);
    if (Math.abs(step[0]) + Math.abs(step[1]) < 1e-4 && Math.abs(step[2]) < 1e-6) break;
  }
  return toM(p);
}

/**
 * Framewise displacement (Power et al., 2012): the sum of absolute frame-to-frame changes in the six
 * realignment parameters, with rotations converted to arc length on a sphere of radius 50 mm.
 * Translations in mm, rotations in radians; FD[0] = 0.
 */
export function framewiseDisplacement(trans: number[][], rots: number[][], radius = 50): number[] {
  return trans.map((t, i) => {
    if (i === 0) return 0;
    let s = 0;
    for (let k = 0; k < t.length; k++) s += Math.abs(t[k] - trans[i - 1][k]);
    for (let k = 0; k < rots[i].length; k++) s += radius * Math.abs(rots[i][k] - rots[i - 1][k]);
    return s;
  });
}

/** DVARS: root mean square over voxels of the frame-to-frame signal change; DVARS[0] = 0. */
export function dvars(series: ArrayLike<number>[], nVols: number): number[] {
  const out = new Array(nVols).fill(0);
  for (let t = 1; t < nVols; t++) {
    let s = 0;
    for (const v of series) s += (v[t] - v[t - 1]) ** 2;
    out[t] = Math.sqrt(s / series.length);
  }
  return out;
}

/* ---------- Regression ---------- */

/** Residuals of y after least-squares regression on the columns of X (include a constant if wanted). */
export function residualize(y: ArrayLike<number>, X: Column[]): Float64Array {
  const n = y.length;
  if (X.length === 0) return Float64Array.from(y);
  const inv = invert(gram(X));
  if (!inv) throw new Error('singular nuisance design');
  const Xty = X.map((x) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += x[i] * y[i];
    return s;
  });
  const beta = inv.map((row) => row.reduce((s, v, j) => s + v * Xty[j], 0));
  const out = Float64Array.from(y);
  X.forEach((x, j) => {
    for (let i = 0; i < n; i++) out[i] -= beta[j] * x[i];
  });
  return out;
}

export function mean(a: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s / a.length;
}

export function std(a: ArrayLike<number>): number {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  return Math.sqrt(s / Math.max(1, a.length - 1));
}

/** z-score a series (zero mean, unit standard deviation). */
export function zscore(a: ArrayLike<number>): Float64Array {
  const m = mean(a);
  const s = std(a) || 1;
  return Float64Array.from(a, (v) => (v - m) / s);
}

/* ---------- Spectra and time shifts ---------- */

/** Periodogram at frequencies k/(n·TR), k = 0 … ⌊n/2⌋ (direct DFT; fine for a few hundred samples). */
export function periodogram(y: ArrayLike<number>, tr: number): { f: number[]; p: number[] } {
  const n = y.length;
  const m = mean(y);
  const f: number[] = [];
  const p: number[] = [];
  for (let k = 0; k <= Math.floor(n / 2); k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const a = (-2 * Math.PI * k * i) / n;
      re += (y[i] - m) * Math.cos(a);
      im += (y[i] - m) * Math.sin(a);
    }
    f.push(k / (n * tr));
    p.push((re * re + im * im) / n);
  }
  return { f, p };
}

/**
 * Shift a series later in time by `delta` samples (fractional) with band-limited (Fourier)
 * interpolation, after mirror-padding to reduce wrap-around: out[i] ≈ y(i − delta).
 * This is the interpolation slice-timing correction uses (SPM uses the same idea).
 */
export function fourierShift(y: ArrayLike<number>, delta: number): Float64Array {
  const n = y.length;
  const ext = Array.from({ length: 2 * n }, (_, i) => (i < n ? y[i] : y[2 * n - 1 - i]));
  const N = ext.length;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    for (let i = 0; i < N; i++) {
      const a = (-2 * Math.PI * k * i) / N;
      re[k] += ext[i] * Math.cos(a);
      im[k] += ext[i] * Math.sin(a);
    }
  }
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < N; k++) {
      const kk = k <= N / 2 ? k : k - N; // signed frequency index
      const a = (2 * Math.PI * kk * (i - delta)) / N;
      s += re[k] * Math.cos(a) - im[k] * Math.sin(a); // real part of X_k e^{iθ}
    }
    out[i] = s / N;
  }
  return out;
}

/** Linear-interpolation version of `fourierShift` (what simpler slice-timing implementations do). */
export function linearShift(y: ArrayLike<number>, delta: number): Float64Array {
  const n = y.length;
  return Float64Array.from({ length: n }, (_, i) => {
    const pos = Math.min(n - 1, Math.max(0, i - delta));
    const i0 = Math.floor(pos);
    const a = pos - i0;
    return i0 + 1 < n ? (1 - a) * y[i0] + a * y[i0 + 1] : y[i0];
  });
}

/* ---------- Slice acquisition orders ---------- */

export type SliceOrder = 'ascending' | 'descending' | 'interleaved' | 'multiband';

/** Acquisition time (s, from the start of the volume) of each slice, bottom to top. */
export function sliceTimes(nSlices: number, tr: number, order: SliceOrder, mb = 4): number[] {
  const groups = order === 'multiband' ? Math.ceil(nSlices / mb) : nSlices;
  const dt = tr / groups;
  const t = new Array(nSlices).fill(0);
  if (order === 'ascending') for (let s = 0; s < nSlices; s++) t[s] = s * dt;
  else if (order === 'descending') for (let s = 0; s < nSlices; s++) t[s] = (nSlices - 1 - s) * dt;
  else if (order === 'interleaved') {
    // Siemens-style: odd slices (1, 3, 5, … counting from 1) first, then even.
    const seq = [...Array.from({ length: Math.ceil(nSlices / 2) }, (_, i) => 2 * i), ...Array.from({ length: Math.floor(nSlices / 2) }, (_, i) => 2 * i + 1)];
    seq.forEach((s, k) => (t[s] = k * dt));
  } else {
    // Multiband: slices s, s + G, s + 2G, … are excited together; groups in interleaved order.
    const seq = [...Array.from({ length: Math.ceil(groups / 2) }, (_, i) => 2 * i), ...Array.from({ length: Math.floor(groups / 2) }, (_, i) => 2 * i + 1)];
    seq.forEach((g, k) => {
      for (let s = g; s < nSlices; s += groups) t[s] = k * dt;
    });
  }
  return t;
}

/**
 * A reusable residual-forming function for one nuisance design: computes (XᵀX)⁻¹ once and then
 * removes the fitted nuisance signal from each series passed to it.
 */
export function makeResidualizer(X: Column[]): (y: ArrayLike<number>) => Float64Array {
  if (X.length === 0) return (y) => Float64Array.from(y);
  const inv = invert(gram(X));
  if (!inv) throw new Error('singular nuisance design');
  const p = X.length;
  return (y) => {
    const n = y.length;
    const Xty = new Array(p).fill(0);
    for (let j = 0; j < p; j++) {
      const x = X[j];
      let s = 0;
      for (let i = 0; i < n; i++) s += x[i] * y[i];
      Xty[j] = s;
    }
    const out = Float64Array.from(y);
    for (let j = 0; j < p; j++) {
      let b = 0;
      for (let k = 0; k < p; k++) b += inv[j][k] * Xty[k];
      const x = X[j];
      for (let i = 0; i < n; i++) out[i] -= b * x[i];
    }
    return out;
  };
}

/** Spatial gradient (central differences) of an n × n image, in intensity per pixel. */
export function imageGradient(img: ArrayLike<number>, n: number): { gx: Float64Array; gy: Float64Array } {
  const gx = new Float64Array(n * n);
  const gy = new Float64Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const xa = Math.max(0, x - 1);
    const xb = Math.min(n - 1, x + 1);
    const ya = Math.max(0, y - 1);
    const yb = Math.min(n - 1, y + 1);
    gx[y * n + x] = (img[y * n + xb] - img[y * n + xa]) / (xb - xa);
    gy[y * n + x] = (img[yb * n + x] - img[ya * n + x]) / (yb - ya);
  }
  return { gx, gy };
}

/** Average f × f blocks of an (n·f) × (n·f) image into an n × n image (sampling a finer object into voxels). */
export function downsample(img: ArrayLike<number>, n: number, f: number): Float64Array {
  const out = new Float64Array(n * n);
  const nf = n * f;
  for (let y = 0; y < nf; y++) for (let x = 0; x < nf; x++) out[Math.floor(y / f) * n + Math.floor(x / f)] += img[y * nf + x];
  return out.map((v) => v / (f * f));
}
