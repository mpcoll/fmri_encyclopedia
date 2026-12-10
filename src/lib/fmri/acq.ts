/**
 * A deliberately simple model of 2D gradient-echo EPI protocols, for teaching trade-offs:
 * timing (echo spacing, readout, minimum TE and TR), image SNR, temporal SNR with
 * physiological noise, BOLD sensitivity per unit time, multi-echo combination, signal
 * dropout and geometric distortion. Numbers are illustrative, chosen to land near typical
 * values; real scanners, coils and heads differ.
 *
 * Main ingredients:
 *  - Thermal (image) SNR ∝ field factor · voxel volume · √(readout time) / g-factor
 *    · steady-state signal (Ernst angle) · e^{−TE/T2*}.
 *  - Physiological noise proportional to the signal (Krüger & Glover, 2001):
 *    tSNR = SNR₀ / √(1 + λ² SNR₀²), so tSNR saturates near 1/λ.
 *  - Field factors from the physiological-to-thermal noise ratios of Triantafyllou et al. (2005)
 *    at 3 mm resolution (0.61, 0.89 and 2.23 at 1.5, 3 and 7 T).
 */

export type Field = 1.5 | 3 | 7;

/** Approximate grey-matter T1 (ms) and T2* (ms) by field strength. */
export const GM_T1: Record<Field, number> = { 1.5: 1100, 3: 1400, 7: 1900 };
export const GM_T2STAR: Record<Field, number> = { 1.5: 70, 3: 50, 7: 28 };
/** Image SNR relative to 3 T at the same TE/T2* ratio. */
export const FIELD_SNR: Record<Field, number> = { 1.5: 0.61 / 0.89, 3: 1, 7: 2.23 / 0.89 };
/** Activation-induced ΔR2* (1/s), roughly proportional to field strength. */
export const DELTA_R2S: Record<Field, number> = { 1.5: 0.18, 3: 0.36, 7: 0.84 };
/** Typical off-resonance (Hz) above the frontal sinuses, scaling with field. */
export const OFC_OFFSET: Record<Field, number> = { 1.5: 50, 3: 100, 7: 233 };

/** Physiological noise constant: σ_phys = λ · S. Gives a physiological/thermal ratio of 0.89 at 3 T, 3 mm. */
export const LAMBDA = 0.89 / 140;
/** Correlation time (s) of physiological fluctuations, for the effective number of independent samples. */
export const PHYS_TAU = 2;

export interface Protocol {
  field: Field;
  /** Isotropic voxel size (mm). */
  voxel: number;
  /** Echo time of the first echo (ms). Clamped to the minimum possible. */
  te: number;
  /** Repetition time (s); 0 = use the minimum possible. */
  tr?: number;
  /** In-plane (parallel imaging) acceleration. */
  R?: number;
  /** Multiband (simultaneous multi-slice) factor. */
  mb?: number;
  /** Partial Fourier fraction along phase encoding (1, 7/8 or 6/8). */
  pf?: number;
  /** Number of echoes (1 = single echo). */
  echoes?: number;
  /** Coverage in the slice direction (mm); default 120 (whole cerebrum). */
  coverage?: number;
  /** In-plane field of view (mm). */
  fov?: number;
  /** Use `tr` as given even if it is shorter than the minimum (to isolate other effects). */
  freeTR?: boolean;
}

export interface Timing {
  matrix: number;
  nSlices: number;
  /** Echo spacing (ms) and effective echo spacing after in-plane acceleration (ms). */
  esp: number;
  espEff: number;
  /** Duration of one EPI readout (ms). */
  readout: number;
  teMin: number;
  /** Echo times actually used (ms). */
  tes: number[];
  /** Time to acquire one slice (or one multiband group) (ms). */
  sliceTime: number;
  trMin: number;
  tr: number;
  /** Bandwidth per voxel along phase encoding (Hz). */
  bwPE: number;
}

/** Echo spacing (ms) grows with matrix size: faster gradients cannot keep up with finer sampling. */
export function echoSpacing(matrix: number): number {
  return 0.25 + 0.0042 * matrix;
}

export function timing(p: Protocol): Timing {
  const R = p.R ?? 1;
  const mb = p.mb ?? 1;
  const pf = p.pf ?? 1;
  const echoes = p.echoes ?? 1;
  const fov = p.fov ?? 216;
  const coverage = p.coverage ?? 120;
  const matrix = Math.round(fov / p.voxel / 2) * 2;
  let nSlices = Math.ceil(coverage / p.voxel);
  nSlices = Math.ceil(nSlices / mb) * mb;
  const esp = echoSpacing(matrix);
  const espEff = esp / R;
  const lines = (matrix * pf) / R;
  const readout = lines * esp;
  // Time from excitation to the centre of k-space: excitation/setup (3 ms) plus the lines before the centre.
  const teMin = 3 + (pf - 0.5) * (matrix / R) * esp;
  const te1 = Math.max(p.te, teMin);
  const tes = Array.from({ length: echoes }, (_, n) => te1 + n * (readout + 1));
  const afterCentre = 0.5 * (matrix / R) * esp;
  const sliceTime = tes[tes.length - 1] + afterCentre + 6; // + fat saturation and spoiling
  const trMin = ((nSlices / mb) * sliceTime) / 1000;
  const tr = p.freeTR && p.tr ? p.tr : Math.max(p.tr ?? 0, trMin);
  const bwPE = 1 / ((matrix * espEff) / 1000);
  return { matrix, nSlices, esp, espEff, readout, teMin, tes, sliceTime, trMin, tr, bwPE };
}

/** g-factor (noise amplification) of parallel imaging; illustrative values for a 32-channel head coil. */
export function gFactor(R: number, mb: number): number {
  const gR = [1, 1, 1.1, 1.3, 1.7, 2.3][Math.min(5, Math.max(1, Math.round(R)))];
  const gMB = 1 + 0.0015 * Math.max(0, mb - 1) ** 2.5; // with blipped-CAIPI slice shifts
  return gR * gMB;
}

/** Steady-state spoiled-GRE signal at the Ernst angle, √((1−E1)/(1+E1)). */
export function ernstSignal(trS: number, t1Ms: number): number {
  const E1 = Math.exp((-trS * 1000) / t1Ms);
  return Math.sqrt((1 - E1) / (1 + E1));
}

const REF: Protocol = { field: 3, voxel: 3, te: 30, tr: 2 };
let refRaw = 0;

function rawSNR(p: Protocol, t: Timing, te: number): number {
  const vol = p.voxel ** 3;
  const g = gFactor(p.R ?? 1, p.mb ?? 1);
  return (FIELD_SNR[p.field] * vol * Math.sqrt(t.readout) * ernstSignal(t.tr, GM_T1[p.field]) * Math.exp(-te / GM_T2STAR[p.field])) / g;
}

/** Image (thermal) SNR of grey matter, scaled so that 3 T, 3 mm, TE 30 ms, TR 2 s gives 140. */
export function imageSNR(p: Protocol, te?: number, t2s?: number): number {
  if (!refRaw) refRaw = rawSNR(REF, timing(REF), 30);
  const t = timing(p);
  const e = te ?? t.tes[0];
  let s = (140 * rawSNR(p, t, e)) / refRaw;
  if (t2s !== undefined) s *= Math.exp(-e / t2s) / Math.exp(-e / GM_T2STAR[p.field]);
  return s;
}

/** Temporal SNR with physiological noise proportional to the signal. */
export function tSNR(snr0: number, lambda = LAMBDA): number {
  return snr0 / Math.sqrt(1 + lambda * lambda * snr0 * snr0);
}

export interface Sensitivity {
  timing: Timing;
  snr0: number;
  tsnr: number;
  /** Physiological-to-thermal noise ratio. */
  physRatio: number;
  /** Fractional BOLD change in the (combined) signal. */
  bold: number;
  /** BOLD contrast-to-noise ratio of one volume. */
  cnr: number;
  /** BOLD z-score per minute of scanning, accounting for correlated physiological noise. */
  perMinute: number;
  /** Signal remaining after through-slice dephasing in a region with strong field gradients. */
  dropout: number;
  /** Displacement (mm) of a region at the typical frontal-sinus field offset. */
  distortion: number;
}

/**
 * BOLD sensitivity of a protocol in grey matter with a given T2* (ms; default: typical cortex)
 * and through-slice field gradient (Hz/mm; default 0). With several echoes, the echoes are
 * combined with the weights that maximize CNR, given thermal noise independent across echoes
 * and physiological noise shared between them.
 */
export function sensitivity(p: Protocol, opts: { t2s?: number; gradHzPerMm?: number; offsetHz?: number } = {}): Sensitivity {
  const t = timing(p);
  const t2s = opts.t2s ?? GM_T2STAR[p.field];
  const dR2 = DELTA_R2S[p.field] / 1000; // per ms
  // Signal per echo (in units of the thermal noise σ0 = 1): s_n; BOLD change d_n = s_n · TE_n · ΔR2*.
  const drop = (te: number) => {
    const z = (opts.gradHzPerMm ?? 0) * p.voxel * (te / 1000);
    return z < 1e-9 ? 1 : Math.abs(Math.sin(Math.PI * z) / (Math.PI * z));
  };
  const s = t.tes.map((te) => imageSNR(p, te, t2s) * drop(te));
  const d = s.map((v, n) => v * t.tes[n] * dR2);
  // Optimal combination: CNR² = dᵀC⁻¹d with C = I + λ² s sᵀ (Sherman–Morrison).
  const ss = s.reduce((a, v) => a + v * v, 0);
  const sd = s.reduce((a, v, n) => a + v * d[n], 0);
  const dd = d.reduce((a, v) => a + v * v, 0);
  const l2 = LAMBDA * LAMBDA;
  const cnr2 = dd - (l2 * sd * sd) / (1 + l2 * ss);
  const cnr = Math.sqrt(Math.max(0, cnr2));
  // Weights w ∝ C⁻¹d give the combined signal and its noise split into thermal and physiological parts.
  const k = (l2 * sd) / (1 + l2 * ss);
  const w = d.map((v, n) => v - k * s[n]);
  const S = w.reduce((a, v, n) => a + v * s[n], 0);
  const thermalVar = w.reduce((a, v) => a + v * v, 0);
  const physVar = l2 * S * S;
  const tsnr = S / Math.sqrt(thermalVar + physVar);
  const snr0 = S / Math.sqrt(thermalVar);
  const bold = w.reduce((a, v, n) => a + v * d[n], 0) / S;
  // Per minute: n = 60/TR volumes; physiological noise is AR(1) with ρ = e^{−TR/τ}.
  const nVol = 60 / t.tr;
  const rho = Math.exp(-t.tr / PHYS_TAU);
  const varMean = (thermalVar + physVar * ((1 + rho) / (1 - rho))) / nVol;
  const perMinute = (bold * S) / Math.sqrt(varMean);
  const offset = opts.offsetHz ?? OFC_OFFSET[p.field];
  const distortion = (offset / t.bwPE) * p.voxel;
  const dropout = drop(t.tes[0]);
  return { timing: t, snr0, tsnr, physRatio: Math.sqrt(physVar / thermalVar), bold, cnr, perMinute, dropout, distortion };
}

/** Optimal echo-combination weights for thermal noise only (Posse et al., 1999): w_n ∝ TE_n e^{−TE_n/T2*}. */
export function t2sWeights(tes: number[], t2s: number): number[] {
  const w = tes.map((te) => te * Math.exp(-te / t2s));
  const sum = w.reduce((a, v) => a + v, 0);
  return w.map((v) => v / sum);
}

/** Apparent frequency (Hz) of a fluctuation at f (Hz) sampled once every tr seconds, folded into [0, 1/(2·TR)]. */
export function aliasFreq(f: number, tr: number): number {
  const fs = 1 / tr;
  const r = ((f % fs) + fs) % fs;
  return Math.min(r, fs - r);
}
