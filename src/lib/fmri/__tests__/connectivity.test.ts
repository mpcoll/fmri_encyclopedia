import { describe, expect, it } from 'vitest';
import { EDGES, censorMask, cleanRegions, compCor, confounds, criticalR, edgeCorrelations, simulateSubject, symmetricEigen } from '../connectivity';

describe('connectivity simulation helpers', () => {
  it('finds eigenvalues of a symmetric matrix', () => {
    const { values, vectors } = symmetricEigen([
      [2, 1, 0],
      [1, 2, 0],
      [0, 0, 5],
    ]);
    expect(values[0]).toBeCloseTo(5, 8);
    expect(values[1]).toBeCloseTo(3, 8);
    expect(values[2]).toBeCloseTo(1, 8);
    expect(Math.abs(vectors[1][0])).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('builds a censoring mask with neighbours and minimum segment length', () => {
    const fd = new Array(20).fill(0.1);
    fd[5] = 0.8;
    fd[12] = 0.8;
    const keep = censorMask(fd, null, { fdThr: 0.5, before: 1, after: 2 });
    expect(keep.map((k) => (k ? 1 : 0)).join('')).toBe('11110000111000011111');
    const keep2 = censorMask(fd, null, { fdThr: 0.5, before: 1, after: 2, minSegment: 5 });
    expect(keep2.slice(8, 11).every((k) => !k)).toBe(true);
  });

  it('gives the two-sided critical correlation', () => {
    expect(criticalR(40)).toBeCloseTo(0.312, 2);
    expect(criticalR(100)).toBeCloseTo(0.197, 2);
  });

  it('recovers network structure without artifacts, and GSR forces a mean correlation near -1/(R-1)', () => {
    const s = simulateSubject({ seed: 3, motion: 0.02, artifacts: 0, nVol: 400 });
    const r = edgeCorrelations(cleanRegions(s, []));
    const within = r.filter((_, k) => EDGES[k].within);
    const between = r.filter((_, k) => !EDGES[k].within);
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(avg(within) - avg(between)).toBeGreaterThan(0.2);
    const g = edgeCorrelations(cleanRegions(s, confounds(s, '24P+WM/CSF+GSR')));
    expect(avg(g)).toBeLessThan(0);
    const comps = compCor(s.wm, 5);
    expect(comps.comps).toHaveLength(5);
    expect(comps.explained[0]).toBeGreaterThan(comps.explained[4]);
  });

  it('drops censored volumes from the cleaned series', () => {
    const s = simulateSubject({ seed: 5, motion: 0.1 });
    const keep = censorMask(s.fd, null, { fdThr: 0.3 });
    const out = cleanRegions(s, confounds(s, '24P'), keep);
    expect(out[0].length).toBe(keep.filter(Boolean).length);
  });
});
