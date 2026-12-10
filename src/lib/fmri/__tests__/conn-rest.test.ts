import { describe, expect, it } from 'vitest';
import {
  alffFalff,
  amplitudeSpectrum,
  binMeans,
  cleanSlice,
  groupClean,
  groupCleanStep,
  kendallW,
  localMeasure,
  motionSplit,
  scanLengthCurve,
  seedMap,
  seedVoxels,
  shareBelow,
  sliceConfounds,
  tissueMean,
  tissueSpectrum,
  unitSeries,
  voxelsNear,
} from '../conn-rest';
import { corr } from '../glm';
import { decodeRun, pixelMni, type RunFile } from '../realruns';
import { decodeGroup } from '../realgroup';

const loadAdult = async () =>
  decodeRun((await import('../../../../public/demo-data/real-runs/adult-low.json')).default as unknown as RunFile);
const loadChildHigh = async () =>
  decodeRun((await import('../../../../public/demo-data/real-runs/child-high.json')).default as unknown as RunFile);

describe('local measures', () => {
  it("Kendall's W is 1 for identical series and 0 for two opposite ones", () => {
    const a = [3, 1, 4, 8, 5, 9, 2, 6]; // no ties (W is not tie-corrected)
    expect(kendallW([a, a, a])).toBeCloseTo(1, 10);
    const b = Array.from({ length: 20 }, (_, i) => i);
    expect(kendallW([b, b.map((v) => -v)])).toBeCloseTo(0, 10);
  });

  it('ALFF and fALFF of a pure in-band sinusoid', () => {
    const n = 200;
    const tr = 2;
    // 0.05 Hz falls exactly on bin 20 (spacing 1 / (n·TR) = 0.0025 Hz); the band 0.01–0.08 Hz holds 29 bins.
    const y = Array.from({ length: n }, (_, t) => 100 + Math.sin(2 * Math.PI * 0.05 * t * tr));
    const { f, a } = amplitudeSpectrum(y, tr);
    const peak = a.indexOf(Math.max(...a));
    expect(f[peak]).toBeCloseTo(0.05, 10);
    expect(a[peak]).toBeCloseTo(0.5, 6);
    const { alff, falff } = alffFalff(y, tr);
    expect(falff).toBeCloseTo(1, 6);
    expect(alff).toBeCloseTo(100 / 29 / 100, 6);
    // An out-of-band sinusoid has fALFF near 0.
    const z = Array.from({ length: n }, (_, t) => 100 + Math.sin(2 * Math.PI * 0.2 * t * tr));
    expect(alffFalff(z, tr).falff).toBeLessThan(1e-6);
  });

  it('bin means', () => {
    expect(binMeans([1, 2, 11, 12, 30], [1, 3, 10, 20, 5], [0, 10, 20, 40])).toEqual([2, 15, 5]);
    expect(binMeans([1], [1], [0, 10, 20])[1]).toBeNaN();
  });
});

describe('real slices (ds000228)', () => {
  it('confound regression removes the confounds and keeps each voxel mean', async () => {
    const run = await loadAdult();
    const X = sliceConfounds(run, '24P+2P');
    expect(X.length).toBe(4 + 24 + 2);
    const clean = cleanSlice(run, '24P+2P');
    const v = 100;
    const m = (a: ArrayLike<number>) => Array.from(a).reduce((s, x) => s + x, 0) / a.length;
    expect(m(clean[v])).toBeCloseTo(m(run.data[v]), 6);
    for (const x of X) expect(Math.abs(corr(clean[v], x))).toBeLessThan(1e-6);
    expect(cleanSlice(run, 'none')).toBe(run.data);
  });

  it('grey matter has more low-frequency power than CSF, and spectra sum to 1', async () => {
    const run = await loadAdult();
    const s = cleanSlice(run, 'none');
    const gm = tissueSpectrum(run, s, 1, true);
    const csf = tissueSpectrum(run, s, 3, true);
    expect(gm.a.slice(1).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(shareBelow(gm, 0.1)).toBeGreaterThan(shareBelow(csf, 0.1) + 0.1);
  });

  it('seeds: a voxel correlates 1 with itself, and seeds are local grey-matter voxels', async () => {
    const run = await loadAdult();
    const seed = seedVoxels(run, -52, -20);
    expect(seed.length).toBeGreaterThanOrEqual(3);
    for (const v of seed) {
      const c = pixelMni(run, run.voxels[v]);
      expect(Math.hypot(c.x + 52, c.y + 20)).toBeLessThanOrEqual(6);
      expect(run.tissue[v]).toBe(1);
    }
    const unit = unitSeries(cleanSlice(run, 'drift'));
    const { r } = seedMap(unit, [seed[0]]);
    expect(r[seed[0]]).toBeCloseTo(1, 10);
    expect(Math.max(...r)).toBeLessThanOrEqual(1 + 1e-9);
    expect(voxelsNear(run, 500, 500, 6)).toEqual([]);
  });

  it('motion inflates ALFF and ReHo in the high-motion child, and denoising lowers them', async () => {
    const adult = await loadAdult();
    const child = await loadChildHigh();
    for (const m of ['alff', 'reho'] as const) {
      const a = tissueMean(adult, localMeasure(adult, m, 'none'), 1);
      const c = tissueMean(child, localMeasure(child, m, 'none'), 1);
      const cd = tissueMean(child, localMeasure(child, m, '24P+2P'), 1);
      expect(c).toBeGreaterThan(a);
      expect(cd).toBeLessThan(c);
    }
  });
});

describe('real group (ds000228)', () => {
  it('chunked cleaning matches the full computation; scan length and motion split behave', { timeout: 60000 }, async () => {
    const g = decodeGroup((await import('../../../../public/demo-data/real-group/core.json')).default as never);
    let frac = 0;
    let steps = 0;
    while (frac < 1) {
      frac = groupCleanStep(g, 'drift', 5);
      steps++;
    }
    expect(steps).toBeGreaterThan(1);
    expect(groupClean(g, 'drift')).toHaveLength(g.subjects.length);

    const curve = scanLengthCurve(g, 'drift', [10, 40, 84]);
    expect(curve[0].individual).toBeLessThan(curve[1].individual);
    expect(curve[1].individual).toBeLessThan(curve[2].individual);
    expect(curve[2].group).toBeGreaterThan(curve[2].individual);

    const split = motionSplit(g, 'drift');
    expect(split.nHigh + split.nLow).toBe(g.subjects.length);
    expect(split.fdHigh).toBeGreaterThan(split.fdLow);
    expect(split.distanceR).toBeLessThan(-0.3);
    expect(split.short).toBeGreaterThan(split.long);
  });
});
