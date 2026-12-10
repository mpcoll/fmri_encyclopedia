import { describe, expect, it } from 'vitest';
import { constant, ols, rng } from '../glm';
import { acf, arWhiten, contrast, fCdf, fContrast, orthogonalize, prewhitenedFit, vif, yuleWalker } from '../analysis-glm';

describe('analysis-glm', () => {
  it('contrast t matches tStat-style computation and F of one row equals t squared', () => {
    const { randn } = rng(3);
    const n = 120;
    const x = Float64Array.from({ length: n }, () => randn());
    const y = Float64Array.from(x, (v) => 0.5 * v + randn());
    const fit = ols([x, constant(n)], y);
    const c = contrast(fit, [1, 0]);
    const f = fContrast(fit, [[1, 0]]);
    expect(f.F).toBeCloseTo(c.t ** 2, 8);
    expect(c.t).toBeGreaterThan(2);
  });

  it('F cdf is a distribution function', () => {
    expect(fCdf(0, 2, 50)).toBe(0);
    expect(fCdf(3.18, 2, 50)).toBeCloseTo(0.95, 2);
    expect(fCdf(100, 2, 50)).toBeGreaterThan(0.999);
  });

  it('orthogonalization leaves the orthogonalized regressor’s beta unchanged and changes the other', () => {
    const { randn } = rng(5);
    const n = 200;
    const a = Float64Array.from({ length: n }, () => randn());
    const b = Float64Array.from(a, (v) => 0.7 * v + 0.7 * randn());
    const y = Float64Array.from(a, (v, i) => 1 * v + 1 * b[i] + 0.5 * randn());
    const full = ols([a, b, constant(n)], y);
    const bo = orthogonalize(b, [a, constant(n)]);
    const orth = ols([a, bo, constant(n)], y);
    expect(orth.beta[1]).toBeCloseTo(full.beta[1], 8);
    expect(orth.beta[0]).toBeGreaterThan(full.beta[0] + 0.3);
    expect(vif([a, b, constant(n)], 0)).toBeGreaterThan(1.5);
    expect(vif([a, bo, constant(n)], 0)).toBeCloseTo(1, 6);
  });

  it('Yule–Walker recovers an AR(1) coefficient and whitening removes the autocorrelation', () => {
    const { randn } = rng(9);
    const n = 4000;
    const x = new Float64Array(n);
    for (let i = 1; i < n; i++) x[i] = 0.6 * x[i - 1] + randn();
    const phi = yuleWalker(x, 1);
    expect(phi[0]).toBeCloseTo(0.6, 1);
    expect(Math.abs(acf(arWhiten(x, phi), 1)[1])).toBeLessThan(0.05);
    const phi2 = yuleWalker(x, 3);
    expect(Math.abs(phi2[1])).toBeLessThan(0.1);
  });

  it('prewhitened fit returns a usable fit', () => {
    const { randn } = rng(11);
    const n = 300;
    const x = Float64Array.from({ length: n }, (_, i) => Math.sin(i / 10));
    const e = new Float64Array(n);
    for (let i = 1; i < n; i++) e[i] = 0.5 * e[i - 1] + randn();
    const y = Float64Array.from(x, (v, i) => v + e[i]);
    const { fit, phi } = prewhitenedFit([x, constant(n)], y, 1);
    expect(phi[0]).toBeGreaterThan(0.3);
    expect(fit.beta[0]).toBeGreaterThan(0.5);
    expect(fit.beta[0]).toBeLessThan(1.5);
  });
});
