/**
 * Hemodynamic response functions as differences of two gamma densities, following
 * nilearn.glm.first_level.hemodynamic_models (spm_hrf, glover_hrf), and convolution
 * of event sequences with an HRF.
 */

export interface HRFParams {
  /** Shape parameter of the peak gamma times its dispersion (nilearn's `delay`), in s. */
  delay: number;
  /** Same for the undershoot gamma (nilearn's `undershoot`), in s. */
  undershoot: number;
  /** Scale of the peak gamma (s). */
  dispersion: number;
  /** Scale of the undershoot gamma (s). */
  uDispersion: number;
  /** Amplitude of the undershoot relative to the peak gamma. */
  ratio: number;
}

/** SPM's canonical HRF (nilearn.glm.first_level.spm_hrf). */
export const SPM_HRF: HRFParams = { delay: 6, undershoot: 16, dispersion: 1, uDispersion: 1, ratio: 0.167 };
/** Glover (1999) HRF (nilearn.glm.first_level.glover_hrf). */
export const GLOVER_HRF: HRFParams = { delay: 6, undershoot: 12, dispersion: 0.9, uDispersion: 0.9, ratio: 0.48 };

/** log Γ(x) for x > 0 (Lanczos approximation, |error| < 1e-13 for the shapes used here). */
export function logGamma(x: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Gamma probability density with shape k and scale θ (scipy.stats.gamma.pdf(x, k, scale=θ)). */
export function gammaPdf(x: number, k: number, theta: number): number {
  if (x <= 0) return 0;
  return Math.exp((k - 1) * Math.log(x) - x / theta - logGamma(k) - k * Math.log(theta));
}

/** Unnormalized HRF value at time t (s) after the event. */
export function hrfValue(t: number, p: HRFParams): number {
  return gammaPdf(t, p.delay / p.dispersion, p.dispersion) - p.ratio * gammaPdf(t, p.undershoot / p.uDispersion, p.uDispersion);
}

/** HRF sampled at times t, scaled so that its peak is 1. */
export function hrfCurve(t: number[], p: HRFParams): number[] {
  const y = t.map((ti) => hrfValue(ti, p));
  const peak = Math.max(...y);
  return y.map((v) => v / peak);
}

/**
 * Exact port of nilearn's _gamma_difference_hrf: the HRF on the oversampled grid of a
 * scan with repetition time `tr`, normalized to unit sum.
 */
export function nilearnHRF(tr: number, p: HRFParams, oversampling = 50, timeLength = 32, onset = 0): number[] {
  const dt = tr / oversampling;
  const n = Math.round(timeLength / dt);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (n === 1 ? 0 : (i * timeLength) / (n - 1)) - onset;
    out.push(
      gammaPdf(t - dt, p.delay / p.dispersion, p.dispersion) -
        p.ratio * gammaPdf(t - dt, p.undershoot / p.uDispersion, p.uDispersion),
    );
  }
  const s = out.reduce((a, b) => a + b, 0);
  return out.map((v) => v / s);
}

export interface HRFSummary {
  /** Time of the peak (s). */
  peakTime: number;
  /** Full width at half maximum of the positive lobe (s). */
  fwhm: number;
  /** Times at which the response rises above and falls below half its peak (s). */
  halfMax: [number, number];
  /** Time of the undershoot minimum (s). */
  undershootTime: number;
  /** Undershoot depth relative to the peak (positive number, e.g. 0.1 = 10 %). */
  undershootDepth: number;
}

/** Peak time, width and undershoot of an HRF, found numerically on a 0.01 s grid. */
export function hrfSummary(p: HRFParams, tMax = 32): HRFSummary {
  const dt = 0.01;
  const n = Math.round(tMax / dt);
  let iPeak = 0;
  let vPeak = -Infinity;
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    y[i] = hrfValue(i * dt, p);
    if (y[i] > vPeak) {
      vPeak = y[i];
      iPeak = i;
    }
  }
  let a = iPeak;
  while (a > 0 && y[a] > vPeak / 2) a--;
  let b = iPeak;
  while (b < n - 1 && y[b] > vPeak / 2) b++;
  let iMin = iPeak;
  for (let i = iPeak; i < n; i++) if (y[i] < y[iMin]) iMin = i;
  return { peakTime: iPeak * dt, fwhm: (b - a) * dt, halfMax: [a * dt, b * dt], undershootTime: iMin * dt, undershootDepth: Math.max(0, -y[iMin] / vPeak) };
}

export interface StimEvent {
  onset: number;
  duration: number;
  amplitude?: number;
}

/** Boxcar of the events on a grid t = 0, dt, 2dt, … (n samples). */
export function eventTrain(events: StimEvent[], dt: number, n: number): Float64Array {
  const u = new Float64Array(n);
  for (const e of events) {
    const i0 = Math.max(0, Math.round(e.onset / dt));
    const i1 = Math.min(n, Math.max(i0 + 1, Math.round((e.onset + e.duration) / dt)));
    for (let i = i0; i < i1; i++) u[i] += e.amplitude ?? 1;
  }
  return u;
}

/** Causal convolution of u with kernel k (same grid), truncated to the length of u. */
export function convolve(u: ArrayLike<number>, k: ArrayLike<number>): Float64Array {
  const n = u.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const ui = u[i];
    if (ui === 0) continue;
    const m = Math.min(k.length, n - i);
    for (let j = 0; j < m; j++) out[i + j] += ui * k[j];
  }
  return out;
}

/**
 * Predicted BOLD response to events: the event train convolved with the peak-normalized HRF
 * on a grid of step dt (s). Units are "HRF peaks per second of stimulation": a brief event of
 * duration d ≪ 5 s peaks at about d, and responses to overlapping events add up.
 */
export function predictedResponse(events: StimEvent[], p: HRFParams, dt: number, n: number): Float64Array {
  const kLen = Math.round(32 / dt);
  const t = Array.from({ length: kLen }, (_, i) => i * dt);
  const k = hrfCurve(t, p).map((v) => v * dt);
  return convolve(eventTrain(events, dt, n), k);
}
