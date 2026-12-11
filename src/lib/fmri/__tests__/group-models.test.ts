import { describe, expect, it } from 'vitest';
import { rng } from '../glm';
import {
  centre,
  enumerateSpecs,
  groupEstimate,
  mixedRates,
  olsScalar,
  pearson,
  remlTau2,
  runSpec,
  simulateMixed,
  smoothMaps,
  subsample,
  vif,
} from '../group-models';
import type { Participant } from '../realsurface';

describe('group models', () => {
  it('subsamples deterministically without replacement', () => {
    const rows = Array.from({ length: 50 }, (_, i) => i);
    const a = subsample(rows, 10, 4);
    expect(a).toEqual(subsample(rows, 10, 4));
    expect(new Set(a).size).toBe(10);
    expect(subsample(rows, 80, 1)).toHaveLength(50);
  });

  it('centring changes the intercept but not the slope', () => {
    const x = [3, 4, 5, 7, 9, 11];
    const y = x.map((v, i) => 2 + 0.5 * v + (i % 2 ? 0.1 : -0.1));
    const raw = olsScalar(
      x.map((v) => [1, v]),
      y,
    );
    const xc = centre(x, 'grand');
    const cen = olsScalar(
      xc.map((v) => [1, v]),
      y,
    );
    expect(cen.beta[1]).toBeCloseTo(raw.beta[1], 10);
    expect(cen.t[1]).toBeCloseTo(raw.t[1], 10);
    expect(cen.beta[0]).toBeCloseTo(y.reduce((s, v) => s + v, 0) / y.length, 10);
    expect(raw.beta[0]).toBeCloseTo(2, 0);
    // Within-group centring: each group's mean becomes zero.
    const g = [0, 0, 0, 1, 1, 1];
    const w = centre(x, 'group', g);
    expect(w[0] + w[1] + w[2]).toBeCloseTo(0, 10);
    expect(w[3] + w[4] + w[5]).toBeCloseTo(0, 10);
  });

  it('variance inflation is 1 for orthogonal columns and large for nearly collinear ones', () => {
    const X = [
      [1, -1, -1],
      [1, -1, 1],
      [1, 1, -1],
      [1, 1, 1],
    ];
    expect(vif(X, 1)).toBeCloseTo(1, 10);
    const Y = [
      [1, 0, 0.01],
      [1, 1, 1.02],
      [1, 2, 1.98],
      [1, 3, 3.01],
      [1, 4, 4.0],
    ];
    expect(vif(Y, 1)).toBeGreaterThan(1000);
    expect(pearson([1, 2, 3], [2, 4, 6.0001])).toBeCloseTo(1, 6);
  });

  it('fixed effects inflates false positives when participants differ; OLS and mixed effects stay near 5%', () => {
    const p = { n: 20, mu: 0, sigmaB: 1, seW: 1, hetero: 4 };
    const r = mixedRates(p, 1500, 7);
    expect(r.ffx).toBeGreaterThan(0.2);
    expect(r.ols).toBeGreaterThan(0.03);
    expect(r.ols).toBeLessThan(0.075);
    expect(r.mfx).toBeLessThan(0.085);
  });

  it('REML recovers the between-participant variance and mixed effects reduces to OLS-like weights', () => {
    const { rand, randn } = rng(3);
    const d = simulateMixed({ n: 4000, mu: 0.5, sigmaB: 0.8, seW: 0.5, hetero: 3 }, randn, rand);
    const tau2 = remlTau2(
      d.est,
      d.se.map((s) => s * s),
    );
    expect(Math.sqrt(tau2)).toBeCloseTo(0.8, 1);
    expect(groupEstimate(d, 'mfx').est).toBeCloseTo(0.5, 1);
  });

  it('runs a multiverse specification on a toy table', () => {
    const people: Participant[] = Array.from({ length: 40 }, (_, i) => ({
      id: `s${i}`,
      age: i < 10 ? 25 : 3 + (i % 10),
      sex: 'F',
      group: i < 10 ? 'adult' : 'child',
      ageGroup: '',
      meanFd: i % 5 === 0 ? 0.6 : 0.2,
      tom: null,
      fb: null,
    }));
    const values = people.map((p, i) => (p.group === 'adult' ? 1 : 0) + 0.1 * Math.sin(i));
    const specs = enumerateSpecs(['a', 'b']);
    expect(specs).toHaveLength(2 * 3 * 2 * 3 * 2);
    const r = runSpec({ roi: 'a', exclusion: 'fd0.5', covariate: false, children: 'all', outliers: false }, values, people);
    expect(r.nAdult + r.nChild).toBe(32);
    expect(r.diff).toBeGreaterThan(0.8);
    const older = runSpec({ roi: 'a', exclusion: 'none', covariate: true, children: 'older', outliers: false }, values, people);
    expect(older.nChild).toBe(people.filter((p) => p.group === 'child' && p.age >= 7).length);
  });

  it('smooths maps by neighbour averaging', () => {
    const adj = [Int32Array.from([1]), Int32Array.from([0, 2]), Int32Array.from([1])];
    const s = smoothMaps([0, 3, 0], 3, 1, adj, 1);
    expect(Array.from(s)).toEqual([1.5, 1, 1.5]);
  });
});
