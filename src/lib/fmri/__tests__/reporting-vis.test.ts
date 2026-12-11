import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { colormaps } from '../../dsp/colormaps';
import { twoSampleT } from '../groupstats';
import { buildSurface, decodeMap, rowsWhere } from '../realsurface';
import {
  activationBayesFactor,
  composition,
  dualAlpha,
  flatShare,
  isoSegments,
  jet,
  lightness,
  lightnessProfile,
  mniToTal,
  peakPosition,
  peakTable,
  reversePosterior,
  turningPoints,
} from '../reporting-vis';

describe('colour maps and lightness', () => {
  it('computes CIE L* for reference colours', () => {
    expect(lightness(0, 0, 0)).toBeCloseTo(0, 5);
    expect(lightness(255, 255, 255)).toBeCloseTo(100, 3);
    expect(lightness(119, 119, 119)).toBeCloseTo(50, 0);
    // Pure yellow is much lighter than pure blue.
    expect(lightness(255, 255, 0)).toBeGreaterThan(90);
    expect(lightness(0, 0, 255)).toBeLessThan(35);
  });

  it('jet goes up and down in lightness, peaking off-centre with a flat band; viridis and gray rise steadily', () => {
    const pj = lightnessProfile(jet);
    expect(turningPoints(pj, 2)).toBe(1);
    expect(peakPosition(pj)).toBeGreaterThan(0.55);
    expect(peakPosition(pj)).toBeLessThan(0.7);
    expect(flatShare(pj)).toBeGreaterThan(0.1);
    expect(flatShare(lightnessProfile(colormaps.viridis))).toBeLessThan(0.08);
    expect(Math.abs(peakPosition(lightnessProfile(colormaps.rdbu)) - 0.5)).toBeLessThan(0.05);
    expect(turningPoints(lightnessProfile(colormaps.viridis), 2)).toBe(0);
    expect(turningPoints(lightnessProfile(colormaps.gray), 2)).toBe(0);
    // A diverging map is dark at both ends and light in the middle: one turning point.
    expect(turningPoints(lightnessProfile(colormaps.rdbu), 2)).toBe(1);
  });
});

describe('dual coding and iso-lines', () => {
  it('maps sub-threshold values to partial opacity', () => {
    expect(dualAlpha(3.2, 3.2)).toBe(1);
    expect(dualAlpha(-1.6, 3.2)).toBeCloseTo(0.5, 10);
    expect(dualAlpha(0, 3.2, 0.1)).toBeCloseTo(0.1, 10);
    expect(dualAlpha(NaN, 3)).toBe(0);
  });

  it('finds the crossing points on the edges of a straddling triangle', () => {
    const faces = [0, 1, 2, 1, 3, 2];
    const vals = [0, 4, 0, 4];
    const seg = isoSegments(faces, (v) => vals[v], 2);
    expect(seg).toHaveLength(2);
    // First face: edge 0–1 crosses halfway; edge 1–2 crosses halfway from 1 to 2.
    expect(seg[0]).toEqual([0, 1, 0.5, 1, 2, 0.5]);
  });
});

describe('coordinates and reverse inference', () => {
  it('icbm2tal shrinks and tilts MNI coordinates', () => {
    const [x, y, z] = mniToTal([0, 0, 0]);
    expect([x, y, z].map((v) => Math.round(v * 100) / 100)).toEqual([-1.04, -1.39, 3.65]);
    const front = mniToTal([0, 70, 0]);
    expect(front[1]).toBeLessThan(70);
    expect(front[2]).toBeGreaterThan(5);
  });

  it('applies Bayes rule', () => {
    expect(reversePosterior(0.8, 0.2, 0.5)).toBeCloseTo(0.8, 10);
    expect(reversePosterior(0.8, 0.8, 0.5)).toBeCloseTo(0.5, 10);
    expect(reversePosterior(0.8, 0.2, 0.1)).toBeCloseTo(0.08 / (0.08 + 0.18), 10);
    expect(activationBayesFactor(0.8, 0.2)).toBeCloseTo(4, 10);
  });

  it('builds a peak table with labels from the real adults-vs-children map', () => {
    const dir = 'public/demo-data/real-surface/';
    const s = buildSurface(JSON.parse(readFileSync(dir + 'mesh.json', 'utf8')), JSON.parse(readFileSync(dir + 'meta.json', 'utf8')));
    const Y = decodeMap(readFileSync(dir + 'isc.bin').buffer as ArrayBuffer, s.meta.scales.isc);
    const a = rowsWhere(s, (p) => p.group === 'adult');
    const c = rowsWhere(s, (p) => p.group === 'child');
    const { t } = twoSampleT(Y, s.nV, a, c);
    const rows = peakTable(s, t, 3.5, 6);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].areaMm2).toBeGreaterThanOrEqual(rows[rows.length - 1].areaMm2);
    for (const r of rows) {
      expect(Math.abs(r.peak)).toBeGreaterThan(3.5);
      expect(r.region).toMatch(/^[LR] /);
      expect(r.vertices).toContain(r.peakVertex);
    }
    const comp = composition(rows[0].vertices, (v) => String(v % 2));
    expect(comp.reduce((x, y) => x + y.share, 0)).toBeCloseTo(1, 10);
  });
});
