import { describe, expect, it } from 'vitest';
import { simulateBalloon } from '../balloon';
import real from '../../../data/dcm-attention.json';
import {
  BLOCK_STARTS,
  posteriorCorr,
  realAttentionData,
  spmScale,
  DCM_DF,
  DCM_MODELS,
  DCM_SCANS,
  DCM_SUB,
  DCM_TR,
  attentionDesign,
  digamma,
  exceedance,
  familyProbs,
  ffxBms,
  fitDcm,
  modelById,
  dcmDesign,
  modelParams,
  removeConfounds,
  rfxBms,
  runSession,
  scoreSession,
  simulateDcmBold,
  simulateSession,
  trueTheta,
} from '../dcm';

describe('attention-to-motion design', () => {
  const d = attentionDesign();
  it('has 360 scans with 20 visual blocks of 10 scans', () => {
    expect(d.n).toBe(DCM_SCANS);
    expect(d.tr).toBe(DCM_TR);
    const sum = (x: Float64Array) => x.reduce((a, b) => a + b, 0);
    expect(sum(d.photic)).toBe(200);
    expect(sum(d.motion)).toBe(160);
    expect(sum(d.attention)).toBe(80);
    expect(d.blocks.length).toBe(20);
  });
  it('follows the session structure F A F N F A F N S, with A and N swapped in sessions 3 and 4', () => {
    for (let s = 0; s < 4; s++) {
      const o = 90 * s;
      const order = d.blocks.filter((b) => b.start >= o && b.start < o + 90).map((b) => b.kind);
      expect(order).toEqual(s < 2 ? ['A', 'N', 'A', 'N', 'S'] : ['N', 'A', 'N', 'A', 'S']);
    }
    expect(BLOCK_STARTS.S).toEqual([80, 170, 260, 350]);
  });
});

describe('DCM forward model', () => {
  const d = attentionDesign();
  it('uses the balloon model of balloon.ts on each region', () => {
    for (const m of [modelById('fwd'), modelById('gate')]) {
      const sim = simulateDcmBold(m, trueTheta(m), d, true);
      for (let r = 0; r < 3; r++) {
        const ref = simulateBalloon(sim.neural![r], DCM_TR / DCM_SUB).bold;
        for (let t = 0; t < d.n; t += 7) expect(sim.bold[r][t]).toBeCloseTo(ref[t * DCM_SUB + DCM_SUB / 2], 10);
      }
    }
  });
  it('responds to motion in V5 and to attention more in the attention models than without modulation', () => {
    const mean = (x: Float64Array, kind: 'S' | 'N' | 'A') => {
      const v: number[] = [];
      for (const b of d.blocks) if (b.kind === kind) for (let i = b.start + 4; i < b.start + 10; i++) v.push(x[i]);
      return v.reduce((a, c) => a + c, 0) / v.length;
    };
    const v5 = (id: 'fwd' | 'none') => simulateDcmBold(modelById(id), trueTheta(modelById(id)), d).bold[1];
    expect(mean(v5('none'), 'N')).toBeGreaterThan(mean(v5('none'), 'S') + 0.5);
    const gain = (id: 'fwd' | 'none') => mean(v5(id), 'A') - mean(v5(id), 'N');
    expect(gain('fwd')).toBeGreaterThan(2 * gain('none'));
  });
  it('removes the mean and slow drifts', () => {
    const y = Float64Array.from({ length: DCM_SCANS }, (_, i) => 5 + Math.cos((Math.PI * (i + 0.5)) / DCM_SCANS));
    const r = removeConfounds(y);
    expect(Math.max(...r.map(Math.abs))).toBeLessThan(1e-9);
    expect(DCM_DF).toBe(DCM_SCANS - 19);
  });
});

describe('DCM inversion', () => {
  it('recovers the parameters of the true model from clean data', () => {
    const m = modelById('fwd');
    const s = simulateSession({ truth: 'fwd', noise: 0.05, seed: 3 });
    const f = fitDcm(m, s.y);
    const truth = trueTheta(m);
    modelParams(m).forEach((p, k) => expect(Math.abs(f.theta[k] - truth[k]), p.key).toBeLessThan(0.05));
    expect(f.F).toBeCloseTo(f.accuracy - f.complexity, 8);
    expect(f.complexity).toBeGreaterThan(0);
  });
  it('gives the true model the highest evidence at low noise', () => {
    for (const truth of ['fwd', 'bwd', 'gate'] as const) {
      const r = runSession({ truth, noise: 0.1, seed: 9 });
      const sc = scoreSession(truth, r.F);
      expect(sc.win, truth).toBe(true);
      expect(sc.routeLogBF, truth).toBeGreaterThan(3);
      const fam = familyProbs(DCM_MODELS, r.F);
      expect(fam.forward + fam.backward + fam.both).toBeCloseTo(1, 10);
    }
  });
});

describe('group Bayesian model selection', () => {
  it('digamma matches known values', () => {
    expect(digamma(1)).toBeCloseTo(-0.5772156649, 9);
    expect(digamma(0.5)).toBeCloseTo(-1.963510026, 9);
    expect(digamma(10)).toBeCloseTo(2.2517525891, 9);
  });
  it('random effects count participants, fixed effects sum evidence', () => {
    // Eight participants mildly favour model 1, one participant favours model 2 enormously.
    const lme = [...Array.from({ length: 8 }, () => [2, 0]), [0, 50]];
    const ffx = ffxBms(lme);
    expect(ffx.sumF[0] - ffx.sumF[1]).toBe(-34);
    expect(ffx.post[1]).toBeGreaterThan(0.999);
    const rfx = rfxBms(lme);
    expect(rfx.r[0]).toBeGreaterThan(0.7);
    expect(rfx.xp[0]).toBeGreaterThan(0.95);
    expect(rfx.alpha[0] + rfx.alpha[1]).toBeCloseTo(2 + lme.length, 8);
    expect(rfx.pxp[0]).toBeLessThan(rfx.xp[0]);
  });
  it('omnibus risk is high without evidence and low with consistent evidence', () => {
    expect(rfxBms(Array.from({ length: 10 }, () => [0, 0])).bor).toBeGreaterThan(0.5);
    expect(rfxBms(Array.from({ length: 20 }, () => [5, 0])).bor).toBeLessThan(0.01);
  });
  it('exceedance probabilities: Monte Carlo agrees with the exact two-model value', () => {
    const exact = exceedance([6, 3])[0];
    const k3 = exceedance([6, 3, 1e-6], 40000, 2)[0];
    expect(Math.abs(exact - k3)).toBeLessThan(0.01);
  });
});

describe('real attention data', () => {
  it('holds three regions of 360 scans, defined as in the SPM manual', () => {
    expect(real.scans).toBe(360);
    expect(real.tr).toBe(3.22);
    expect(real.regions.map((r) => r.name)).toEqual(['V1', 'V5', 'SPC']);
    expect(real.regions.map((r) => r.contrast)).toEqual(['Photic', 'Motion', 'Attention']);
    for (const r of real.regions) {
      expect(Math.hypot(...r.peak.map((v, k) => v - r.centre[k]))).toBeLessThanOrEqual(8);
      expect(r.tPeak).toBeGreaterThan(real.tThreshold);
      expect(r.voxels).toBeGreaterThan(5);
    }
    for (const y of real.y) {
      expect(y).toHaveLength(360);
      expect(y.every(Number.isFinite)).toBe(true);
    }
  });

  it('is rescaled as SPM does: one factor for all regions, range at most 4', () => {
    const y = realAttentionData(real.y);
    const all = y.flatMap((r) => Array.from(r));
    expect(Math.max(...all) - Math.min(...all)).toBeCloseTo(4, 6);
    expect(y[1][17] / real.y[1][17]).toBeCloseTo(spmScale(real.y), 12);
    expect(spmScale([[0, 1, 2]])).toBe(1); // already within range: unchanged
  });

  it('gives a posterior correlation of 1 for a parameter with itself', () => {
    const f = fitDcm(modelById('fwd'), realAttentionData(real.y), { maxIter: 3 });
    expect(posteriorCorr(f, 'ba21', 'ba21')).toBeCloseTo(1, 10);
    expect(Math.abs(posteriorCorr(f, 'ba21', 'a21'))).toBeLessThanOrEqual(1);
  });
});

describe('estimated haemodynamics (SPM12)', () => {
  const m = modelById('fwd');
  const d = dcmDesign();
  const base = modelParams(m).length;

  it('adds three transit times, a decay and ε with prior variance 1/256', () => {
    const defs = modelParams(m, 'estimated');
    expect(defs.length).toBe(base + 5);
    expect(defs.slice(base).map((p) => p.key)).toEqual(['tt1', 'tt2', 'tt3', 'decay', 'eps']);
    for (const p of defs.slice(base)) expect(p.priorVar).toBe(1 / 256);
  });

  it('equals SPM12 haemodynamics at their prior means when the log factors are 0', () => {
    const th = Array.from(trueTheta(m));
    const a = simulateDcmBold(m, th, d, false, 'spm').bold;
    const b = simulateDcmBold(m, [...th, 0, 0, 0, 0, 0], d, false, 'estimated').bold;
    for (let r = 0; r < 3; r++) expect(Array.from(b[r])).toEqual(Array.from(a[r]));
  });

  it('slows the rise of a region with a longer transit time', () => {
    const th = Array.from(trueTheta(m));
    const ref = simulateDcmBold(m, [...th, 0, 0, 0, 0, 0], d, false, 'estimated').bold;
    const slow = simulateDcmBold(m, [...th, 0.5, 0, 0, 0, 0], d, false, 'estimated').bold;
    const onset = 10; // first photic block
    const rise = (y: Float64Array) => y[onset + 1] - y[onset];
    expect(rise(slow[0])).toBeLessThan(rise(ref[0]));
    // Only the haemodynamics of V1 change: the neural states, and hence the other regions' BOLD, do not.
    for (const r of [1, 2]) expect(Array.from(slow[r])).toEqual(Array.from(ref[r]));
  });
});
