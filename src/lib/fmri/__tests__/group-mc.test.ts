import { describe, expect, it } from 'vitest';
import { rng } from '../glm';
import { fdrThreshold, twoSampleT, maxAbs } from '../groupstats';
import {
  bonferroniZ,
  effectiveTests,
  eulerCharacteristic,
  expectedEC2D,
  fwerIndependent,
  labelPermNull,
  pairedDifferences,
  randomSplit,
  rftThreshold,
  simulateErrorRates,
  smoothField,
  tThreshold,
} from '../group-mc';

describe('multiple comparisons helpers', () => {
  it('thresholds, independent-test FWER and the effective number of tests', () => {
    expect(fwerIndependent(0.05, 1)).toBeCloseTo(0.05, 12);
    expect(fwerIndependent(0.05, 100)).toBeCloseTo(0.994, 3);
    const thr = tThreshold(0.05 / 1000, 40);
    expect(effectiveTests(thr, 40)).toBeCloseTo(1000, 3);
    expect(bonferroniZ(1)).toBeCloseTo(1.645, 2);
  });

  it('random splits are disjoint; label permutation with the identity relabelling reproduces the two-sample t', () => {
    const { rand, randn } = rng(5);
    const pool = Array.from({ length: 30 }, (_, i) => i);
    const { a, b } = randomSplit(pool, 10, rand);
    expect(new Set([...a, ...b]).size).toBe(20);
    const nV = 6;
    const Y = Float64Array.from({ length: 30 * nV }, () => randn());
    const ref = twoSampleT(Y, nV, a, b).t;
    const [first] = labelPermNull(
      Y,
      nV,
      a,
      b,
      1,
      () => 0,
      (t) => [t[3]],
    );
    expect(first[0]).toBeCloseTo(ref[3], 10);
    // Under relabelling the null t maps are centred on zero whichever group is smaller.
    const [nullT] = labelPermNull(Y, nV, a.concat(b.slice(0, 5)), b.slice(5), 400, rand, (t) => [t[0]]);
    expect(Math.abs(nullT.reduce((x, y) => x + y, 0) / 400)).toBeLessThan(0.2);
    const d = pairedDifferences(Y, Y, nV, [0, 1]);
    expect(maxAbs(d)).toBe(0);
  });

  it('Euler characteristic counts blobs minus holes', () => {
    const L = 7;
    const img = new Float64Array(L * L);
    // A ring around (3, 3).
    for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) if (i === 1 || i === 5 || j === 1 || j === 5) img[i * L + j] = 1;
    expect(eulerCharacteristic(img, L, 0.5)).toBe(0);
    img[3 * L + 3] = 1; // blob inside the hole
    expect(eulerCharacteristic(img, L, 0.5)).toBe(1);
    const two = new Float64Array(L * L);
    two[0] = 1;
    two[L * L - 1] = 1;
    expect(eulerCharacteristic(two, L, 0.5)).toBe(2);
  });

  it('smooth fields have unit variance and their mean Euler characteristic matches random field theory', () => {
    const { randn } = rng(9);
    const L = 64;
    const fwhm = 6;
    let s = 0;
    let ss = 0;
    let n = 0;
    let ec = 0;
    const reps = 60;
    for (let r = 0; r < reps; r++) {
      const f = smoothField(L, fwhm, randn);
      for (const x of f) {
        s += x;
        ss += x * x;
        n++;
      }
      ec += eulerCharacteristic(f, L, 2);
    }
    expect(ss / n - (s / n) ** 2).toBeGreaterThan(0.85);
    expect(ss / n - (s / n) ** 2).toBeLessThan(1.15);
    const expected = expectedEC2D(2, L, fwhm);
    expect(Math.abs(ec / reps - expected) / expected).toBeLessThan(0.25);
    expect(rftThreshold(L, 12)).toBeLessThan(rftThreshold(L, 4));
    expect(rftThreshold(L, 8)).toBeLessThan(bonferroniZ(L * L));
  });

  it('BH controls the FDR, Bonferroni the FWER, in a simulation with known truth', () => {
    const { randn } = rng(2);
    const bh = (q: number) => (p: Float64Array) => {
      const thr = fdrThreshold(p, q);
      return Uint8Array.from(p, (x) => (x <= thr && thr > 0 ? 1 : 0));
    };
    const bonf = (p: Float64Array) => Uint8Array.from(p, (x) => (x <= 0.05 / p.length ? 1 : 0));
    const r = simulateErrorRates(500, 0.2, 3, 200, randn, bh(0.1));
    expect(r.fdr).toBeLessThan(0.12);
    expect(r.power).toBeGreaterThan(0.4);
    const b = simulateErrorRates(500, 0, 3, 300, randn, bonf);
    expect(b.fwer).toBeLessThan(0.09);
  });
});

describe('t density', () => {
  it('integrates to one and matches known values', async () => {
    const { tPdf } = await import('../group-mc');
    expect(tPdf(0, 1)).toBeCloseTo(1 / Math.PI, 10);
    let s = 0;
    for (let x = -60; x < 60; x += 0.01) s += tPdf(x, 10) * 0.01;
    expect(s).toBeCloseTo(1, 3);
  });
});

describe('fast sign flipping', () => {
  it('gives the same t maps as groupstats signFlipNull for the same random signs', async () => {
    const { signFlipNullFast } = await import('../group-mc');
    const { signFlipNull } = await import('../groupstats');
    const { randn } = rng(8);
    const n = 15;
    const nV = 7;
    const D = Float32Array.from({ length: n * nV }, () => randn());
    const rows = Array.from({ length: n }, (_, i) => i);
    const a = signFlipNull(D, nV, rows, 20, rng(99).rand, (t) => [t[0], t[6]]);
    const b = signFlipNullFast(D, n, nV, 20, rng(99).rand, (t) => [t[0], t[6]]);
    for (let k = 0; k < 20; k++) {
      expect(b[0][k]).toBeCloseTo(a[0][k], 4);
      expect(b[1][k]).toBeCloseTo(a[1][k], 4);
    }
  });
});
