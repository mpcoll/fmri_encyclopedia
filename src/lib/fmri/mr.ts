/**
 * Simple MR signal equations and approximate tissue relaxation times.
 * Values are rounded, representative numbers for adult brain at 3 T
 * (e.g. Wansapura et al., 1999; Peters et al., 2007); real values vary with
 * region, age, field strength and measurement method.
 */
export interface Tissue {
  name: string;
  /** Proton density (relative). */
  pd: number;
  /** Longitudinal relaxation time (ms). */
  t1: number;
  /** Transverse relaxation time, spin echo (ms). */
  t2: number;
  /** Effective transverse relaxation time, gradient echo (ms). */
  t2s: number;
}

export const TISSUES_3T: Record<'gm' | 'wm' | 'csf', Tissue> = {
  gm: { name: 'Grey matter', pd: 0.8, t1: 1400, t2: 100, t2s: 50 },
  wm: { name: 'White matter', pd: 0.7, t1: 850, t2: 75, t2s: 45 },
  csf: { name: 'CSF', pd: 1.0, t1: 4200, t2: 1800, t2s: 1000 },
};

/** Approximate grey-matter T2* (ms) at common field strengths. */
export const GM_T2S: Record<'1.5' | '3' | '7', number> = { '1.5': 70, '3': 50, '7': 28 };

/** Longitudinal magnetization recovered a time t (ms) after a 90° pulse (fraction of M0). */
export function t1Recovery(t: number, t1: number): number {
  return 1 - Math.exp(-t / t1);
}

/** Spin-echo-like signal with a 90° pulse every TR: PD · (1 − e^{−TR/T1}) · e^{−TE/T2*}. */
export function signal90(tissue: Tissue, tr: number, te: number, useT2s = true): number {
  return tissue.pd * t1Recovery(tr, tissue.t1) * Math.exp(-te / (useT2s ? tissue.t2s : tissue.t2));
}

/** Steady-state spoiled gradient-echo signal with flip angle α (degrees). */
export function spoiledGRE(tissue: Tissue, tr: number, te: number, flipDeg: number): number {
  const a = (flipDeg * Math.PI) / 180;
  const E1 = Math.exp(-tr / tissue.t1);
  return (tissue.pd * Math.sin(a) * (1 - E1)) / (1 - Math.cos(a) * E1) * Math.exp(-te / tissue.t2s);
}

/** Flip angle (degrees) that maximizes spoiled-GRE signal: cos α = e^{−TR/T1}. */
export function ernstAngle(tr: number, t1: number): number {
  return (Math.acos(Math.exp(-tr / t1)) * 180) / Math.PI;
}

/**
 * Fractional BOLD signal change at echo time TE (ms) for a change ΔR2* (1/s) in tissue with
 * resting T2* (ms): ΔS/S = e^{−TE·ΔR2*} − 1 ≈ −TE · ΔR2*.
 */
export function boldFraction(te: number, deltaR2s: number): number {
  return Math.exp((-te / 1000) * deltaR2s) - 1;
}

/** Absolute BOLD signal difference (fraction of S0) at TE: S0 e^{−TE/T2*} (e^{TE·|ΔR2*|} − 1). */
export function boldDifference(te: number, t2s: number, deltaR2s: number): number {
  return Math.exp(-te / t2s) * (Math.exp((te / 1000) * Math.abs(deltaR2s)) - 1);
}
