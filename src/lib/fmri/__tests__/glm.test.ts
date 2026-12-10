import { describe, expect, it } from 'vitest';
import ref from './fixtures/glm_nilearn.json';
import { ar1Noise, constant, corr, cosineDrift, efficiency, eventOnsets, firBasis, invert, ols, regressor, rng, tStat, type Column } from '../glm';

type Ev = { onset: number[]; duration: number[]; trial_type: string[] };
const events = (e: Ev, type: string) =>
  e.onset.map((o, i) => ({ onset: o, duration: e.duration[i], type: e.trial_type[i] })).filter((x) => x.type === type);
const maxAbs = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
};
const TR = 2;
const N = 150;

describe('GLM toolkit vs Nilearn', () => {
  it('regressors match make_first_level_design_matrix (block and event-related)', () => {
    for (const key of ['block', 'er'] as const) {
      const r = ref[key];
      for (const [j, name] of r.columns.entries()) {
        if (name !== 'a' && name !== 'b') continue;
        const ours = regressor(events(r.events as Ev, name), TR, N);
        expect(corr(ours, r.X[j])).toBeGreaterThan(0.999);
        expect(maxAbs(ours, r.X[j])).toBeLessThan(0.03);
      }
    }
  });

  it('cosine drift matches exactly', () => {
    const drift = cosineDrift(N, TR);
    const r = ref.block;
    const idx = r.columns.filter((c) => c.startsWith('drift')).map((c) => r.columns.indexOf(c));
    expect(drift.length).toBe(idx.length);
    drift.forEach((d, k) => expect(maxAbs(d, r.X[idx[k]])).toBeLessThan(1e-10));
  });

  it('contrast efficiency is close to Nilearn/numpy', () => {
    const r = ref.er;
    const X: Column[] = [regressor(events(r.events as Ev, 'a'), TR, N), regressor(events(r.events as Ev, 'b'), TR, N), ...cosineDrift(N, TR), constant(N)];
    const e = efficiency(X, [1, -1, 0, 0, 0, 0, 0]);
    expect(Math.abs(e / r.eff_a_minus_b - 1)).toBeLessThan(0.03);
  });

  it('FIR basis matches for onsets on scan boundaries', () => {
    const r = ref.fir;
    const on = (r.events as Ev).onset;
    const fir = firBasis(on, TR, N, 8);
    // Nilearn's FIR convolves 1 s boxcars; with TR = 2 s each delay column is 0.5 at the onset scan.
    fir.forEach((c, d) => expect(corr(c, r.X[d])).toBeGreaterThan(0.99));
  });

  it('OLS recovers known betas and t grows with signal', () => {
    const { randn } = rng(3);
    const x = regressor(eventOnsets({ duration: 280, meanSoa: 6, minSoa: 2, jitter: 'exponential', rand: rng(4).rand }).map((o) => ({ onset: o, duration: 1 })), TR, N);
    const X = [x, constant(N)];
    const noise = ar1Noise(N, 0, 0.1, randn);
    const y = Array.from(x, (v, i) => 2 * v + 5 + noise[i]);
    const fit = ols(X, y);
    expect(fit.beta[0]).toBeCloseTo(2, 0);
    expect(fit.beta[1]).toBeCloseTo(5, 1);
    expect(tStat(fit, [1, 0])).toBeGreaterThan(10);
  });

  it('AR(1) noise has the requested lag-1 correlation and variance', () => {
    const { randn } = rng(9);
    const e = ar1Noise(20000, 0.4, 2, randn);
    const lag = corr(e.subarray(1), e.subarray(0, -1));
    const v = e.reduce((s, x) => s + x * x, 0) / e.length;
    expect(lag).toBeCloseTo(0.4, 1);
    expect(Math.sqrt(v)).toBeCloseTo(2, 1);
  });

  it('inverse of a singular matrix is null; jitter keeps the mean SOA', () => {
    expect(invert([[1, 2], [2, 4]])).toBeNull();
    const on = eventOnsets({ duration: 100000, meanSoa: 5, minSoa: 2, jitter: 'exponential', rand: rng(1).rand });
    expect(100000 / on.length).toBeCloseTo(5, 0);
  });
});
