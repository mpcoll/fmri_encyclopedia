import { describe, expect, it } from 'vitest';
import {
  CANONICAL_PEAK,
  adaptedResponse,
  fCritical,
  fSurvival,
  hrfDesign,
  kernelRegressor,
  canonical,
  prepareModels,
  estimate,
  rescorlaWagner,
  roiSimulation,
  tCritical,
  tSurvival,
  truePeak,
} from '../analysis-hrf';

describe('distributions', () => {
  it('matches known t and F critical values', () => {
    expect(tCritical(0.05, 15)).toBeCloseTo(1.753, 3);
    expect(tCritical(0.025, 1e6)).toBeCloseTo(1.96, 2);
    expect(fCritical(0.05, 2, 20)).toBeCloseTo(3.49, 2);
    expect(fSurvival(fCritical(0.001, 12, 200), 12, 200)).toBeCloseTo(0.001, 6);
    expect(tSurvival(0, 10)).toBeCloseTo(0.5, 10);
  });
});

describe('HRF models', () => {
  it('canonical HRF peaks at 5 s with value 1', () => {
    expect(CANONICAL_PEAK).toBeCloseTo(5, 1);
    expect(canonical(CANONICAL_PEAK)).toBeCloseTo(1, 6);
    expect(truePeak(2, 1).time - truePeak(0, 1).time).toBeCloseTo(2, 1);
  });

  it('recovers the amplitude of a canonical response without noise', () => {
    const d = hrfDesign();
    const y = kernelRegressor(d.events, d.tr, d.nScans, canonical).map((v) => 2 * v + 10);
    const pms = prepareModels(d);
    for (const pm of pms) {
      const e = estimate(pm, y, d.tr);
      expect(e.amplitude).toBeGreaterThan(1.8);
      expect(e.amplitude).toBeLessThan(2.2);
    }
  });
});

describe('Rescorla-Wagner', () => {
  it('computes prediction errors and value updates', () => {
    const { V, pe } = rescorlaWagner([1, 1, 0], 0.5, 0);
    expect(V).toEqual([0, 0.5, 0.75]);
    expect(pe).toEqual([1, 0.5, -0.75]);
  });
});

describe('adaptation', () => {
  it('recovers from adaptation as the stimuli differ more, and fatigue recovers more slowly', () => {
    const o = { tuning: 30, strength: 0.6, invariant: 0 };
    const f0 = adaptedResponse(0, { ...o, model: 'fatigue' });
    const f45 = adaptedResponse(45, { ...o, model: 'fatigue' });
    const s45 = adaptedResponse(45, { ...o, model: 'specific' });
    expect(f0).toBeLessThan(f45);
    expect(s45).toBeGreaterThan(f45);
  });
});

describe('ROI selection', () => {
  it('circular selection inflates estimates; independent selection does not', () => {
    const { results } = roiSimulation({ effect: 0, topN: 20, nStudies: 60 });
    const by = Object.fromEntries(results.map((r) => [r.method, r]));
    expect(by.circular.estimate).toBeGreaterThan(0.25);
    expect(Math.abs(by.localizer.estimate)).toBeLessThan(0.08);
    expect(Math.abs(by.anatomical.estimate)).toBeLessThan(0.08);
  });
});
