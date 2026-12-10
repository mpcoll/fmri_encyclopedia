import { describe, expect, it } from 'vitest';
import { corr } from '../glm';
import {
  betaSeriesTest,
  boxcar,
  compareDirections,
  convolve,
  dcmNeural,
  granger,
  grangerMatrix,
  hrfKernel,
  makeDeconvolver,
  ppiTest,
  residualCorrTest,
  sampleEvery,
  scenarioDesign,
  simulateCoupling,
  simulateDcm,
  simulateDirected,
  taskDesign,
  trialBetas,
} from '../conn-task';

describe('task designs', () => {
  it('builds blocked and event-related designs with both conditions', () => {
    for (const kind of ['blocks', 'slow', 'fast'] as const) {
      const d = taskDesign(kind, 3);
      const nA = d.events.filter((e) => e.cond === 0).length;
      const nB = d.events.filter((e) => e.cond === 1).length;
      expect(nA).toBeGreaterThan(4);
      expect(Math.abs(nA - nB)).toBeLessThanOrEqual(1);
      const last = d.events[d.events.length - 1];
      expect(last.onset + last.duration).toBeLessThanOrEqual(d.nScans * d.tr);
    }
    expect(taskDesign('fast', 3).events.length).toBeGreaterThan(2 * taskDesign('slow', 3).events.length);
  });
  it('uses a unit-sum HRF kernel', () => {
    const k = hrfKernel(0.25);
    expect(k.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });
});

describe('deconvolution for PPI', () => {
  it('recovers the neural signal from noise-free BOLD', () => {
    const d = taskDesign('slow', 5);
    const run = simulateCoupling(d, { noise: 0, seed: 2 });
    const dec = makeDeconvolver(d.nScans, d.tr, d.sub);
    const est = dec(run.seed);
    // Compare on a TR-averaged grid (detail finer than the TR is not recoverable).
    const avg = (x: ArrayLike<number>) =>
      Float64Array.from({ length: d.nScans }, (_, i) => {
        let s = 0;
        for (let k = 0; k < d.sub; k++) s += x[i * d.sub + k];
        return s / d.sub;
      });
    expect(corr(avg(est), avg(run.seedNeural))).toBeGreaterThan(0.85);
    // The reconvolved estimate predicts the BOLD it came from.
    expect(corr(dec.predict(run.seed), run.seed)).toBeGreaterThan(0.95);
  });
});

describe('psychophysiological interaction', () => {
  const d = scenarioDesign('blocks');
  const dec = makeDeconvolver(d.nScans, d.tr, d.sub);
  it('detects a large coupling increase in condition A', () => {
    const run = simulateCoupling(d, { dc: 1.5, seed: 4 });
    for (const m of ['ppi', 'gppi'] as const) {
      const r = ppiTest(run, m, dec);
      expect(r.t).toBeGreaterThan(3);
    }
  });
  it('keeps gPPI near the nominal false-alarm rate without a coupling change', () => {
    let fa = 0;
    const n = 40;
    for (let i = 0; i < n; i++) if (ppiTest(simulateCoupling(d, { dc: 0, seed: 900 + i }), 'gppi', dec).p < 0.05) fa++;
    expect(fa / n).toBeLessThan(0.15);
  });
  it('inflates false alarms when the task regressor is left out and the target responds differently to A and B', () => {
    let full = 0;
    let noTask = 0;
    const n = 40;
    for (let i = 0; i < n; i++) {
      const run = simulateCoupling(d, { dc: 0, targetEvoked: [1, 0], seed: 900 + i });
      if (ppiTest(run, 'gppi', dec).p < 0.05) full++;
      if (ppiTest(run, 'ppiNoTask', dec).p < 0.05) noTask++;
    }
    expect(noTask).toBeGreaterThan(full + 4);
  });
});

describe('beta series and residual correlation', () => {
  it('estimates trial betas that track the seed amplitudes in a slow design', () => {
    const d = taskDesign('slow', 8);
    const run = simulateCoupling(d, { noise: 0.1, fluct: 0.1, seed: 3 });
    const b = trialBetas(run.seed, d, 'lss');
    expect(corr(b, run.trialAmp)).toBeGreaterThan(0.8);
  });
  it('shows a higher beta-series correlation in condition A when coupling increases', () => {
    const d = scenarioDesign('slow');
    const r = betaSeriesTest(simulateCoupling(d, { dc: 2, noise: 0.2, seed: 6 }), 'lss');
    expect(r.rA).toBeGreaterThan(r.rB);
    expect(r.z).toBeGreaterThan(0);
  });
  it('returns finite statistics for residual correlation', () => {
    const r = residualCorrTest(simulateCoupling(scenarioDesign('blocks'), { seed: 2 }));
    expect(Number.isFinite(r.z)).toBe(true);
    expect(r.nA).toBeGreaterThan(20);
  });
});

describe('Granger causality', () => {
  it('matches the closed-form all-pairs version', () => {
    const { a, b } = simulateDirected({ tr: 2, lag: 0.5, strength: 0.5, shiftB: 0, seed: 4 });
    const c = simulateDirected({ tr: 2, lag: 0.5, strength: 0, shiftB: 0, seed: 5 }).a;
    const g = granger(a, b, 1);
    const M = grangerMatrix([a, b, c]);
    expect(M.p[0 * 3 + 1]).toBeCloseTo(g.pAB, 6);
    expect(M.p[1 * 3 + 0]).toBeCloseTo(g.pBA, 6);
    expect(M.lr[1] - M.lr[3]).toBeCloseTo(g.index, 6);
  });
  it('points A → B with equal HRFs and a 0.5-s neural lag, and reverses when B’s HRF is 1 s earlier', () => {
    let fwd = 0;
    let rev = 0;
    for (let i = 0; i < 10; i++) {
      fwd += granger(...ab(simulateDirected({ tr: 2, lag: 0.5, strength: 0.5, shiftB: 0, seed: 20 + i })), 1).index;
      rev += granger(...ab(simulateDirected({ tr: 2, lag: 0.5, strength: 0.5, shiftB: -1, seed: 20 + i })), 1).index;
    }
    expect(fwd).toBeGreaterThan(0);
    expect(rev).toBeLessThan(0);
  });
});
const ab = (x: { a: Float64Array; b: Float64Array }) => [x.a, x.b] as const;

describe('DCM-style model comparison', () => {
  const d = taskDesign('slow', 11);
  it('smooths the downstream region in the forward model', () => {
    const x = dcmNeural(d, 'f');
    const ac = (v: Float64Array) => corr(v.slice(1), v.slice(0, -1));
    expect(ac(x.b)).toBeGreaterThan(ac(x.a));
  });
  it('prefers the true model with matched HRFs and the wrong one when B’s HRF is 1 s earlier and assumed canonical', () => {
    const y = simulateDcm(d, { dir: 'f', noise: 0.5, seed: 3 });
    expect(compareDirections(d, y, false).logBF).toBeGreaterThan(3);
    const yShift = simulateDcm(d, { dir: 'f', noise: 0.5, shiftB: -1, seed: 3 });
    expect(compareDirections(d, yShift, false).logBF).toBeLessThan(0);
  });
  it('reduces the HRF bias when each region’s delay is estimated', () => {
    const yShift = simulateDcm(d, { dir: 'f', noise: 0.5, shiftB: -1, seed: 3 });
    const c = compareDirections(d, yShift, true);
    expect(c.logBF).toBeGreaterThan(0);
    expect(c.forward.delayB).toBeLessThan(0);
  });
});

describe('helpers', () => {
  it('convolves causally', () => {
    const y = convolve([1, 0, 0, 0], [0.5, 0.25]);
    expect(Array.from(y)).toEqual([0.5, 0.25, 0, 0]);
    expect(Array.from(sampleEvery([0, 1, 2, 3, 4, 5], 2, 3))).toEqual([0, 2, 4]);
    expect(boxcar(taskDesign('slow', 1), -1).some((v) => v > 0)).toBe(true);
  });
});
