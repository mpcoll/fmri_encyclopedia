import { describe, expect, it } from 'vitest';
import { AROMA, aromaDecision, expand24, highFreqContent, icaClean, icaScene, symEig, taskT } from '../denoise';

describe('denoise helpers', () => {
  it('symEig recovers eigenvalues of a symmetric matrix', () => {
    const { values, vectors } = symEig([
      [2, 1],
      [1, 2],
    ]);
    expect(values[0]).toBeCloseTo(3, 8);
    expect(values[1]).toBeCloseTo(1, 8);
    expect(Math.abs(vectors[0][0])).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('high-frequency content is low for slow and high for fast series', () => {
    const tr = 2;
    const slow = Array.from({ length: 200 }, (_, t) => Math.sin(2 * Math.PI * 0.02 * t * tr));
    const fast = Array.from({ length: 200 }, (_, t) => Math.sin(2 * Math.PI * 0.22 * t * tr));
    expect(highFreqContent(slow, tr)).toBeLessThan(0.1);
    expect(highFreqContent(fast, tr)).toBeGreaterThan(AROMA.hfc);
  });

  it('expand24 gives four columns per parameter', () => {
    expect(expand24([[0, 1, 3], [0, 0, 1]]).length).toBe(8);
  });

  it('AROMA rules flag CSF, high-frequency and edge-motion components', () => {
    expect(aromaDecision({ maxRP: 0.1, edge: 0.2, csf: 0.5, hfc: 0.1 }).noise).toBe(true);
    expect(aromaDecision({ maxRP: 0.1, edge: 0.2, csf: 0.0, hfc: 0.5 }).noise).toBe(true);
    expect(aromaDecision({ maxRP: 0.9, edge: 0.9, csf: 0.0, hfc: 0.1 }).noise).toBe(true);
    expect(aromaDecision({ maxRP: 0.2, edge: 0.3, csf: 0.0, hfc: 0.1 }).noise).toBe(false);
  });

  it('non-aggressive removal keeps task signal shared with a motion component', () => {
    const scene = icaScene({ taskMotion: 0.4 });
    const noise = scene.comps.map((c) => c.aromaNoise);
    const raw = taskT(icaClean(scene, noise, 'none'), scene.taskReg, scene.tr);
    const nonagg = taskT(icaClean(scene, noise, 'nonaggressive'), scene.taskReg, scene.tr);
    const agg = taskT(icaClean(scene, noise, 'aggressive'), scene.taskReg, scene.tr);
    expect(nonagg).toBeGreaterThan(raw);
    expect(nonagg).toBeGreaterThan(agg);
  });
});
