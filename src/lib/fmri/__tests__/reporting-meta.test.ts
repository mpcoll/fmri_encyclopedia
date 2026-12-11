import { describe, expect, it } from 'vitest';
import { rng } from '../glm';
import {
  ale,
  aleNullMax,
  buildKernels,
  dice,
  localPeaks,
  modelledActivation,
  normQuantile,
  stouffer,
  tToZ,
  tUpperTail,
} from '../reporting-meta';
import { CHECKLIST, completeness, methodsParagraph, SITE_EXAMPLE } from '../reporting-checklist';

/** Points on a line, 2 mm apart, each with area 4 mm²; neighbours are adjacent points. */
function line(n: number) {
  const xyz = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) xyz[i * 3] = 2 * i;
  const adj = Array.from({ length: n }, (_, i) => Int32Array.from([i - 1, i + 1].filter((j) => j >= 0 && j < n)));
  return { xyz, adj, area: new Float64Array(n).fill(4) };
}

describe('meta-analysis helpers', () => {
  it('converts t to z through matching tail probabilities', () => {
    expect(normQuantile(0.975)).toBeCloseTo(1.959964, 5);
    expect(normQuantile(1e-10)).toBeCloseTo(-6.361341, 4);
    expect(tUpperTail(2.086, 20)).toBeCloseTo(0.025, 4);
    expect(tToZ(2.086, 20)).toBeCloseTo(1.96, 2);
    expect(tToZ(-2.086, 20)).toBeCloseTo(-1.96, 2);
    // Far tail: t = 12 on 18 df stays finite and larger than t's z equivalent on infinite df would suggest less.
    const z = tToZ(12, 18);
    expect(Number.isFinite(z)).toBe(true);
    expect(z).toBeGreaterThan(6);
    expect(z).toBeLessThan(12);
  });

  it('finds separated local maxima above threshold', () => {
    const { xyz, adj } = line(20);
    const stat = Float64Array.from({ length: 20 }, (_, i) => 5 * Math.exp(-((i - 5) ** 2) / 4) + 4 * Math.exp(-((i - 14) ** 2) / 4));
    expect(localPeaks(stat, adj, 3, xyz, 8)).toEqual([5, 14]);
    // Peaks closer than minDist collapse to the larger one.
    expect(localPeaks(stat, adj, 3, xyz, 40)).toEqual([5]);
  });

  it('ALE combines studies as 1 − Π(1 − MA) and the null maximum matches random foci', () => {
    const { xyz, area } = line(40);
    const k = buildKernels(xyz, area, 8);
    const ma = modelledActivation([10, 11], k, 40);
    const single = modelledActivation([10], k, 40);
    // Max, not sum: a second nearby focus raises MA only where it is the larger kernel.
    expect(ma[10]).toBeCloseTo(single[10], 12);
    const a = ale([[10], [10]], k, 40);
    expect(a[10]).toBeCloseTo(1 - (1 - single[10]) ** 2, 12);
    const nul = aleNullMax([1, 1], k, 40, 200, rng(4).rand);
    expect(Math.max(...nul)).toBeLessThanOrEqual(a[10] + 1e-12);
    expect(Math.min(...nul)).toBeGreaterThanOrEqual(single[10] - 1e-12);
  });

  it('Stouffer and Dice', () => {
    const s = stouffer([Float64Array.from([1, 2]), Float64Array.from([1, -2])]);
    expect(s[0]).toBeCloseTo(Math.SQRT2, 12);
    expect(s[1]).toBeCloseTo(0, 12);
    expect(dice([1, 1, 0, 0], [1, 0, 1, 0])).toBeCloseTo(0.5, 12);
    expect(dice([0, 0], [0, 0])).toBe(1);
  });
});

describe('reporting checklist', () => {
  it('drafts methods with placeholders for missing items', () => {
    const empty = methodsParagraph({});
    const text = empty.map((p) => p.text).join(' ');
    expect((text.match(/\[/g) ?? []).length).toBe(CHECKLIST.length);
    const filled = methodsParagraph(SITE_EXAMPLE);
    const t2 = filled.map((p) => p.text).join(' ');
    expect(t2).toContain('fMRIPrep 21.0.2');
    expect((t2.match(/\[/g) ?? []).length).toBe(CHECKLIST.length - Object.keys(SITE_EXAMPLE).length);
    expect(completeness(SITE_EXAMPLE).done).toBe(Object.keys(SITE_EXAMPLE).length);
  });
});
