/**
 * Data-driven decompositions for the connectivity pages: spatial ICA with dual regression, parcellation
 * (geometric k-means, spatially constrained Ward clustering, unconstrained k-means on time series) with
 * homogeneity and reproducibility scores, and connectivity gradients (diffusion map embedding, Laplacian
 * eigenmaps, PCA). Written for the real ds000228 slices (realruns.ts) and regions (realgroup.ts), but the
 * functions take plain arrays.
 */
import { constant, type Column } from './glm';
import { makeResidualizer, mean } from './preproc';
import { highFreqContent, symEig } from './denoise';
import { seededRandom } from './image';
import { runColumn, type Run } from './realruns';

/* ---------------------------------------------------------------- preparing slice data */

export type SliceClean = 'drift' | '24P+2P';

export interface SliceData {
  nx: number;
  ny: number;
  /** Display pixel of each voxel. */
  pixels: number[];
  /** 1 grey matter, 2 white matter, 3 CSF. */
  tissue: number[];
  /** True for voxels with a 4-neighbour outside the brain mask. */
  edge: boolean[];
  /** Mean image (for display). */
  meanImg: number[];
  /** One z-scored series per voxel for each run (runs × voxels × time). */
  series: Float64Array[][];
  /** Framewise displacement of each run. */
  fd: number[][];
  tr: number;
}

const MOTION = ['trans_x', 'trans_y', 'trans_z', 'rot_x', 'rot_y', 'rot_z'];

function zcols(X: Column[]): Column[] {
  const out: Column[] = [];
  for (const x of X) {
    const m = mean(x);
    let v = 0;
    for (const a of x) v += (a - m) ** 2;
    const sd = Math.sqrt(v / x.length);
    if (sd > 1e-10) out.push(Float64Array.from(x, (a) => (a - m) / sd));
  }
  return out;
}

/** Nuisance design for one run: cosine drift terms, optionally 24 motion parameters and WM/CSF means. */
export function runDesign(run: Run, clean: SliceClean): Column[] {
  const n = run.nVol;
  const X: Column[] = Object.keys(run.confounds)
    .filter((k) => k.startsWith('cosine'))
    .map((k) => runColumn(run, k));
  if (clean === '24P+2P') {
    for (const k of MOTION) {
      const c = runColumn(run, k);
      const d = c.map((v, t) => (t ? v - c[t - 1] : 0));
      const mc = mean(c);
      const md = mean(d);
      X.push(
        c,
        d,
        c.map((v) => (v - mc) ** 2),
        d.map((v) => (v - md) ** 2),
      );
    }
    X.push(runColumn(run, 'white_matter'), runColumn(run, 'csf'));
  }
  return [constant(n), ...zcols(X)];
}

/** Z-score a series in place-free fashion (zero mean, unit variance; constant series become zeros). */
export function zscoreSeries(y: ArrayLike<number>): Float64Array {
  const m = mean(y);
  let v = 0;
  for (let i = 0; i < y.length; i++) v += (y[i] - m) ** 2;
  const sd = Math.sqrt(v / y.length);
  return Float64Array.from(y as ArrayLike<number>, (a) => (sd > 0 ? (a - m) / sd : 0));
}

/**
 * Cleans and z-scores the voxels the given runs have in common (same MNI grid), optionally restricted to
 * one tissue class.
 */
export function prepareSlices(runs: Run[], clean: SliceClean, tissue?: 1 | 2 | 3): SliceData {
  const first = runs[0];
  const sets = runs.map((r) => new Map(r.voxels.map((p, v) => [p, v])));
  let pixels = first.voxels.filter((p) => sets.every((s) => s.has(p)));
  if (tissue) pixels = pixels.filter((p) => first.tissue[sets[0].get(p)!] === tissue);
  const inBrain = new Set(first.voxels);
  const edge = pixels.map((p) => {
    const c = p % first.nx;
    const r = Math.floor(p / first.nx);
    return [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ].some(([rr, cc]) => rr < 0 || cc < 0 || rr >= first.ny || cc >= first.nx || !inBrain.has(rr * first.nx + cc));
  });
  const series = runs.map((run, k) => {
    const res = makeResidualizer(runDesign(run, clean));
    return pixels.map((p) => zscoreSeries(res(run.data[sets[k].get(p)!])));
  });
  return {
    nx: first.nx,
    ny: first.ny,
    pixels,
    tissue: pixels.map((p) => first.tissue[sets[0].get(p)!]),
    edge,
    meanImg: pixels.map((p) => mean(runs.map((r, k) => r.mean[sets[k].get(p)!]))),
    series,
    fd: runs.map((r) => Array.from(runColumn(r, 'framewise_displacement'))),
    tr: first.tr,
  };
}

/**
 * In-plane Gaussian smoothing of every series within the slice mask (weights renormalized over the voxels
 * present, so the edge of the mask is not darkened), followed by re-z-scoring.
 */
export function smoothSlices(d: SliceData, fwhmMm: number, voxelMm = 4): SliceData {
  if (fwhmMm <= 0) return d;
  const sigma = fwhmMm / voxelMm / Math.sqrt(8 * Math.log(2));
  const R = Math.ceil(2.5 * sigma);
  const pos = new Map(d.pixels.map((p, v) => [p, v]));
  const nbrs = d.pixels.map((p) => {
    const c = p % d.nx;
    const r = Math.floor(p / d.nx);
    const out: [number, number][] = [];
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const cc = c + dx;
        const rr = r + dy;
        if (cc < 0 || cc >= d.nx || rr < 0 || rr >= d.ny) continue;
        const j = pos.get(rr * d.nx + cc);
        if (j !== undefined) out.push([j, Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma))]);
      }
    const w = out.reduce((a, [, x]) => a + x, 0);
    return out.map(([j, x]) => [j, x / w] as [number, number]);
  });
  const series = d.series.map((run) =>
    run.map((_, v) => {
      const out = new Float64Array(run[0].length);
      for (const [j, w] of nbrs[v]) {
        const y = run[j];
        for (let t = 0; t < out.length; t++) out[t] += w * y[t];
      }
      return zscoreSeries(out);
    }),
  );
  return { ...d, series };
}

/** Voxel series of several runs concatenated in time (as in temporal-concatenation group ICA). */
export function concatRuns(series: Float64Array[][]): Float64Array[] {
  const V = series[0].length;
  return Array.from({ length: V }, (_, v) => {
    const parts = series.map((s) => s[v]);
    const out = new Float64Array(parts.reduce((a, p) => a + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  });
}

/* ---------------------------------------------------------------- linear algebra */

/** Runs a step generator to completion synchronously. */
export function runSync<T>(g: Generator<unknown, T>): T {
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

/**
 * Runs a step generator in slices of about `sliceMs` milliseconds, yielding to the browser in between so
 * the page stays responsive. `onProgress` receives whatever the generator yields (a 0–1 fraction here).
 */
export async function runChunked<T>(
  g: Generator<unknown, T>,
  onProgress?: (p: unknown) => void,
  sliceMs = 40,
  cancelled?: () => boolean,
): Promise<T> {
  for (;;) {
    const t0 = performance.now();
    let r = g.next();
    while (!r.done && performance.now() - t0 < sliceMs) r = g.next();
    if (r.done) return r.value;
    onProgress?.(r.value);
    await new Promise((res) => setTimeout(res, 0));
    if (cancelled?.()) throw new Error('cancelled');
  }
}

/** Top-k eigenpairs of a symmetric n × n matrix (row-major) by subspace iteration with Rayleigh–Ritz. */
export function topEigen(G: Float64Array, n: number, k: number, iters = 60, seed = 1): { values: number[]; vectors: Float64Array[] } {
  return runSync(topEigenSteps(G, n, k, iters, seed));
}

function* topEigenSteps(
  G: Float64Array,
  n: number,
  k: number,
  iters = 60,
  seed = 1,
): Generator<number, { values: number[]; vectors: Float64Array[] }> {
  const rand = seededRandom(seed);
  const m = Math.min(n, k + 6);
  let Q: Float64Array[] = Array.from({ length: m }, () => Float64Array.from({ length: n }, () => rand() - 0.5));
  const orth = (B: Float64Array[]) => {
    for (let i = 0; i < B.length; i++) {
      for (let j = 0; j < i; j++) {
        let d = 0;
        for (let t = 0; t < n; t++) d += B[i][t] * B[j][t];
        for (let t = 0; t < n; t++) B[i][t] -= d * B[j][t];
      }
      let s = 0;
      for (let t = 0; t < n; t++) s += B[i][t] ** 2;
      s = Math.sqrt(s) || 1;
      for (let t = 0; t < n; t++) B[i][t] /= s;
    }
    return B;
  };
  const mult = (x: Float64Array) => {
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const row = i * n;
      for (let j = 0; j < n; j++) s += G[row + j] * x[j];
      y[i] = s;
    }
    return y;
  };
  orth(Q);
  for (let it = 0; it < iters; it++) {
    Q = orth(Q.map(mult));
    yield it / iters;
  }
  const GQ = Q.map(mult);
  const H = Q.map((qi) => GQ.map((gj) => qi.reduce((a, v, t) => a + v * gj[t], 0)));
  const { values, vectors } = symEig(H);
  const vecs = Array.from({ length: k }, (_, c) => {
    const out = new Float64Array(n);
    for (let i = 0; i < m; i++) {
      const w = vectors[i][c];
      for (let t = 0; t < n; t++) out[t] += w * Q[i][t];
    }
    return out;
  });
  return { values: values.slice(0, k), vectors: vecs };
}

/** Gram matrix XᵀX of a set of column vectors (row-major p × p). */
function gramOf(cols: Float64Array[]): Float64Array {
  const p = cols.length;
  const n = cols[0].length;
  const G = new Float64Array(p * p);
  for (let i = 0; i < p; i++)
    for (let j = i; j < p; j++) {
      let s = 0;
      const a = cols[i];
      const b = cols[j];
      for (let t = 0; t < n; t++) s += a[t] * b[t];
      G[i * p + j] = G[j * p + i] = s;
    }
  return G;
}

/** Inverse of a small symmetric positive definite matrix given as number[][]. */
function invSym(A: number[][]): number[][] {
  const { values, vectors } = symEig(A);
  const n = A.length;
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => values.reduce((s, l, c) => s + (l > 1e-12 ? (vectors[i][c] * vectors[j][c]) / l : 0), 0)),
  );
}

/* ---------------------------------------------------------------- spatial ICA */

export interface IcaResult {
  /** Spatial maps as z-scores across voxels (components × voxels). */
  maps: Float64Array[];
  /** Time course of each component (components × time). */
  timecourses: Float64Array[];
  /** Fraction of the data variance explained by each component (sorted, largest first). */
  explained: number[];
  /** Variance retained by the PCA step. */
  pcaRetained: number;
  iterations: number;
}

/**
 * Spatial ICA (FastICA, symmetric, log-cosh contrast) after PCA reduction to k dimensions. `series` are
 * voxel time series (voxels × time); the maps are the independent sources over voxels.
 */
export function spatialIca(series: Float64Array[], k: number, seed = 1, maxIter = 200): IcaResult {
  return runSync(spatialIcaSteps(series, k, seed, maxIter));
}

/**
 * The same computation as `spatialIca`, as a generator that yields progress (0–1) often enough to be run
 * in slices with `runChunked`.
 */
export function* spatialIcaSteps(series: Float64Array[], k: number, seed = 1, maxIter = 200, tol = 1e-4): Generator<number, IcaResult> {
  const V = series.length;
  const T = series[0].length;
  // Time × voxel data, each time point centred across voxels.
  const X = Array.from({ length: T }, (_, t) => Float64Array.from({ length: V }, (_, v) => series[v][t]));
  for (const row of X) {
    const m = mean(row);
    for (let v = 0; v < V; v++) row[v] -= m;
  }
  const G = new Float64Array(T * T);
  for (let i = 0; i < T; i++) {
    for (let j = i; j < T; j++) {
      let s = 0;
      const a = X[i];
      const b = X[j];
      for (let v = 0; v < V; v++) s += a[v] * b[v];
      G[i * T + j] = G[j * T + i] = s;
    }
    if (i % 16 === 0) yield 0.25 * (i / T);
  }
  let total = 0;
  for (let i = 0; i < T; i++) total += G[i * T + i];
  const eig = topEigenSteps(G, T, k, 30, seed);
  let er = eig.next();
  while (!er.done) {
    yield 0.25 + 0.25 * er.value;
    er = eig.next();
  }
  const { values, vectors } = er.value;
  // Whitened spatial PCA maps (unit variance across voxels).
  const Z = vectors.map((u, c) => {
    const z = new Float64Array(V);
    for (let t = 0; t < T; t++) {
      const w = u[t];
      if (w === 0) continue;
      const row = X[t];
      for (let v = 0; v < V; v++) z[v] += w * row[v];
    }
    const sc = Math.sqrt(V / Math.max(values[c], 1e-12));
    for (let v = 0; v < V; v++) z[v] *= sc;
    return z;
  });
  // FastICA.
  const rand = seededRandom(seed + 17);
  let W: number[][] = Array.from({ length: k }, () => Array.from({ length: k }, () => rand() - 0.5));
  const decorrelate = (M: number[][]) => {
    const MMt = M.map((a) => M.map((b) => a.reduce((s, x, i) => s + x * b[i], 0)));
    const { values: l, vectors: E } = symEig(MMt);
    const Inv = Array.from({ length: k }, (_, i) =>
      Array.from({ length: k }, (_, j) => l.reduce((s, li, c) => s + (E[i][c] * E[j][c]) / Math.sqrt(Math.max(li, 1e-15)), 0)),
    );
    return Inv.map((r) => M[0].map((_, j) => r.reduce((s, x, i) => s + x * M[i][j], 0)));
  };
  W = decorrelate(W);
  const y = new Float64Array(V);
  let it = 0;
  for (; it < maxIter; it++) {
    const Wn = W.map((w) => {
      y.fill(0);
      for (let c = 0; c < k; c++) {
        const wc = w[c];
        const zc = Z[c];
        for (let v = 0; v < V; v++) y[v] += wc * zc[v];
      }
      let gp = 0;
      const out = new Array(k).fill(0);
      for (let v = 0; v < V; v++) {
        const g = Math.tanh(y[v]);
        gp += 1 - g * g;
        for (let c = 0; c < k; c++) out[c] += Z[c][v] * g;
      }
      return out.map((o, c) => o / V - (gp / V) * w[c]);
    });
    const Wd = decorrelate(Wn);
    const change = Math.max(...Wd.map((w, i) => 1 - Math.abs(w.reduce((s, x, c) => s + x * W[i][c], 0))));
    W = Wd;
    if (change < tol) break;
    yield 0.5 + 0.45 * (it / maxIter);
  }
  let maps = W.map((w) => {
    const s = new Float64Array(V);
    for (let c = 0; c < k; c++) for (let v = 0; v < V; v++) s[v] += w[c] * Z[c][v];
    // Sign: make the heavier tail positive.
    let sk = 0;
    for (let v = 0; v < V; v++) sk += s[v] ** 3;
    if (sk < 0) for (let v = 0; v < V; v++) s[v] = -s[v];
    return zscoreSeries(s);
  });
  // Time courses by least squares on the maps: X ≈ A S.
  let tcs = timecoursesFromMaps(X, maps);
  let explained = tcs.map((a) => {
    let e = 0;
    for (let t = 0; t < T; t++) e += a[t] ** 2;
    return (e * V) / total; // maps have unit variance across voxels
  });
  const order = explained.map((_, i) => i).sort((i, j) => explained[j] - explained[i]);
  maps = order.map((i) => maps[i]);
  tcs = order.map((i) => tcs[i]);
  explained = order.map((i) => explained[i]);
  return { maps, timecourses: tcs, explained, pcaRetained: values.reduce((a, b) => a + b, 0) / total, iterations: it };
}

/** Least-squares time courses A (components × time) for data rows X (time × voxels) and maps S. */
function timecoursesFromMaps(X: Float64Array[], maps: Float64Array[]): Float64Array[] {
  const k = maps.length;
  const SSt = gramOf(maps);
  const inv = invSym(Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => SSt[i * k + j])));
  const T = X.length;
  const out = Array.from({ length: k }, () => new Float64Array(T));
  for (let t = 0; t < T; t++) {
    const proj = maps.map((s) => s.reduce((a, v, i) => a + v * X[t][i], 0));
    for (let c = 0; c < k; c++) out[c][t] = inv[c].reduce((a, w, j) => a + w * proj[j], 0);
  }
  return out;
}

export interface DualRegression {
  /** Stage 1: participant time courses (components × time). */
  timecourses: Float64Array[];
  /** Stage 2: participant maps, z-scored across voxels (components × voxels). */
  maps: Float64Array[];
}

/** Dual regression of one participant's voxel series (voxels × time) on group maps (components × voxels). */
export function dualRegression(series: Float64Array[], groupMaps: Float64Array[]): DualRegression {
  const V = series.length;
  const T = series[0].length;
  const X = Array.from({ length: T }, (_, t) => {
    const row = Float64Array.from({ length: V }, (_, v) => series[v][t]);
    const m = mean(row);
    for (let v = 0; v < V; v++) row[v] -= m;
    return row;
  });
  const tcs = timecoursesFromMaps(X, groupMaps).map(zscoreSeries);
  const k = tcs.length;
  const AtA = gramOf(tcs);
  const inv = invSym(Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => AtA[i * k + j])));
  const maps = Array.from({ length: k }, () => new Float64Array(V));
  for (let v = 0; v < V; v++) {
    const y = series[v];
    const ym = mean(y);
    const proj = tcs.map((a) => a.reduce((s, x, t) => s + x * (y[t] - ym), 0));
    for (let c = 0; c < k; c++) maps[c][v] = inv[c].reduce((s, w, j) => s + w * proj[j], 0);
  }
  return { timecourses: tcs, maps: maps.map(zscoreSeries) };
}

/* ---------------------------------------------------------------- component features */

export type ComponentKind = 'grey matter' | 'white matter' | 'mixed' | 'CSF' | 'edge' | 'high frequency' | 'motion';

export interface ComponentFeatures {
  /** Share of the map's strongest voxels (top 10 % by |z|) in grey matter, white matter, CSF and at the brain edge. */
  gm: number;
  wm: number;
  csf: number;
  edge: number;
  /** Correlation of the map with its left–right mirror image (over voxels present on both sides). */
  symmetry: number;
  /** ICA-AROMA high-frequency content of the time course (0 slow – 1 fast). */
  hfc: number;
  /** Largest |correlation| between the time course and FD (per run). */
  fdCorr: number;
  nSupra: number;
  kind: ComponentKind;
}

/** |z| above which a map's strongest `top` fraction of voxels lie. */
export function mapThreshold(map: ArrayLike<number>, top = 0.1): number {
  const a = Array.from(map, Math.abs).sort((x, y) => y - x);
  return a[Math.max(0, Math.min(a.length - 1, Math.ceil(top * a.length) - 1))];
}

/**
 * Simple, transparent labels in the spirit of ICA-AROMA and FIX features; not a trained classifier. The
 * tissue thresholds are relative to the slice, where grey and white matter each hold about half the voxels
 * and edge voxels about 7 %.
 */
export function componentFeatures(map: Float64Array, tc: Float64Array, d: SliceData, top = 0.1): ComponentFeatures {
  const thr = mapThreshold(map, top);
  const idx = Array.from(map.keys()).filter((v) => Math.abs(map[v]) >= thr);
  const n = idx.length || 1;
  const share = (f: (v: number) => boolean) => idx.filter(f).length / n;
  const gm = share((v) => d.tissue[v] === 1);
  const wm = share((v) => d.tissue[v] === 2);
  const csf = share((v) => d.tissue[v] === 3);
  const edge = share((v) => d.edge[v]);
  // Mirror: column c ↔ nx − 1 − c (the grid is centred close to x = 0).
  const pos = new Map(d.pixels.map((p, v) => [p, v]));
  const a: number[] = [];
  const b: number[] = [];
  d.pixels.forEach((p, v) => {
    const c = p % d.nx;
    const r = Math.floor(p / d.nx);
    const m = pos.get(r * d.nx + (d.nx - 1 - c));
    if (m !== undefined) {
      a.push(map[v]);
      b.push(map[m]);
    }
  });
  const symmetry = pearson(a, b);
  const runLen = d.series[0][0].length;
  const hfcs: number[] = [];
  let fdCorr = 0;
  for (let k = 0; k * runLen < tc.length; k++) {
    const part = tc.subarray(k * runLen, (k + 1) * runLen);
    hfcs.push(highFreqContent(part, d.tr));
    if (d.fd[k]) fdCorr = Math.max(fdCorr, Math.abs(pearson(Array.from(part), d.fd[k])));
  }
  const hfc = mean(hfcs);
  let kind: ComponentKind = 'mixed';
  if (fdCorr > 0.35) kind = 'motion';
  else if (hfc > 0.5) kind = 'high frequency';
  else if (edge > 0.35) kind = 'edge';
  else if (csf > 0.25) kind = 'CSF';
  else if (gm > 0.65) kind = 'grey matter';
  else if (wm > 0.6) kind = 'white matter';
  return { gm, wm, csf, edge, symmetry, hfc, fdCorr, nSupra: idx.length, kind };
}

export function pearson(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  if (!n) return NaN;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    sab += x * y;
    saa += x * x;
    sbb += y * y;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

/** Best one-to-one matching of two sets of maps by |spatial correlation| (greedy); returns r per row of A. */
export function matchMaps(A: Float64Array[], B: Float64Array[]): { index: number[]; r: number[] } {
  const R = A.map((a) => B.map((b) => pearson(a, b)));
  const index = new Array(A.length).fill(-1);
  const r = new Array(A.length).fill(0);
  const usedA = new Set<number>();
  const usedB = new Set<number>();
  const pairs: [number, number, number][] = [];
  R.forEach((row, i) => row.forEach((v, j) => pairs.push([Math.abs(v), i, j])));
  pairs.sort((x, y) => y[0] - x[0]);
  for (const [, i, j] of pairs) {
    if (usedA.has(i) || usedB.has(j)) continue;
    usedA.add(i);
    usedB.add(j);
    index[i] = j;
    r[i] = R[i][j];
  }
  return { index, r };
}

/* ---------------------------------------------------------------- parcellation */

export type ParcMethod = 'geometric' | 'ward' | 'kmeans';

/** Labels 0..k−1 for each voxel. */
export type Labels = Int32Array;

function kmeansCore(points: Float64Array[], k: number, seed: number, iters = 50): Labels {
  const n = points.length;
  const d = points[0].length;
  const rand = seededRandom(seed);
  const dist2 = (a: Float64Array, b: Float64Array) => {
    let s = 0;
    for (let i = 0; i < d; i++) s += (a[i] - b[i]) ** 2;
    return s;
  };
  // k-means++ initialisation.
  const centres: Float64Array[] = [Float64Array.from(points[Math.floor(rand() * n)])];
  const best = points.map((p) => dist2(p, centres[0]));
  while (centres.length < k) {
    const total = best.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    let pick = 0;
    for (; pick < n - 1; pick++) {
      r -= best[pick];
      if (r <= 0) break;
    }
    centres.push(Float64Array.from(points[pick]));
    points.forEach((p, i) => (best[i] = Math.min(best[i], dist2(p, centres[centres.length - 1]))));
  }
  const lab = new Int32Array(n);
  for (let it = 0; it < iters; it++) {
    let changed = 0;
    for (let i = 0; i < n; i++) {
      let bi = 0;
      let bd = Infinity;
      for (let c = 0; c < k; c++) {
        const dd = dist2(points[i], centres[c]);
        if (dd < bd) {
          bd = dd;
          bi = c;
        }
      }
      if (lab[i] !== bi || it === 0) changed++;
      lab[i] = bi;
    }
    const sums = Array.from({ length: k }, () => new Float64Array(d));
    const counts = new Array(k).fill(0);
    for (let i = 0; i < n; i++) {
      counts[lab[i]]++;
      for (let j = 0; j < d; j++) sums[lab[i]][j] += points[i][j];
    }
    for (let c = 0; c < k; c++) if (counts[c]) for (let j = 0; j < d; j++) centres[c][j] = sums[c][j] / counts[c];
    if (!changed) break;
  }
  return relabel(lab);
}

/** Renumber labels 0..m−1 in order of first appearance (drops empty clusters). */
export function relabel(lab: Labels): Labels {
  const map = new Map<number, number>();
  return Int32Array.from(lab, (l) => {
    if (!map.has(l)) map.set(l, map.size);
    return map.get(l)!;
  });
}

/** Geometric parcels: k-means on the voxels' positions (compact, ignores the signal). */
export function geometricParcels(pixels: number[], nx: number, k: number, seed = 1): Labels {
  return kmeansCore(
    pixels.map((p) => Float64Array.of(p % nx, Math.floor(p / nx))),
    k,
    seed,
  );
}

/** Unconstrained k-means on z-scored time series (correlation-based clusters, not necessarily contiguous). */
export function kmeansParcels(series: Float64Array[], k: number, seed = 1): Labels {
  return kmeansCore(series, k, seed, 30);
}

/**
 * Spatially constrained Ward clustering: start from single voxels and repeatedly merge the pair of
 * neighbouring clusters (voxels within `radius` pixels) whose merge increases the within-cluster sum of
 * squares least.
 */
export function wardParcels(series: Float64Array[], pixels: number[], nx: number, k: number, radius = 1.5): Labels {
  const n = series.length;
  const T = series[0].length;
  const sums = series.map((s) => Float64Array.from(s));
  const size = new Array(n).fill(1);
  const parent = Array.from({ length: n }, (_, i) => i);
  const nbrs: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  const xy = pixels.map((p) => [p % nx, Math.floor(p / nx)]);
  const grid = new Map(pixels.map((p, i) => [p, i]));
  const R = Math.ceil(radius);
  for (let i = 0; i < n; i++)
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        if ((dx || dy) && dx * dx + dy * dy <= radius * radius) {
          const j = grid.get((xy[i][1] + dy) * nx + xy[i][0] + dx);
          if (j !== undefined && xy[i][0] + dx >= 0 && xy[i][0] + dx < nx) nbrs[i].add(j);
        }
      }
  const cost = (a: number, b: number) => {
    let s = 0;
    const sa = sums[a];
    const sb = sums[b];
    const na = size[a];
    const nb = size[b];
    for (let t = 0; t < T; t++) {
      const d = sa[t] / na - sb[t] / nb;
      s += d * d;
    }
    return ((na * nb) / (na + nb)) * s;
  };
  const key = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  const costs = new Map<number, number>();
  for (let i = 0; i < n; i++) for (const j of nbrs[i]) if (i < j) costs.set(key(i, j), cost(i, j));
  let clusters = n;
  while (clusters > k && costs.size) {
    let bk = -1;
    let bc = Infinity;
    for (const [kk, c] of costs)
      if (c < bc) {
        bc = c;
        bk = kk;
      }
    const a = Math.floor(bk / n);
    const b = bk % n;
    // Merge b into a.
    for (let t = 0; t < T; t++) sums[a][t] += sums[b][t];
    size[a] += size[b];
    parent[b] = a;
    for (const j of nbrs[b]) {
      costs.delete(key(b, j));
      nbrs[j].delete(b);
      if (j !== a) {
        nbrs[a].add(j);
        nbrs[j].add(a);
      }
    }
    nbrs[a].delete(b);
    nbrs[b].clear();
    for (const j of nbrs[a]) costs.set(key(a, j), cost(a, j));
    clusters--;
  }
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  return relabel(Int32Array.from({ length: n }, (_, i) => find(i)));
}

export function parcellate(method: ParcMethod, d: { series: Float64Array[]; pixels: number[]; nx: number }, k: number, seed = 1): Labels {
  if (method === 'geometric') return geometricParcels(d.pixels, d.nx, k, seed);
  if (method === 'kmeans') return kmeansParcels(d.series, k, seed);
  return wardParcels(d.series, d.pixels, d.nx, k);
}

export function nParcels(lab: Labels): number {
  let m = -1;
  for (const l of lab) if (l > m) m = l;
  return m + 1;
}

/**
 * Homogeneity: mean correlation between the series of voxels in the same parcel, averaged over parcels
 * with at least two voxels, weighted by parcel size. Series must be z-scored (population SD).
 */
export function homogeneity(series: Float64Array[], lab: Labels): number {
  const k = nParcels(lab);
  const T = series[0].length;
  const sums = Array.from({ length: k }, () => new Float64Array(T));
  const counts = new Array(k).fill(0);
  series.forEach((s, v) => {
    counts[lab[v]]++;
    const acc = sums[lab[v]];
    for (let t = 0; t < T; t++) acc[t] += s[t];
  });
  let num = 0;
  let den = 0;
  for (let c = 0; c < k; c++) {
    const n = counts[c];
    if (n < 2) continue;
    let ss = 0;
    for (let t = 0; t < T; t++) ss += sums[c][t] ** 2;
    const meanR = (ss / T - n) / (n * (n - 1));
    num += n * meanR;
    den += n;
  }
  return den ? num / den : NaN;
}

/** Number of parcels made of more than one spatially connected piece (4-neighbourhood). */
export function fragmentedParcels(lab: Labels, pixels: number[], nx: number): number {
  const grid = new Map(pixels.map((p, i) => [p, i]));
  const seen = new Uint8Array(lab.length);
  const pieces = new Map<number, number>();
  for (let i = 0; i < lab.length; i++) {
    if (seen[i]) continue;
    pieces.set(lab[i], (pieces.get(lab[i]) ?? 0) + 1);
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const v = stack.pop()!;
      const p = pixels[v];
      const c = p % nx;
      for (const q of [p - nx, p + nx, c > 0 ? p - 1 : -1, c < nx - 1 ? p + 1 : -1]) {
        const j = grid.get(q);
        if (j !== undefined && !seen[j] && lab[j] === lab[v]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
  }
  let f = 0;
  for (const n of pieces.values()) if (n > 1) f++;
  return f;
}

/** Adjusted Rand index between two labelings of the same voxels. */
/** Size-weighted mean distance (mm) of voxels to their parcel's centroid: how compact the parcels are. */
export function parcelSpread(lab: Labels, pixels: number[], nx: number, voxelMm = 4): number {
  const k = nParcels(lab);
  const sx = new Float64Array(k);
  const sy = new Float64Array(k);
  const cnt = new Float64Array(k);
  pixels.forEach((p, v) => {
    sx[lab[v]] += p % nx;
    sy[lab[v]] += Math.floor(p / nx);
    cnt[lab[v]]++;
  });
  let d = 0;
  pixels.forEach((p, v) => {
    const c = lab[v];
    d += Math.hypot((p % nx) - sx[c] / cnt[c], Math.floor(p / nx) - sy[c] / cnt[c]);
  });
  return (d / pixels.length) * voxelMm;
}

export function adjustedRand(a: Labels, b: Labels): number {
  const ka = nParcels(a);
  const kb = nParcels(b);
  const n = a.length;
  const M = new Float64Array(ka * kb);
  for (let i = 0; i < n; i++) M[a[i] * kb + b[i]]++;
  const c2 = (x: number) => (x * (x - 1)) / 2;
  let sumIJ = 0;
  for (const m of M) sumIJ += c2(m);
  const ra = new Float64Array(ka);
  const rb = new Float64Array(kb);
  for (let i = 0; i < ka; i++)
    for (let j = 0; j < kb; j++) {
      ra[i] += M[i * kb + j];
      rb[j] += M[i * kb + j];
    }
  let sa = 0;
  let sb = 0;
  for (const x of ra) sa += c2(x);
  for (const x of rb) sb += c2(x);
  const expected = (sa * sb) / c2(n);
  const max = (sa + sb) / 2;
  return max === expected ? 1 : (sumIJ - expected) / (max - expected);
}

/** Mean series of each parcel (parcels × time). */
export function parcelSeries(series: Float64Array[], lab: Labels): Float64Array[] {
  const k = nParcels(lab);
  const T = series[0].length;
  const out = Array.from({ length: k }, () => new Float64Array(T));
  const counts = new Array(k).fill(0);
  series.forEach((s, v) => {
    counts[lab[v]]++;
    for (let t = 0; t < T; t++) out[lab[v]][t] += s[t];
  });
  out.forEach((o, c) => o.forEach((_, t) => (o[t] /= counts[c] || 1)));
  return out;
}

/** Correlation matrix (row-major) of a set of series. */
export function corrMatrix(series: ArrayLike<number>[]): Float64Array {
  const z = series.map(zscoreSeries);
  const n = z.length;
  const T = z[0].length;
  const M = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    M[i * n + i] = 1;
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      for (let t = 0; t < T; t++) s += z[i][t] * z[j][t];
      M[i * n + j] = M[j * n + i] = s / T;
    }
  }
  return M;
}

/** Mean binary clustering coefficient after keeping the strongest `density` share of positive edges. */
export function clusteringAtDensity(M: Float64Array, n: number, density: number): number {
  const edges: [number, number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push([M[i * n + j], i, j]);
  edges.sort((a, b) => b[0] - a[0]);
  const keep = Math.max(1, Math.round(density * edges.length));
  const adj: Set<number>[] = Array.from({ length: n }, () => new Set());
  for (let e = 0; e < keep; e++) {
    const [, i, j] = edges[e];
    adj[i].add(j);
    adj[j].add(i);
  }
  let total = 0;
  for (let i = 0; i < n; i++) {
    const nb = [...adj[i]];
    const d = nb.length;
    if (d < 2) continue;
    let links = 0;
    for (let a = 0; a < d; a++) for (let b = a + 1; b < d; b++) if (adj[nb[a]].has(nb[b])) links++;
    total += links / ((d * (d - 1)) / 2);
  }
  return total / n;
}

/** First and second halves of each series, each re-z-scored (for split-half tests within a run). */
export function splitHalf(series: Float64Array[]): [Float64Array[], Float64Array[]] {
  const T = series[0].length;
  const h = Math.floor(T / 2);
  return [series.map((s) => zscoreSeries(s.subarray(0, h))), series.map((s) => zscoreSeries(s.subarray(h)))];
}

/** Mean correlation between the average series of different parcels (lower = more distinct parcels). */
export function meanBetweenR(series: Float64Array[], lab: Labels): number {
  const ps = parcelSeries(series, lab);
  const n = ps.length;
  const M = corrMatrix(ps);
  let s = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) s += M[i * n + j];
  return n > 1 ? s / ((n * (n - 1)) / 2) : NaN;
}

/**
 * Homogeneity expected from parcel size alone: geometric parcellations with `nNull` random starts, scored on
 * the same data. Any parcellation of k compact parcels gets about this much for free.
 */
export function geometricNull(series: Float64Array[], pixels: number[], nx: number, k: number, nNull = 20): { mean: number; sd: number } {
  const h = Array.from({ length: nNull }, (_, i) => homogeneity(series, geometricParcels(pixels, nx, k, 101 + i)));
  const m = mean(h);
  return { mean: m, sd: Math.sqrt(h.reduce((a, v) => a + (v - m) ** 2, 0) / Math.max(1, nNull - 1)) };
}

/* ---------------------------------------------------------------- gradients */

export type EmbedMethod = 'diffusion' | 'laplacian' | 'pca';

export interface EmbedOptions {
  method: EmbedMethod;
  /** Share of the weakest connections removed from each row before computing the affinity (0–0.95). */
  sparsity: number;
  nComponents?: number;
}

export interface Embedding {
  /** Gradients (components × nodes). */
  gradients: Float64Array[];
  /** Eigenvalues (or variance explained for PCA), normalized to sum to 1 over the returned components. */
  lambdas: number[];
  /** Connected components of the affinity graph; above 1 the leading gradients just label the pieces. */
  nGraphComponents: number;
}

/**
 * Connectivity gradients as in Margulies et al. (2016): row-wise thresholding of the connectivity matrix,
 * cosine-similarity affinity, then diffusion map embedding (α = 0.5), Laplacian eigenmaps (α = 0) or
 * PCA of the affinity matrix.
 */
export function embed(M: Float64Array, n: number, o: EmbedOptions): Embedding {
  const nc = o.nComponents ?? 3;
  // Row-wise thresholding.
  const rows = Array.from({ length: n }, (_, i) => {
    const r = Float64Array.from({ length: n }, (_, j) => (i === j ? 0 : M[i * n + j]));
    if (o.sparsity > 0) {
      const sorted = Array.from(r).sort((a, b) => a - b);
      const thr = sorted[Math.min(n - 1, Math.floor(o.sparsity * n))];
      for (let j = 0; j < n; j++) if (r[j] < thr) r[j] = 0;
    }
    return r;
  });
  // Cosine similarity between rows, negative values set to zero.
  const norms = rows.map((r) => Math.sqrt(r.reduce((a, v) => a + v * v, 0)) || 1);
  const A = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      let s = 0;
      for (let t = 0; t < n; t++) s += rows[i][t] * rows[j][t];
      const c = Math.max(0, s / (norms[i] * norms[j]));
      A[i * n + j] = A[j * n + i] = c;
    }
  const solve = (S: Float64Array, k: number) => (n <= 80 ? fullEig(S, n, k) : topEigen(S, n, k, 120));
  const nGraphComponents = countComponents(A, n);
  if (o.method === 'pca') {
    const C = new Float64Array(n * n);
    const mu = new Float64Array(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) mu[j] += A[i * n + j] / n;
    for (let i = 0; i < n; i++)
      for (let j = i; j < n; j++) {
        let s = 0;
        for (let t = 0; t < n; t++) s += (A[t * n + i] - mu[i]) * (A[t * n + j] - mu[j]);
        C[i * n + j] = C[j * n + i] = s / n;
      }
    const { values, vectors } = solve(C, nc);
    const sum = values.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    return { gradients: vectors.map(zscoreSeries), lambdas: values.map((v) => Math.max(0, v) / sum), nGraphComponents };
  }
  const alpha = o.method === 'diffusion' ? 0.5 : 0;
  const d = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) d[i] += A[i * n + j];
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) L[i * n + j] = A[i * n + j] / Math.pow(d[i] * d[j], alpha) || 0;
  const d2 = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) d2[i] += L[i * n + j];
  // Symmetric version of the Markov matrix D⁻¹L: D^-½ L D^-½ (same eigenvalues).
  const S = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) S[i * n + j] = L[i * n + j] / Math.sqrt(d2[i] * d2[j] || 1);
  const { values, vectors } = solve(S, nc + 1);
  // Right eigenvectors of the Markov matrix: ψ = D^-½ φ; drop the trivial first one.
  const grads = vectors.slice(1, nc + 1).map((phi) => Float64Array.from(phi, (v, i) => v / Math.sqrt(d2[i] || 1)));
  const lam = values.slice(1, nc + 1).map((l) => (alpha > 0 ? l / Math.max(1e-9, 1 - l) : l));
  const sum = lam.reduce((a, b) => a + Math.max(0, b), 0) || 1;
  return { gradients: grads.map(zscoreSeries), lambdas: lam.map((l) => Math.max(0, l) / sum), nGraphComponents };
}

/** Number of connected components of the graph with edges where A > 0. */
export function countComponents(A: Float64Array, n: number): number {
  const seen = new Uint8Array(n);
  let c = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    c++;
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      for (let j = 0; j < n; j++)
        if (!seen[j] && A[i * n + j] > 1e-12) {
          seen[j] = 1;
          stack.push(j);
        }
    }
  }
  return c;
}

function fullEig(S: Float64Array, n: number, k: number): { values: number[]; vectors: Float64Array[] } {
  const { values, vectors } = symEig(Array.from({ length: n }, (_, i) => Array.from(S.subarray(i * n, (i + 1) * n))));
  return {
    values: values.slice(0, k),
    vectors: Array.from({ length: k }, (_, c) => Float64Array.from({ length: n }, (_, i) => vectors[i][c])),
  };
}

/**
 * Orthogonal Procrustes alignment of embedding B onto A (both components × nodes): returns B rotated (and
 * reflected if needed) to best match A.
 */
export function procrustes(A: Float64Array[], B: Float64Array[]): Float64Array[] {
  const k = A.length;
  const C = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => B[i].reduce((s, v, t) => s + v * A[j][t], 0)));
  // R = U Vᵀ from the SVD of C = Bᵀ-space cross product, via eigen-decompositions of CᵀC.
  const CtC = C[0].map((_, i) => C[0].map((__, j) => C.reduce((s, row) => s + row[i] * row[j], 0)));
  const { values, vectors: Vv } = symEig(CtC);
  // U = C V Σ⁻¹
  const U = C.map((row) => values.map((l, c) => row.reduce((s, x, j) => s + x * Vv[j][c], 0) / Math.sqrt(Math.max(l, 1e-15))));
  const Rm = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => U[i].reduce((s, u, c) => s + u * Vv[j][c], 0)));
  return Array.from({ length: k }, (_, j) => {
    const out = new Float64Array(B[0].length);
    for (let i = 0; i < k; i++) for (let t = 0; t < out.length; t++) out[t] += Rm[i][j] * B[i][t];
    return out;
  });
}
