/**
 * Magnetization over a train of 90° excitations, for teaching T1, T2, T2*, TR and TE.
 *
 * Simplifications: instantaneous RF pulses, perfect spoiling (any transverse magnetization
 * left at the end of a TR is destroyed), and a Lorentzian spread of off-resonance
 * frequencies within the voxel, so that dephasing by field differences decays as e^{−t/T2'}
 * with 1/T2* = 1/T2 + 1/T2'. A spin echo puts a 180° pulse at TE/2.
 */
import type { Tissue } from './mr';

export type EchoType = 'gre' | 'se';

export interface SequenceParams {
  tr: number;
  te: number;
  echo: EchoType;
}

/** Reversible (field-inhomogeneity) relaxation time T2' (ms): 1/T2' = 1/T2* − 1/T2. */
export function t2prime(t: Tissue): number {
  const r = 1 / t.t2s - 1 / t.t2;
  return r > 0 ? 1 / r : Infinity;
}

/** Longitudinal magnetization just before excitation number k (k = 0 starts from rest). */
export function mzBeforePulse(t: Tissue, p: SequenceParams, k: number): number {
  let mz = t.pd;
  for (let i = 0; i < k; i++) mz = mzEndOfTR(t, p);
  return mz;
}

/** Longitudinal magnetization at the end of a TR (independent of its starting value, since the 90° pulse zeroes it). */
function mzEndOfTR(t: Tissue, p: SequenceParams): number {
  return mzWithinTR(t, p, p.tr);
}

/** Longitudinal magnetization a time tau (ms) after a 90° pulse. */
export function mzWithinTR(t: Tissue, p: SequenceParams, tau: number): number {
  const m0 = t.pd;
  if (p.echo === 'gre' || tau < p.te / 2) return m0 * (1 - Math.exp(-tau / t.t1));
  // The 180° pulse at TE/2 inverts whatever has recovered, then recovery continues.
  const before = m0 * (1 - Math.exp(-p.te / 2 / t.t1));
  return m0 - (m0 + before) * Math.exp(-(tau - p.te / 2) / t.t1);
}

/** Size of the net transverse magnetization a time tau after a pulse that tipped `m` into the transverse plane. */
export function mxyWithinTR(t: Tissue, p: SequenceParams, m: number, tau: number): number {
  const irreversible = Math.exp(-tau / t.t2);
  const t2p = t2prime(t);
  const dephase = p.echo === 'se' && tau >= p.te / 2 ? Math.abs(tau - p.te) : tau;
  return m * irreversible * Math.exp(-dephase / t2p);
}

export interface State {
  /** Index of the latest excitation (−1 before the first). */
  k: number;
  /** Time since the latest excitation (ms). */
  tau: number;
  mz: number;
  mxy: number;
  /** Magnetization tipped over by the latest excitation. */
  tipped: number;
}

/** Magnetization at time t (ms); excitations at 0, TR, 2TR, … Before t = 0 the tissue is at rest. */
export function stateAt(tissue: Tissue, p: SequenceParams, t: number): State {
  if (t < 0) return { k: -1, tau: t, mz: tissue.pd, mxy: 0, tipped: 0 };
  const k = Math.floor(t / p.tr);
  const tau = t - k * p.tr;
  const tipped = mzBeforePulse(tissue, p, k);
  return { k, tau, mz: mzWithinTR(tissue, p, tau), mxy: mxyWithinTR(tissue, p, tipped, tau), tipped };
}

/** Signal recorded at TE after excitation k. */
export function signalAtTE(tissue: Tissue, p: SequenceParams, k: number): number {
  return mxyWithinTR(tissue, p, mzBeforePulse(tissue, p, k), p.te);
}

/**
 * Phases (radians, rotating frame) of n representative spins a time tau after the pulse.
 * Their off-resonance frequencies are quantiles of a Lorentzian with half-width 1/T2'.
 */
export function spinPhases(tissue: Tissue, p: SequenceParams, tau: number, n: number): number[] {
  const t2p = t2prime(tissue);
  const elapsed = p.echo === 'se' && tau >= p.te / 2 ? tau - p.te : tau;
  return Array.from({ length: n }, (_, i) => {
    const w = Math.tan(Math.PI * ((i + 0.5) / n - 0.5)) / t2p; // rad/ms
    return w * elapsed;
  });
}
