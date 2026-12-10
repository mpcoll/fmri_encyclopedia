import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rng } from '../glm';
import {
  fdrAdjust,
  fdrThreshold,
  findClusters,
  groupGlm,
  maxOf,
  oneSampleT,
  permP,
  quantile,
  signFlipNull,
  tfce,
  tToP,
  twoSampleT,
  type Adjacency,
} from '../groupstats';
import { buildSurface, decodeMap, rowsWhere, vertexNetwork } from '../realsurface';

/** A path graph 0–1–2–…–(n−1). */
const path = (n: number): Adjacency => Array.from({ length: n }, (_, i) => Int32Array.from([i - 1, i + 1].filter((j) => j >= 0 && j < n)));

describe('group statistics', () => {
  it('one-sample t and the GLM with an intercept agree; two-sample t equals a group-dummy GLM', () => {
    const { randn } = rng(3);
    const n = 30;
    const nV = 5;
    const Y = Float64Array.from({ length: n * nV }, (_, k) => randn() + (k % nV) * 0.3);
    const rows = Array.from({ length: n }, (_, i) => i);
    const a = oneSampleT(Y, nV, rows);
    const g = groupGlm(
      Y,
      nV,
      rows,
      rows.map(() => [1]),
      [1],
    );
    for (let v = 0; v < nV; v++) expect(g.t[v]).toBeCloseTo(a.t[v], 8);
    const ga = rows.slice(0, 12);
    const gb = rows.slice(12);
    const ts = twoSampleT(Y, nV, ga, gb);
    const g2 = groupGlm(
      Y,
      nV,
      rows,
      rows.map((i) => [1, i < 12 ? 1 : 0]),
      [0, 1],
    );
    for (let v = 0; v < nV; v++) expect(g2.t[v]).toBeCloseTo(ts.t[v], 8);
    expect(ts.df).toBe(28);
    expect(tToP(2.048, 28)).toBeCloseTo(0.05, 3);
  });

  it('sign-flip null of the maximum t keeps the family-wise error rate near 5% under the null', () => {
    const { rand, randn } = rng(11);
    const n = 20;
    const nV = 40;
    let hits = 0;
    const reps = 60;
    for (let r = 0; r < reps; r++) {
      const Y = Float64Array.from({ length: n * nV }, () => randn());
      const rows = Array.from({ length: n }, (_, i) => i);
      const obs = maxOf(oneSampleT(Y, nV, rows).t);
      const [nullMax] = signFlipNull(Y, nV, rows, 200, rand, (t) => [maxOf(t)]);
      if (obs > quantile(nullMax, 0.95)) hits++;
    }
    expect(hits / reps).toBeLessThan(0.15);
    expect(permP(10, [1, 2, 3])).toBeCloseTo(0.25, 10);
  });

  it('finds clusters on a mesh, ordered by size, and TFCE favours extended signal', () => {
    const stat = Float64Array.from([0, 3, 3, 3, 0, 5, 0, 2.5, 2.5, 0]);
    const c = findClusters(stat, path(10), 2);
    expect(c.size).toEqual([3, 2, 1]);
    expect(c.label[2]).toBe(0);
    expect(c.peak[2]).toBe(5);
    const area = new Float64Array(10).fill(1);
    const e = tfce(stat, path(10), area, { steps: 100 });
    // With E = 1, H = 2, a run of three 3s scores ∫₀³ 3h² dh = 27 and a lone 5 scores ∫₀⁵ h² dh = 125/3.
    // (The sum over 100 steps overshoots the integral by about 2%.)
    expect(Math.abs(e[2] / 27 - 1)).toBeLessThan(0.04);
    expect(Math.abs(e[5] / (125 / 3) - 1)).toBeLessThan(0.04);
    expect(e[0]).toBe(0);
  });

  it('Benjamini–Hochberg threshold and adjusted p values', () => {
    const p = [0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205, 0.212, 0.216];
    expect(fdrThreshold(p, 0.05)).toBe(0.008);
    const q = fdrAdjust(p);
    expect(q[0]).toBeCloseTo(0.01, 10);
    expect(q[1]).toBeCloseTo(0.04, 10);
    expect([...q].every((x, i) => i === 0 || x >= q[i - 1] - 1e-12)).toBe(true);
  });
});

describe('real surface data (ds000228, fsaverage4)', () => {
  const dir = 'public/demo-data/real-surface/';
  const s = buildSurface(JSON.parse(readFileSync(dir + 'mesh.json', 'utf8')), JSON.parse(readFileSync(dir + 'meta.json', 'utf8')));

  it('builds a closed cortical mesh with plausible coordinates and labels', () => {
    expect(s.mesh.nAll).toBe(5124);
    expect(s.nV).toBeGreaterThan(4000);
    expect(s.nSub).toBe(155);
    expect(rowsWhere(s, (p) => p.group === 'adult')).toHaveLength(33);
    const deg = s.mesh.adj.map((a) => a.length);
    expect(Math.max(...deg)).toBeLessThanOrEqual(6);
    expect(deg.filter((d) => d === 0)).toHaveLength(0);
    const xs = Array.from(s.mesh.cortex, (v) => s.mesh.mid[v * 3]);
    expect(Math.min(...xs)).toBeLessThan(-60);
    expect(Math.max(...xs)).toBeGreaterThan(60);
    const nets = new Set(Array.from({ length: s.nV }, (_, v) => vertexNetwork(s, v)));
    expect(nets.size).toBeGreaterThanOrEqual(7);
  });

  it('decodes the seed map: strongest in the default network', () => {
    const Y = decodeMap(readFileSync(dir + 'seed.bin').buffer as ArrayBuffer, s.meta.scales.seed);
    expect(Y.length).toBe(s.nSub * s.nV);
    const all = Array.from({ length: s.nSub }, (_, i) => i);
    const { mean } = oneSampleT(Y, s.nV, all);
    const byNet = Array.from({ length: 8 }, () => [0, 0]);
    for (let v = 0; v < s.nV; v++) {
      const k = vertexNetwork(s, v);
      byNet[k][0] += mean[v];
      byNet[k][1]++;
    }
    const avg = byNet.map(([a, n]) => a / Math.max(n, 1));
    expect(avg[7]).toBeGreaterThan(Math.max(...avg.slice(1, 7)));
  });
});
