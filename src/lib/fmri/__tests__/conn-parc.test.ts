import { describe, expect, it } from 'vitest';
import { rng } from '../glm';
import {
  adjustedRand,
  clusteringAtDensity,
  corrMatrix,
  countComponents,
  dualRegression,
  embed,
  fragmentedParcels,
  geometricNull,
  geometricParcels,
  homogeneity,
  mapThreshold,
  matchMaps,
  pearson,
  procrustes,
  runChunked,
  runSync,
  smoothSlices,
  spatialIca,
  spatialIcaSteps,
  splitHalf,
  topEigen,
  wardParcels,
  zscoreSeries,
} from '../conn-parc';

describe('connectivity decompositions', () => {
  it('finds the top eigenvectors of a symmetric matrix', () => {
    const n = 30;
    const { randn } = rng(2);
    const u = Float64Array.from({ length: n }, randn);
    const w = Float64Array.from({ length: n }, randn);
    const G = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) G[i * n + j] = 5 * u[i] * u[j] + 2 * w[i] * w[j] + (i === j ? 0.1 : 0);
    const { values, vectors } = topEigen(G, n, 2);
    expect(Math.abs(pearson(vectors[0], u))).toBeGreaterThan(0.95);
    expect(values[0]).toBeGreaterThan(values[1]);
  });

  it('recovers sparse spatial sources with spatial ICA and dual regression', () => {
    const V = 400;
    const T = 120;
    const { randn, rand } = rng(5);
    // Three sparse (super-Gaussian) maps with independent time courses.
    const maps = [0, 1, 2].map(() => Float64Array.from({ length: V }, () => (rand() < 0.1 ? 3 + randn() : 0.2 * randn())));
    const tcs = [0, 1, 2].map(() => Float64Array.from({ length: T }, randn));
    const series = Array.from({ length: V }, (_, v) =>
      Float64Array.from({ length: T }, (_, t) => maps.reduce((s, m, c) => s + m[v] * tcs[c][t], 0) + 0.3 * randn()),
    );
    const ica = spatialIca(series, 3, 1);
    const { r } = matchMaps(ica.maps, maps);
    expect(Math.min(...r.map(Math.abs))).toBeGreaterThan(0.9);
    const dr = dualRegression(series, ica.maps);
    expect(Math.min(...matchMaps(dr.maps, maps).r.map(Math.abs))).toBeGreaterThan(0.9);
    expect(ica.explained[0]).toBeGreaterThanOrEqual(ica.explained[2]);
  });

  it('parcellates two functional blocks and scores them', () => {
    // 10 × 4 strip of voxels; left and right halves have different signals.
    const nx = 10;
    const pixels: number[] = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < nx; c++) pixels.push(r * nx + c);
    const { randn } = rng(9);
    const a = Float64Array.from({ length: 80 }, randn);
    const b = Float64Array.from({ length: 80 }, randn);
    const series = pixels.map((p) => zscoreSeries(Float64Array.from(p % nx < 5 ? a : b, (v) => v + 0.5 * randn())));
    const ward = wardParcels(series, pixels, nx, 2);
    const truth = Int32Array.from(pixels, (p) => (p % nx < 5 ? 0 : 1));
    expect(adjustedRand(ward, truth)).toBeCloseTo(1, 6);
    expect(homogeneity(series, ward)).toBeGreaterThan(0.6);
    expect(homogeneity(series, geometricParcels(pixels, nx, 2, 3))).toBeGreaterThan(0.3);
    expect(fragmentedParcels(ward, pixels, nx)).toBe(0);
    expect(adjustedRand(ward, ward)).toBe(1);
  });

  it('separates two modules with a diffusion map and aligns rotated embeddings', () => {
    const n = 20;
    const { randn } = rng(4);
    const series = Array.from({ length: n }, () => {
      const base = Float64Array.from({ length: 200 }, randn);
      return base;
    });
    const f1 = Float64Array.from({ length: 200 }, randn);
    const f2 = Float64Array.from({ length: 200 }, randn);
    series.forEach((s, i) => s.forEach((_, t) => (s[t] += 2 * (i < 10 ? f1[t] : f2[t]))));
    const M = corrMatrix(series);
    expect(clusteringAtDensity(M, n, 0.3)).toBeGreaterThan(0.6);
    for (const method of ['diffusion', 'laplacian', 'pca'] as const) {
      const { gradients } = embed(M, n, { method, sparsity: 0.5, nComponents: 2 });
      const g = gradients[0];
      const left = g.slice(0, 10).every((v) => v > 0) || g.slice(0, 10).every((v) => v < 0);
      expect(left).toBe(true);
      expect(Math.sign(g[0])).not.toBe(Math.sign(g[15]));
    }
    const A = [Float64Array.from({ length: n }, randn), Float64Array.from({ length: n }, randn)];
    const th = 0.7;
    const B = [
      Float64Array.from(A[0], (v, i) => Math.cos(th) * v - Math.sin(th) * A[1][i]),
      Float64Array.from(A[0], (v, i) => Math.sin(th) * v + Math.cos(th) * A[1][i]),
    ];
    const R = procrustes(A, B);
    expect(pearson(R[0], A[0])).toBeGreaterThan(0.999);
    expect(pearson(R[1], A[1])).toBeGreaterThan(0.999);
  });

  it('runs the chunked ICA to the same result as the synchronous one', async () => {
    const { randn } = rng(11);
    const series = Array.from({ length: 120 }, () => Float64Array.from({ length: 60 }, randn));
    const a = runSync(spatialIcaSteps(series, 3, 2, 50));
    const progress: number[] = [];
    const b = await runChunked(spatialIcaSteps(series, 3, 2, 50), (p) => progress.push(Number(p)), 0);
    expect(Array.from(b.maps[0])).toEqual(Array.from(a.maps[0]));
    expect(progress.every((p, i) => p >= 0 && p <= 1 && (i === 0 || p >= progress[i - 1]))).toBe(true);
    await expect(runChunked(spatialIcaSteps(series, 3, 2, 50), undefined, 0, () => true)).rejects.toThrow('cancelled');
  });

  it('thresholds maps, smooths slices, splits runs and counts graph pieces', () => {
    expect(
      mapThreshold(
        Float64Array.from({ length: 100 }, (_, i) => (i % 2 ? -i : i)),
        0.1,
      ),
    ).toBe(90);
    // A 6 × 6 slice with independent noise: smoothing makes neighbours correlate.
    const nx = 6;
    const pixels = Array.from({ length: 36 }, (_, i) => i);
    const { randn } = rng(3);
    const series = pixels.map(() => zscoreSeries(Float64Array.from({ length: 200 }, randn)));
    const d = { series: [series], pixels, nx, ny: 6 } as unknown as Parameters<typeof smoothSlices>[0];
    const sm = smoothSlices(d, 8);
    expect(Math.abs(pearson(series[14], series[15]))).toBeLessThan(0.2);
    expect(pearson(sm.series[0][14], sm.series[0][15])).toBeGreaterThan(0.5);
    expect(smoothSlices(d, 0)).toBe(d);
    const [h1, h2] = splitHalf(series);
    expect(h1[0].length + h2[0].length).toBe(200);
    expect(h1[0].reduce((a, v) => a + v, 0)).toBeCloseTo(0, 8);
    // Null homogeneity of pure noise is about zero; two blocks give two graph pieces.
    expect(Math.abs(geometricNull(series, pixels, nx, 4, 5).mean)).toBeLessThan(0.05);
    const A = new Float64Array(16);
    [
      [0, 1],
      [2, 3],
    ].forEach(([i, j]) => (A[i * 4 + j] = A[j * 4 + i] = 1));
    expect(countComponents(A, 4)).toBe(2);
    A[1 * 4 + 2] = A[2 * 4 + 1] = 0.5;
    expect(countComponents(A, 4)).toBe(1);
  });
});
