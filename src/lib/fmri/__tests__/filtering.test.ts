import { describe, expect, it } from 'vitest';
import { bandPass, dct, dctSpectrum, fourierTerms, idct, phaseFromPeaks, stopBandFraction } from '../filtering';
import { constant, cosineDrift, rng } from '../glm';
import { makeResidualizer } from '../preproc';

const series = (n: number, seed = 1) => {
  const { randn } = rng(seed);
  return Float64Array.from({ length: n }, () => randn());
};

describe('filtering', () => {
  it('dct and idct are inverse and preserve energy', () => {
    const y = series(64);
    const c = dct(y);
    const back = idct(c);
    y.forEach((v, i) => expect(back[i]).toBeCloseTo(v, 9));
    const e1 = y.reduce((a, v) => a + v * v, 0);
    const e2 = c.reduce((a, v) => a + v * v, 0);
    expect(e2).toBeCloseTo(e1, 8);
  });

  it('a high-pass band filter equals regressing out the cosine drift basis', () => {
    const n = 120;
    const tr = 2;
    const y = series(n, 3);
    const hp = 1 / 100;
    const res = makeResidualizer([constant(n), ...cosineDrift(n, tr, hp)]);
    const a = res(y);
    // cosineDrift includes k with k < 2 n tr hp; bandPass keeps f >= lo with f = k / (2 n tr)
    const order = Math.floor(2 * n * hp * tr);
    const lo = (order + 0.5) / (2 * n * tr);
    const b = bandPass(y, tr, lo, 1);
    a.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 8));
  });

  it('band-pass output has no power outside the band, and the spectrum sums to the variance', () => {
    const y = series(200, 5);
    const f = bandPass(y, 2, 0.01, 0.08);
    expect(stopBandFraction(f, 2, 0.01, 0.08)).toBeLessThan(1e-12);
    const m = y.reduce((a, v) => a + v, 0) / y.length;
    const ss = y.reduce((a, v) => a + (v - m) ** 2, 0);
    expect(dctSpectrum(y, 2).p.reduce((a, v) => a + v, 0)).toBeCloseTo(ss, 8);
  });

  it('phase rises linearly between peaks and Fourier terms come in cos/sin pairs', () => {
    const ph = phaseFromPeaks([0, 1, 3], [0, 0.5, 1, 2]);
    expect(ph[0]).toBeCloseTo(0, 9);
    expect(ph[1]).toBeCloseTo(Math.PI, 9);
    expect(ph[2]).toBeCloseTo(0, 9);
    expect(ph[3]).toBeCloseTo(Math.PI, 9);
    expect(fourierTerms(ph, 3)).toHaveLength(6);
  });
});
