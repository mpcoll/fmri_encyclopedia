import { describe, expect, it } from 'vitest';
import {
  alignmentSim, binomialThreshold, discOffsets, iscData, kendallTauA, looIsc, modelRdms, pairwiseIsc,
  procrustes, rsaEvaluate, rsaGroup, searchlight, searchlightScene,
} from '../analysis-rep';

describe('analysis-rep', () => {
  it("Kendall's tau-a counts ties as zero", () => {
    expect(kendallTauA([1, 2, 3, 4], [10, 20, 30, 40])).toBeCloseTo(1);
    expect(kendallTauA([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1);
    // A model with ties cannot reach 1 against untied data.
    expect(kendallTauA([0, 0, 1, 1], [1, 2, 3, 4])).toBeCloseTo(4 / 6);
  });

  it('binomial threshold matches the 0.1 % tail for 48 trials', () => {
    expect(binomialThreshold(48, 0.5, 0.001)).toBe(36);
    expect(discOffsets(2)).toHaveLength(13);
  });

  it('a single informative voxel makes a searchlight-sized blob', () => {
    const sc = searchlightScene();
    const { acc, nTest } = searchlight(sc.diff, { radius: 2, trials: 4 });
    const thr = binomialThreshold(nTest, 0.5, 0.001) / nTest;
    const single = sc.regions.find((r) => r.key === 'single')!.cells[0];
    const n = 32;
    let sig = 0;
    for (let i = 0; i < acc.length; i++) {
      const d = Math.hypot((i % n) - (single % n), Math.floor(i / n) - Math.floor(single / n));
      if (d <= 2.5 && acc[i] >= thr) sig++;
    }
    expect(sig).toBeGreaterThanOrEqual(11);
  });

  it('cross-validated distances are unbiased without signal; Euclidean distances are not', () => {
    const models = modelRdms();
    const cv = rsaEvaluate(rsaGroup({ region: 'ventral', noise: 2, distance: 'crossnobis', signal: false }), models).groupRdm;
    const eu = rsaEvaluate(rsaGroup({ region: 'ventral', noise: 2, distance: 'euclidean', signal: false }), models).groupRdm;
    const m = (a: Float64Array) => a.reduce((s, v) => s + v, 0) / a.length;
    expect(Math.abs(m(cv))).toBeLessThan(0.15);
    expect(m(eu)).toBeGreaterThan(1.5);
  });

  it('the hierarchical model wins in ventral cortex and stays within reach of the noise ceiling', () => {
    const ev = rsaEvaluate(rsaGroup({ region: 'ventral', noise: 1.5, distance: 'crossnobis' }), modelRdms());
    expect(ev.fits.hierarchy.mean).toBeGreaterThan(ev.fits.animacy.mean);
    expect(ev.fits.hierarchy.mean).toBeLessThan(ev.ceiling.upper);
  });

  it('Procrustes recovers a known rotation', () => {
    const th = 0.7;
    const R = [[Math.cos(th), -Math.sin(th)], [Math.sin(th), Math.cos(th)]];
    const src = [[1, 0, 2, -1, 0.5], [0, 1, -1, 2, 1.5]];
    const tgt = R.map((row) => src[0].map((_, t) => row[0] * src[0][t] + row[1] * src[1][t]));
    const est = procrustes(src, tgt);
    est.forEach((row, i) => row.forEach((v, j) => expect(v).toBeCloseTo(R[i][j], 6)));
  });

  it('ISC follows the temporal receptive window, and leave-one-out exceeds pairwise', () => {
    const words = iscData({ level: 0 });
    const intact = iscData({ level: 3 });
    expect(looIsc(intact[3])).toBeGreaterThan(looIsc(words[3]) + 0.3);
    expect(looIsc(intact[0])).toBeGreaterThan(pairwiseIsc(intact[0]));
  });

  it('hyperalignment rescues between-subject classification with idiosyncratic topographies', () => {
    const a = alignmentSim({ idio: 1, movieT: 200 });
    expect(a.bscHyper).toBeGreaterThan(a.bscAnat + 0.4);
  });
});
