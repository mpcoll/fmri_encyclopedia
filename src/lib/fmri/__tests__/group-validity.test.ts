import { describe, expect, it } from 'vitest';
import { rng } from '../glm';
import {
  alignedMean,
  centreRows,
  criticalR,
  iccMaps,
  identification,
  jzsBf10,
  oneSampleD,
  pOfR,
  pearson,
  posteriorH1,
  sample,
  selectVertices,
  similarityMatrix,
  vertexCorr,
} from '../group-validity';

describe('group validity helpers', () => {
  it('JZS Bayes factors match direct numerical integration (scipy quad)', () => {
    // Reference values from an independent Python implementation of Rouder et al. (2009), eq. 1.
    expect(jzsBf10(2.0, 20, 19)).toBeCloseTo(1.2059, 3);
    expect(jzsBf10(3.0, 30, 29)).toBeCloseTo(7.4986, 3);
    expect(jzsBf10(0, 50, 49)).toBeCloseTo(0.1539, 3);
    expect(jzsBf10(1, 100, 99)).toBeCloseTo(0.1797, 3);
    expect(jzsBf10(0, 155, 154)).toBeCloseTo(0.0895, 3);
    expect(jzsBf10(2.0, 20, 19, 1)).toBeCloseTo(0.9832, 3);
    expect(jzsBf10(2.5, (15 * 18) / 33, 31)).toBeCloseTo(3.2671, 3);
    expect(jzsBf10(6, 30, 29) / 11465.24).toBeCloseTo(1, 3);
    expect(posteriorH1(3)).toBeCloseTo(0.75, 10);
  });

  it('ICC(3,1) and ICC(2,1) match the two-way ANOVA formulas', () => {
    const a = [0.12573, 0.167895, 1.240423, 1.0049, 0.664331, 1.861595, 3.104, 3.047081, 1.696265, 1.434579, 2.376726, 3.341326];
    const b = [-0.836785, 0.258499, 0.817467, 0.838766, 0.592201, 1.903445, 3.509815, 3.768338, 1.831997, 2.31781, 2.244128, 3.717081];
    const rows = a.map((_, i) => i);
    const { icc31, icc21 } = iccMaps(a, b, 1, rows);
    expect(icc31[0]).toBeCloseTo(0.92682, 4);
    expect(icc21[0]).toBeCloseTo(0.93096, 4);
  });

  it('vertex correlations, critical r and selection', () => {
    const x = [1, 2, 3, 4, 5, 6];
    // Two vertices: one equal to x, one equal to −x plus noise-free offset.
    const Y = x.flatMap((v) => [v, 10 - 2 * v]);
    const r = vertexCorr(Y, 2, [0, 1, 2, 3, 4, 5], x);
    expect(r[0]).toBeCloseTo(1, 10);
    expect(r[1]).toBeCloseTo(-1, 10);
    expect(pOfR(criticalR(30, 0.05), 30)).toBeCloseTo(0.05, 4);
    const sel = selectVertices(Float64Array.from([0.1, -0.6, 0.5]), 0.4);
    expect(sel.vertices).toEqual([1, 2]);
    expect(alignedMean(Float64Array.from([0, -0.2, 0.1]), sel)).toBeCloseTo(0.15, 10);
    expect(selectVertices(Float64Array.from([0.1, -0.3, 0.2]), 0.9, 2)).toMatchObject({ vertices: [1, 2], fallback: true });
  });

  it('selection on noise inflates the same-data estimate but not the independent one', () => {
    const { rand, randn } = rng(5);
    const n = 40;
    const nV = 2000;
    const Y = Float64Array.from({ length: n * nV }, () => randn());
    const x = Array.from({ length: n }, () => randn());
    const A = Array.from({ length: 20 }, (_, i) => i);
    const B = Array.from({ length: 20 }, (_, i) => i + 20);
    const rA = vertexCorr(
      Y,
      nV,
      A,
      A.map((i) => x[i]),
    );
    const sel = selectVertices(rA, criticalR(20, 0.001), 10);
    const rB = vertexCorr(
      Y,
      nV,
      B,
      B.map((i) => x[i]),
    );
    expect(alignedMean(rA, sel)).toBeGreaterThan(0.6);
    expect(Math.abs(alignedMean(rB, sel))).toBeLessThan(0.25);
    expect(sample([1, 2, 3, 4, 5], 3, rand)).toHaveLength(3);
  });

  it('centring, effect sizes, similarity and identification', () => {
    const C = centreRows([1, 2, 3, 10, 20, 30], 3);
    expect(Array.from(C)).toEqual([-1, 0, 1, -10, 0, 10]);
    const { d, t } = oneSampleD([1, 2, 3, 4], 1, [0, 1, 2, 3]);
    expect(d[0]).toBeCloseTo(2.5 / Math.sqrt(5 / 3), 10);
    expect(t[0]).toBeCloseTo(d[0] * 2, 10);
    const { randn } = rng(9);
    const nV = 50;
    const base = Array.from({ length: 4 }, () => Array.from({ length: nV }, () => randn()));
    const A = base.flatMap((r) => r.map((v) => v + 0.3 * randn()));
    const B = base.flatMap((r) => r.map((v) => v + 0.3 * randn()));
    const R = similarityMatrix(A, B, nV, [0, 1, 2, 3], false);
    expect(R[0][0]).toBeGreaterThan(0.8);
    expect(identification(R)).toEqual({ rows: 1, cols: 1 });
    expect(pearson([1, 2, 3], [2, 4, 7])).toBeGreaterThan(0.98);
  });
});
