/**
 * Temporal filtering and physiological-noise models for the denoising demos: a discrete cosine
 * transform (the basis behind cosine drift regressors and projection filters), DCT-based band
 * filters and spectra, RETROICOR Fourier regressors, and the respiration and cardiac response
 * functions used to model slow breathing and heart-rate changes.
 */
import type { Column } from './glm';

const tables = new Map<number, Float64Array>();

/** Orthonormal DCT-II table for length n: row k, column t (k = 0 … n−1). */
function dctTable(n: number): Float64Array {
  let tab = tables.get(n);
  if (tab) return tab;
  tab = new Float64Array(n * n);
  for (let k = 0; k < n; k++) {
    const s = k === 0 ? Math.sqrt(1 / n) : Math.sqrt(2 / n);
    for (let t = 0; t < n; t++) tab[k * n + t] = s * Math.cos((Math.PI / n) * (t + 0.5) * k);
  }
  tables.set(n, tab);
  return tab;
}

/** DCT coefficients of y (orthonormal, so the squared coefficients sum to the squared norm of y). */
export function dct(y: ArrayLike<number>): Float64Array {
  const n = y.length;
  const tab = dctTable(n);
  const out = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    let acc = 0;
    for (let t = 0; t < n; t++) acc += tab[k * n + t] * y[t];
    out[k] = acc;
  }
  return out;
}

/** Inverse of `dct`. */
export function idct(c: ArrayLike<number>): Float64Array {
  const n = c.length;
  const tab = dctTable(n);
  const out = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const ck = c[k];
    if (ck === 0) continue;
    for (let t = 0; t < n; t++) out[t] += tab[k * n + t] * ck;
  }
  return out;
}

/** Frequency (Hz) of DCT component k for n samples at repetition time tr. */
export const dctFreq = (k: number, n: number, tr: number) => k / (2 * n * tr);

/** DCT basis vectors (unit norm) for components k = from … to (inclusive). */
export function dctBasis(n: number, from: number, to: number): Column[] {
  const tab = dctTable(n);
  const out: Column[] = [];
  for (let k = from; k <= to; k++) out.push(tab.slice(k * n, (k + 1) * n));
  return out;
}

/**
 * Projection band-pass filter: keep the DCT components with frequencies in [lo, hi] Hz (lo = 0 keeps the
 * mean). An ideal filter in the cosine basis, equivalent to regressing out all other cosines.
 */
export function bandPass(y: ArrayLike<number>, tr: number, lo: number, hi: number): Float64Array {
  const n = y.length;
  const c = dct(y);
  for (let k = 0; k < n; k++) {
    const f = dctFreq(k, n, tr);
    if ((k === 0 && lo > 0) || f < lo || f > hi) c[k] = 0;
  }
  return idct(c);
}

/** Power per frequency from DCT coefficients (constant excluded), with the matching frequencies. */
export function dctSpectrum(y: ArrayLike<number>, tr: number): { f: number[]; p: number[] } {
  const n = y.length;
  const c = dct(y);
  const f: number[] = [];
  const p: number[] = [];
  for (let k = 1; k < n; k++) {
    f.push(dctFreq(k, n, tr));
    p.push(c[k] * c[k]);
  }
  return { f, p };
}

/** Average neighbouring bins (to plot a smoother spectrum). */
export function binSpectrum(s: { f: number[]; p: number[] }, width: number): { f: number[]; p: number[] } {
  const f: number[] = [];
  const p: number[] = [];
  for (let i = 0; i + width <= s.f.length; i += width) {
    let a = 0;
    let b = 0;
    for (let j = 0; j < width; j++) {
      a += s.f[i + j];
      b += s.p[i + j];
    }
    f.push(a / width);
    p.push(b / width);
  }
  return { f, p };
}

/** Fraction of the (mean-removed) power of y at frequencies outside [lo, hi]. */
export function stopBandFraction(y: ArrayLike<number>, tr: number, lo: number, hi: number): number {
  const s = dctSpectrum(y, tr);
  let out = 0;
  let tot = 0;
  s.f.forEach((f, i) => {
    tot += s.p[i];
    if (f < lo || f > hi) out += s.p[i];
  });
  return tot ? out / tot : 0;
}

/**
 * Cardiac or respiratory phase (0 … 2π) at times t, from the times of cycle peaks: the phase rises
 * linearly from one peak to the next (Glover et al., 2000, for cardiac phase; the respiratory phase
 * in RETROICOR is usually derived from the belt amplitude instead).
 */
export function phaseFromPeaks(peaks: number[], t: ArrayLike<number>): Float64Array {
  const out = new Float64Array(t.length);
  let j = 0;
  for (let i = 0; i < t.length; i++) {
    const ti = t[i];
    while (j < peaks.length - 2 && peaks[j + 1] <= ti) j++;
    const a = peaks[j];
    const b = peaks[j + 1];
    out[i] = (2 * Math.PI * (((ti - a) / (b - a)) % 1) + 2 * Math.PI) % (2 * Math.PI);
  }
  return out;
}

/** RETROICOR regressors: cos(mφ) and sin(mφ) for m = 1 … order. */
export function fourierTerms(phase: ArrayLike<number>, order: number): Column[] {
  const out: Column[] = [];
  for (let m = 1; m <= order; m++) {
    out.push(Float64Array.from(phase, (p) => Math.cos(m * p)));
    out.push(Float64Array.from(phase, (p) => Math.sin(m * p)));
  }
  return out;
}

/** Respiration response function (Birn et al., 2008), t in seconds. */
export const rrf = (t: number) => (t < 0 ? 0 : 0.6 * t ** 2.1 * Math.exp(-t / 1.6) - 0.0023 * t ** 3.54 * Math.exp(-t / 4.25));

/** Cardiac response function (Chang et al., 2009), t in seconds. */
export const crf = (t: number) => (t < 0 ? 0 : 0.6 * t ** 2.7 * Math.exp(-t / 1.6) - (16 / Math.sqrt(2 * Math.PI * 9)) * Math.exp(-((t - 12) ** 2) / 18));

/** Convolve a series sampled every dt seconds with a response function (kernel up to tMax seconds). */
export function convolveFn(x: ArrayLike<number>, dt: number, fn: (t: number) => number, tMax = 40): Float64Array {
  const k = Array.from({ length: Math.ceil(tMax / dt) }, (_, i) => fn(i * dt) * dt);
  const out = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) {
    let acc = 0;
    for (let j = 0; j < k.length && j <= i; j++) acc += k[j] * x[i - j];
    out[i] = acc;
  }
  return out;
}
