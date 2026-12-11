import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rng } from '../glm';
import { tfce, twoSampleT } from '../groupstats';
import { buildSurface, decodeMap } from '../realsurface';
import {
  fastTfce,
  gaussianField,
  maxClusterTwoSided,
  neighbourCorrelation,
  runAllMethods,
  sample,
  significantClusters,
  smoothPass,
  sphereRoi,
  tfceTwoSided,
  tThreshold,
  twoSampleKit,
  wilson,
  zQuantile,
} from '../group-cluster';

const dir = 'public/demo-data/real-surface/';
const s = buildSurface(JSON.parse(readFileSync(dir + 'mesh.json', 'utf8')), JSON.parse(readFileSync(dir + 'meta.json', 'utf8')));
const Y = decodeMap(readFileSync(dir + 'isc.bin').buffer as ArrayBuffer, s.meta.scales.isc);
const adults = s.meta.participants.flatMap((p, i) => (p.group === 'adult' ? [i] : []));
const children = s.meta.participants.flatMap((p, i) => (p.group === 'child' ? [i] : []));

describe('cluster-level inference helpers', () => {
  it('fast two-sample t equals the pooled-variance t', () => {
    const kit = twoSampleKit(Y, s.nV, adults.concat(children));
    const t = kit.t(adults);
    const ref = twoSampleT(Y, s.nV, adults, children).t;
    for (let v = 0; v < s.nV; v += 97) expect(t[v]).toBeCloseTo(ref[v], 6);
    expect(kit.df).toBe(153);
  });

  it('union–find TFCE matches the reference implementation on a real t map', () => {
    const t = twoSampleT(Y, s.nV, adults, children).t;
    const a = fastTfce(t, s.mesh.adj, s.mesh.cArea, { steps: 30 });
    const b = tfce(t, s.mesh.adj, s.mesh.cArea, { steps: 30 });
    for (let v = 0; v < s.nV; v++) expect(a[v]).toBeCloseTo(b[v], 6);
    const two = tfceTwoSided(t, s.mesh.adj, s.mesh.cArea, { steps: 30 });
    expect(Math.max(...two)).toBeGreaterThan(0);
    expect(Math.min(...two)).toBeLessThan(0);
  });

  it('clusters: significant vertices lie in clusters larger than the extent threshold', () => {
    const t = twoSampleT(Y, s.nV, adults, children).t;
    const thr = tThreshold(0.001, 153);
    const big = maxClusterTwoSided(t, s.mesh.adj, thr, s.mesh.cArea);
    expect(big).toBeGreaterThan(0);
    const sig = significantClusters(t, s.mesh.adj, thr, s.mesh.cArea, big - 1e-9);
    expect(sig.some((x) => x !== 0)).toBe(true);
    const none = significantClusters(t, s.mesh.adj, thr, s.mesh.cArea, big + 1);
    expect(none.every((x) => x === 0)).toBe(true);
  });

  it('smoothing raises the neighbour correlation of Gaussian fields; quantiles and intervals', () => {
    const { randn } = rng(5);
    const raw = Array.from({ length: 30 }, () => gaussianField(s.nV, s.mesh.adj, 0, randn));
    const sm = Array.from({ length: 30 }, () => gaussianField(s.nV, s.mesh.adj, 4, randn));
    expect(Math.abs(neighbourCorrelation(raw, s.mesh.adj))).toBeLessThan(0.05);
    expect(neighbourCorrelation(sm, s.mesh.adj)).toBeGreaterThan(0.8);
    const once = smoothPass([1, 0, 0], [Int32Array.from([1]), Int32Array.from([0, 2]), Int32Array.from([1])]);
    expect(Array.from(once)).toEqual([0.5, 1 / 3, 0]);
    expect(zQuantile(0.975)).toBeCloseTo(1.96, 2);
    const [lo, hi] = wilson(5, 100);
    expect(lo).toBeLessThan(0.05);
    expect(hi).toBeGreaterThan(0.05);
    expect(sample([1, 2, 3, 4], 2, rng(1).rand)).toHaveLength(2);
  });

  it('spherical regions and the method runner', () => {
    const roi = sphereRoi(s.mesh.mid, s.mesh.cortex, [0, -52, 28], 12);
    expect(roi.length).toBeGreaterThan(10);
    const { rand } = rng(2);
    const res = runAllMethods(Y, s.nV, adults.slice(0, 12), children.slice(0, 12), s.mesh.adj, s.mesh.cArea, 20, rand, 10);
    // Bonferroni is never more lenient than the uncorrected p < .001 threshold here (4663 tests).
    const n = (m: Uint8Array) => m.reduce((a, b) => a + b, 0);
    expect(n(res.sig.bonferroni)).toBeLessThanOrEqual(n(res.sig.uncorrected));
    expect(res.thresholds.c001).toBeGreaterThan(res.thresholds.c01);
  });
});
