/**
 * Connectivity estimators on all 155 real ds000228 participants, in steps: Pearson (Fisher z), sample partial
 * correlation, Ledoit–Wolf partial correlation and the tangent-space embedding of Ledoit–Wolf covariances, each
 * on the whole run and on its two halves; then split-half reliability, differential identifiability and
 * cross-validated prediction of group (child or adult) and age.
 */
import {
  balancedAccuracy,
  covariance,
  crossValidate,
  fisherZ,
  ledoitWolf,
  linearKernel,
  logEuclideanMean,
  partialFromCov,
  pearson,
  splitHalfMetrics,
  tangentEmbed,
  upper,
  type Mat,
} from '../../../lib/fmri/conn-net';
import type { RealGroup } from '../../../lib/fmri/realgroup';
import { cachedSteps, connectomeSteps, scaledSteps, type Steps } from './NetParts';

export type RealEstimatorId = 'pearson' | 'partial' | 'lw' | 'tangent';
export const REAL_IDS: RealEstimatorId[] = ['pearson', 'partial', 'lw', 'tangent'];

export interface RealEstimatorResult {
  /** Group mean matrix (mean over participants of each estimator's values). */
  mean: Mat;
  /** Mean over participants of the correlation between edges estimated from each half of the run. */
  reliability: number;
  identifiability: number;
  identified: number;
  /** Balanced accuracy of child vs adult, 10-fold kernel ridge, mean of 5 repeats. */
  balancedAccuracy: number;
  /** Correlation between predicted and true age, all participants, mean of 5 repeats. */
  ageR: number;
  /** Same, children only. */
  childAgeR: number;
}

export interface RealEstimators {
  results: Record<RealEstimatorId, RealEstimatorResult>;
  /** Ledoit–Wolf shrinkage of each participant (whole run). */
  shrinkage: number[];
  nVolHalf: number;
}

const halfOf = (x: Float64Array[], h: 0 | 1, cut: number) => x.map((v) => (h ? v.slice(cut) : v.slice(0, cut)));

/** The whole computation for the 24P + WM/CSF model (about 5 s, in small steps). */
export function realEstimatorSteps(g: RealGroup): Steps<RealEstimators> {
  return cachedSteps('realEstimators', function* () {
    const c = yield* scaledSteps(connectomeSteps(g, '24P+2P'), 0, 0.2);
    const n = g.subjects.length;
    const cut = Math.floor(c.series[0][0].length / 2);
    const feats = Object.fromEntries(
      REAL_IDS.map((id) => [id, { full: [] as number[][], h1: [] as number[][], h2: [] as number[][] }]),
    ) as Record<RealEstimatorId, { full: number[][]; h1: number[][]; h2: number[][] }>;
    const covs: { full: Mat[]; h1: Mat[]; h2: Mat[] } = { full: [], h1: [], h2: [] };
    const shrinkage: number[] = [];
    const sums: Record<RealEstimatorId, Mat> = Object.fromEntries(REAL_IDS.map((id) => [id, c.R[0].map((r) => r.map(() => 0))])) as Record<
      RealEstimatorId,
      Mat
    >;
    const addTo = (id: RealEstimatorId, M: Mat) => M.forEach((r, i) => r.forEach((v, j) => (sums[id][i][j] += v / n)));
    for (let s = 0; s < n; s++) {
      const parts = { full: c.series[s], h1: halfOf(c.series[s], 0, cut), h2: halfOf(c.series[s], 1, cut) };
      for (const part of ['full', 'h1', 'h2'] as const) {
        const x = parts[part];
        const S = covariance(x);
        const sd = S.map((r, i) => Math.sqrt(r[i]));
        const R = S.map((r, i) => r.map((v, j) => v / (sd[i] * sd[j])));
        const lw = ledoitWolf(x);
        const P = partialFromCov(S)!;
        const L = partialFromCov(lw.cov)!;
        feats.pearson[part].push(upper(R).map(fisherZ));
        feats.partial[part].push(upper(P));
        feats.lw[part].push(upper(L));
        covs[part].push(lw.cov);
        if (part === 'full') {
          shrinkage.push(lw.shrinkage);
          addTo('pearson', R);
          addTo('partial', P);
          addTo('lw', L);
        }
      }
      yield 0.2 + 0.4 * ((s + 1) / n);
    }
    const ref = logEuclideanMean(covs.full);
    yield 0.65;
    const refHalves = logEuclideanMean([...covs.h1, ...covs.h2]);
    yield 0.7;
    const tf = tangentEmbed(covs.full, ref);
    tf.forEach((M) => addTo('tangent', M));
    feats.tangent.full = tf.map(upper);
    feats.tangent.h1 = tangentEmbed(covs.h1, refHalves).map(upper);
    feats.tangent.h2 = tangentEmbed(covs.h2, refHalves).map(upper);
    yield 0.75;

    const adult = g.subjects.map((s) => (s.group === 'adult' ? 1 : -1));
    const age = g.subjects.map((s) => s.age);
    const all = [...Array(n).keys()];
    const kids = all.filter((i) => adult[i] < 0);
    const results = {} as Record<RealEstimatorId, RealEstimatorResult>;
    for (const [k, id] of REAL_IDS.entries()) {
      const F = feats[id];
      const base = 0.75 + 0.25 * (k / REAL_IDS.length);
      const sh = splitHalfMetrics(F.h1, F.h2);
      yield base + 0.02;
      const K = linearKernel(F.full);
      yield base + 0.03;
      let bacc = 0;
      let ageR = 0;
      for (let rep = 1; rep <= 5; rep++) {
        bacc +=
          balancedAccuracy(
            crossValidate(all, adult, 10, rep, () => K, 1, adult),
            adult,
          ) / 5;
        ageR +=
          pearson(
            crossValidate(all, age, 10, rep, () => K, 1, adult),
            age,
          ) / 5;
        yield base + 0.03 + 0.005 * rep;
      }
      const Kk = kids.map((i) => kids.map((j) => K[i][j]));
      const ageK = kids.map((i) => age[i]);
      const kidPos = kids.map((_, i) => i);
      let childAgeR = 0;
      for (let rep = 1; rep <= 5; rep++)
        childAgeR +=
          pearson(
            crossValidate(kidPos, ageK, 10, rep, () => Kk, 1),
            ageK,
          ) / 5;
      results[id] = {
        mean: sums[id],
        reliability: sh.reliability,
        identifiability: sh.identifiability,
        identified: sh.identified,
        balancedAccuracy: bacc,
        ageR,
        childAgeR,
      };
      yield 0.75 + 0.25 * ((k + 1) / REAL_IDS.length);
    }
    return { results, shrinkage, nVolHalf: cut };
  });
}
