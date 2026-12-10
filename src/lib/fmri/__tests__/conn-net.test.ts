import { describe, expect, it } from 'vitest';
import {
  balancedAccuracy,
  binarize,
  correlation,
  covariance,
  crossValidate,
  density,
  eigSym,
  estimate,
  graphicalLasso,
  graphSummary,
  kernelRidgePredict,
  ledoitWolf,
  linearKernel,
  logEuclideanMean,
  louvain,
  makeFolds,
  matMul,
  modularity,
  partialFromCov,
  pearson,
  phaseRandomize,
  precisionToPartial,
  randomizeBinary,
  residualizeFeatures,
  scoreAgainstTruth,
  selectFeatures,
  simNetwork,
  simSeries,
  slidingCorr,
  slidingMean,
  splitHalfMetrics,
  symFunction,
  tangentEmbed,
  thresholdAbsolute,
  thresholdDensity,
  upper,
} from '../conn-net';
import { rng } from '../glm';

function chain(T: number, seed: number) {
  // x0 -> x1 -> x2: x0 and x2 are correlated only through x1.
  const { randn } = rng(seed);
  const x0 = Float64Array.from({ length: T }, () => randn());
  const x1 = x0.map((v) => 0.8 * v + 0.6 * randn());
  const x2 = x1.map((v) => 0.8 * v + 0.6 * randn());
  return [x0, x1, x2];
}

describe('estimators', () => {
  it('correlation is symmetric with a unit diagonal', () => {
    const R = correlation(chain(500, 1));
    for (let i = 0; i < 3; i++) {
      expect(R[i][i]).toBeCloseTo(1, 10);
      for (let j = 0; j < 3; j++) expect(R[i][j]).toBeCloseTo(R[j][i], 12);
    }
  });

  it('partial correlation removes the indirect link of a chain', () => {
    const X = chain(4000, 2);
    const R = correlation(X);
    const P = partialFromCov(covariance(X))!;
    expect(R[0][2]).toBeGreaterThan(0.4);
    expect(Math.abs(P[0][2])).toBeLessThan(0.05);
    expect(P[0][1]).toBeGreaterThan(0.5);
  });

  it('sample partial correlation is undefined with fewer volumes than regions; Ledoit–Wolf is not', () => {
    const { randn } = rng(3);
    const X = Array.from({ length: 30 }, () => Float64Array.from({ length: 20 }, () => randn()));
    expect(partialFromCov(covariance(X))).toBeNull();
    const lw = ledoitWolf(X);
    expect(lw.shrinkage).toBeGreaterThan(0.3);
    expect(lw.shrinkage).toBeLessThanOrEqual(1);
    expect(partialFromCov(lw.cov)).not.toBeNull();
  });

  it('Ledoit–Wolf shrinks little with many samples', () => {
    expect(ledoitWolf(chain(5000, 4)).shrinkage).toBeLessThan(0.02);
  });

  it('graphical lasso gives a sparser precision as the penalty grows', () => {
    const net = simNetwork();
    const S = correlation(simSeries(net, 300, 0, 5));
    const nz = (P: number[][]) => upper(precisionToPartial(P)).filter((v) => Math.abs(v) > 1e-3).length;
    expect(nz(graphicalLasso(S, 0.3))).toBeLessThan(nz(graphicalLasso(S, 0.02)));
  });

  it('partial estimators separate direct from two-step pairs better than Pearson', () => {
    const net = simNetwork();
    const X = simSeries(net, 1000, 0, 6);
    const r = scoreAgainstTruth(net, estimate(X, 'pearson')!);
    const lw = scoreAgainstTruth(net, estimate(X, 'lw')!);
    const gl = scoreAgainstTruth(net, estimate(X, 'glasso', 0.1)!);
    expect(r.leakage).toBeGreaterThan(0.25);
    expect(lw.leakage).toBeLessThan(r.leakage / 2);
    expect(gl.leakage).toBeLessThan(r.leakage / 5);
    expect(r.auc).toBeGreaterThan(0.95);
  });
});

describe('matrix functions', () => {
  it('eigSym reconstructs a symmetric matrix', () => {
    const { randn } = rng(7);
    const B = Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => randn()));
    const A = B.map((r, i) => r.map((v, j) => v + B[j][i]));
    const { values, vectors } = eigSym(A);
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 12; j++) {
        let s = 0;
        for (let k = 0; k < 12; k++) s += vectors[i][k] * values[k] * vectors[j][k];
        expect(s).toBeCloseTo(A[i][j], 8);
      }
    for (let k = 1; k < 12; k++) expect(values[k]).toBeLessThanOrEqual(values[k - 1]);
  });

  it('matrix square root squares back', () => {
    const C = covariance(chain(200, 8));
    const S = symFunction(C, Math.sqrt);
    const SS = matMul(S, S);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) expect(SS[i][j]).toBeCloseTo(C[i][j], 8);
  });

  it('tangent embedding of the reference itself is zero', () => {
    const covs = [1, 2, 3].map((s) => ledoitWolf(chain(300, s)).cov);
    const ref = logEuclideanMean(covs);
    const [T] = tangentEmbed([ref], ref);
    for (const row of T) for (const v of row) expect(Math.abs(v)).toBeLessThan(1e-8);
  });
});

describe('dynamic connectivity', () => {
  it('sliding correlation of a series with itself is one', () => {
    const [a] = chain(100, 9);
    expect(slidingCorr(a, a, 20).every((v) => Math.abs(v - 1) < 1e-12)).toBe(true);
    expect(slidingCorr(a, a, 20)).toHaveLength(81);
  });

  it('phase randomization keeps the static correlation and the variance', () => {
    const X = chain(256, 10);
    const Y = phaseRandomize(X, 1);
    expect(pearson(Y[0], Y[1])).toBeCloseTo(pearson(X[0], X[1]), 8);
    const v = (a: ArrayLike<number>) => Array.from(a).reduce((s, x) => s + x * x, 0);
    expect(v(Y[2]) / v(X[2])).toBeCloseTo(1, 1);
    expect(pearson(Y[0], X[0])).toBeLessThan(0.9);
  });

  it('sliding mean has the sliding-correlation alignment', () => {
    expect(slidingMean([1, 2, 3, 4, 5], 2)).toEqual([1.5, 2.5, 3.5, 4.5]);
  });
});

describe('graphs', () => {
  const twoCliques = () => {
    const W: number[][] = Array.from({ length: 8 }, (_, i) =>
      Array.from({ length: 8 }, (_, j) => (i !== j && Math.floor(i / 4) === Math.floor(j / 4) ? 0.8 : 0.1)),
    );
    W[3][4] = W[4][3] = 0.3;
    return W;
  };

  it('a proportional threshold keeps the asked density', () => {
    const W = twoCliques();
    expect(density(thresholdDensity(W, 12 / 28))).toBeCloseTo(12 / 28, 10);
    expect(density(thresholdAbsolute(W, 0.5))).toBeCloseTo(12 / 28, 10);
  });

  it('modularity is high for the true partition and found by Louvain', () => {
    const A = binarize(thresholdAbsolute(twoCliques(), 0.2));
    const truth = [0, 0, 0, 0, 1, 1, 1, 1];
    expect(modularity(A, truth)).toBeGreaterThan(0.35);
    expect(modularity(A, [0, 1, 0, 1, 0, 1, 0, 1])).toBeLessThan(0);
    expect(louvain(A).q).toBeCloseTo(modularity(A, truth), 6);
  });

  it('cliques have clustering one; rewiring keeps every degree', () => {
    const A = binarize(thresholdAbsolute(twoCliques(), 0.5));
    expect(graphSummary(A, false, [0, 0, 0, 0, 1, 1, 1, 1]).clustering).toBeCloseTo(1, 10);
    const net = simNetwork();
    const R = randomizeBinary(net.direct, 10, 1);
    const deg = (M: number[][]) => M.map((r) => r.reduce((a, b) => a + b, 0));
    expect(deg(R)).toEqual(deg(net.direct));
  });
});

describe('prediction', () => {
  it('kernel ridge recovers a linear target', () => {
    const { randn } = rng(11);
    const X = Array.from({ length: 80 }, () => Array.from({ length: 10 }, () => randn()));
    const y = X.map((r) => 2 * r[0] - r[3] + 5 + 0.1 * randn());
    const K = linearKernel(X);
    const train = [...Array(60).keys()];
    const test = [...Array(20).keys()].map((i) => i + 60);
    const p = kernelRidgePredict(K, y, train, test, 0.001);
    expect(
      pearson(
        p,
        test.map((i) => y[i]),
      ),
    ).toBeGreaterThan(0.99);
  });

  it('stratified folds balance the classes', () => {
    const strata = Array.from({ length: 100 }, (_, i) => (i < 20 ? 1 : 0));
    const f = makeFolds(100, 5, 1, strata);
    for (let k = 0; k < 5; k++) expect(f.filter((v, i) => v === k && strata[i] === 1)).toHaveLength(4);
  });

  it('selecting features on all samples inflates the prediction of pure noise', () => {
    let outR = 0;
    let inR = 0;
    for (let seed = 12; seed < 18; seed++) {
      const { randn } = rng(seed);
      const X = Array.from({ length: 60 }, () => Array.from({ length: 400 }, () => randn()));
      const y = Array.from({ length: 60 }, () => randn());
      const idx = [...Array(60).keys()];
      const leaky = selectFeatures(X, y, idx, 10);
      const outside = crossValidate(idx, y, 10, 1, () => linearKernel(X.map((r) => leaky.map((j) => r[j]))));
      const inside = crossValidate(idx, y, 10, 1, (tr) => {
        const s = selectFeatures(X, y, tr, 10);
        return linearKernel(X.map((r) => s.map((j) => r[j])));
      });
      outR += pearson(outside, y) / 6;
      inR += pearson(inside, y) / 6;
    }
    expect(outR).toBeGreaterThan(0.5);
    expect(inR).toBeLessThan(0.2);
  });

  it('residualization removes a covariate from every feature', () => {
    const { randn } = rng(13);
    const c = Array.from({ length: 50 }, () => randn());
    const X = c.map((v) => [v + 0.1 * randn(), -2 * v + randn()]);
    const R = residualizeFeatures(
      X,
      c.map((v) => [v]),
      [...Array(50).keys()],
    );
    expect(
      Math.abs(
        pearson(
          R.map((r) => r[0]),
          c,
        ),
      ),
    ).toBeLessThan(1e-8);
    expect(
      Math.abs(
        pearson(
          R.map((r) => r[1]),
          c,
        ),
      ),
    ).toBeLessThan(1e-8);
  });

  it('split-half metrics and balanced accuracy', () => {
    const { randn } = rng(14);
    const base = Array.from({ length: 10 }, () => Array.from({ length: 50 }, () => randn()));
    const h1 = base.map((r) => r.map((v) => v + 0.3 * randn()));
    const h2 = base.map((r) => r.map((v) => v + 0.3 * randn()));
    const m = splitHalfMetrics(h1, h2);
    expect(m.identified).toBe(10);
    expect(m.reliability).toBeGreaterThan(0.8);
    expect(m.identifiability).toBeGreaterThan(0.7);
    expect(balancedAccuracy([1, 1, -1, -1, 1], [1, 1, -1, -1, -1])).toBeCloseTo((1 + 2 / 3) / 2, 10);
  });
});
