import { describe, expect, it } from 'vitest';
import { TISSUES_3T, signal90 } from '../mr';
import { mzBeforePulse, signalAtTE, spinPhases, stateAt, t2prime } from '../spins';

const gm = TISSUES_3T.gm;

describe('spin teaching model', () => {
  it('gradient echo reaches the textbook steady state after the first excitation', () => {
    const p = { tr: 2000, te: 30, echo: 'gre' as const };
    expect(signalAtTE(gm, p, 0)).toBeCloseTo(gm.pd * Math.exp(-30 / gm.t2s), 10); // from rest
    for (const k of [1, 2, 5]) expect(signalAtTE(gm, p, k)).toBeCloseTo(signal90(gm, 2000, 30, true), 10);
  });

  it('spin echo refocuses to T2 decay at TE and matches the classic steady-state formula', () => {
    const p = { tr: 3000, te: 80, echo: 'se' as const };
    const mz = mzBeforePulse(gm, p, 3);
    const E = (x: number) => Math.exp(-x / gm.t1);
    expect(mz).toBeCloseTo(gm.pd * (1 - 2 * E(p.tr - p.te / 2) + E(p.tr)), 10);
    expect(signalAtTE(gm, p, 3)).toBeCloseTo(mz * Math.exp(-80 / gm.t2), 10);
    // The echo recovers the dephasing a gradient echo would have lost by TE.
    const at = (tau: number) => stateAt(gm, p, 3 * p.tr + tau).mxy;
    expect(at(80)).toBeCloseTo(mz * Math.exp(-80 / gm.t2), 10);
    expect(at(80)).toBeGreaterThan(mz * Math.exp(-80 / gm.t2s));
    expect(at(100)).toBeLessThan(at(80));
  });

  it('T2* is shorter than T2 and the spin phases refocus at the echo', () => {
    expect(1 / gm.t2s).toBeCloseTo(1 / gm.t2 + 1 / t2prime(gm), 12);
    const p = { tr: 2000, te: 60, echo: 'se' as const };
    const ph = spinPhases(gm, p, 60, 12);
    expect(Math.max(...ph.map(Math.abs))).toBeLessThan(1e-9);
    // Many Lorentzian spins average to the exponential decay e^{-t/T2'}.
    const g = { ...p, echo: 'gre' as const };
    const many = spinPhases(gm, g, 40, 20000);
    const mean = many.reduce((s, x) => s + Math.cos(x), 0) / many.length;
    expect(mean).toBeCloseTo(Math.exp(-40 / t2prime(gm)), 2);
  });

  it('before the first pulse the tissue is at rest', () => {
    const s = stateAt(gm, { tr: 2000, te: 30, echo: 'gre' }, -50);
    expect(s.mz).toBe(gm.pd);
    expect(s.mxy).toBe(0);
  });
});
