/**
 * Meta-analysis on the cortical surface, for the reporting section: local-maximum peak tables (what a paper
 * reports), coordinate-based activation likelihood estimation (ALE; Turkeltaub et al., 2002; Eickhoff et al.,
 * 2009, 2012) with a null from randomly relocated foci, image-based combination of full maps (Stouffer's z), and
 * the Dice overlap used to compare them (Salimi-Khorshidi et al., 2009).
 */
import { betaInc } from './stats';
import type { Adjacency } from './groupstats';

/** One-sided upper-tail probability of Student t, accurate far into the tail. */
export function tUpperTail(t: number, df: number): number {
  const tail = 0.5 * betaInc(df / (df + t * t), df / 2, 0.5);
  return t >= 0 ? tail : 1 - tail;
}

/** Standard normal quantile (Acklam's rational approximation, relative error < 1.2e-9 after one refinement step). */
export function normQuantile(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  let x: number;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - lo) {
    const q = p - 0.5;
    const r = q * q;
    x =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  return x;
}

/** z score with the same one-sided tail probability as t on df degrees of freedom. */
export function tToZ(t: number, df: number): number {
  if (t >= 0) return -normQuantile(tUpperTail(t, df));
  return normQuantile(tUpperTail(-t, df));
}

/**
 * Local maxima of a statistic as a paper's peak table reports them: vertices above thr that are at least as large
 * as all their mesh neighbours, kept in decreasing order if they are at least minDist mm from every peak already
 * kept. Returns compact vertex indices.
 */
export function localPeaks(stat: ArrayLike<number>, adj: Adjacency, thr: number, xyz: ArrayLike<number>, minDist = 8): number[] {
  const cand: number[] = [];
  for (let v = 0; v < stat.length; v++) {
    if (!(stat[v] > thr)) continue;
    let isMax = true;
    for (const u of adj[v])
      if (stat[u] > stat[v]) {
        isMax = false;
        break;
      }
    if (isMax) cand.push(v);
  }
  cand.sort((a, b) => stat[b] - stat[a]);
  const kept: number[] = [];
  for (const v of cand) {
    let far = true;
    for (const k of kept) {
      const dx = xyz[v * 3] - xyz[k * 3];
      const dy = xyz[v * 3 + 1] - xyz[k * 3 + 1];
      const dz = xyz[v * 3 + 2] - xyz[k * 3 + 2];
      if (dx * dx + dy * dy + dz * dz < minDist * minDist) {
        far = false;
        break;
      }
    }
    if (far) kept.push(v);
  }
  return kept;
}

/**
 * Sparse Gaussian kernels on the mesh: for each vertex f, the vertices within 3σ (Euclidean distance between
 * mid-thickness coordinates, as volumetric ALE uses 3-D distance) and the probability that a focus reported at f
 * truly lies in each vertex's patch of cortex, area_v / (2πσ²) · exp(−d²/2σ²), capped at 1.
 */
export interface Kernels {
  idx: Int32Array[];
  val: Float64Array[];
  fwhm: number;
}

export function buildKernels(xyz: ArrayLike<number>, area: ArrayLike<number>, fwhm: number): Kernels {
  const n = area.length;
  const sigma = fwhm / (2 * Math.sqrt(2 * Math.log(2)));
  const cut2 = (3 * sigma) ** 2;
  const norm = 1 / (2 * Math.PI * sigma * sigma);
  const idx: Int32Array[] = [];
  const val: Float64Array[] = [];
  for (let f = 0; f < n; f++) {
    const ii: number[] = [];
    const vv: number[] = [];
    const fx = xyz[f * 3],
      fy = xyz[f * 3 + 1],
      fz = xyz[f * 3 + 2];
    for (let v = 0; v < n; v++) {
      const dx = xyz[v * 3] - fx;
      const dy = xyz[v * 3 + 1] - fy;
      const dz = xyz[v * 3 + 2] - fz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 <= cut2) {
        ii.push(v);
        vv.push(Math.min(1, area[v] * norm * Math.exp(-d2 / (2 * sigma * sigma))));
      }
    }
    idx.push(Int32Array.from(ii));
    val.push(Float64Array.from(vv));
  }
  return { idx, val, fwhm };
}

/**
 * Modelled activation of one study: at each vertex, the largest kernel value over the study's foci (so several
 * nearby foci of one study count once).
 */
export function modelledActivation(foci: number[], k: Kernels, n: number, out = new Float64Array(n)): Float64Array {
  out.fill(0);
  for (const f of foci) {
    const ii = k.idx[f];
    const vv = k.val[f];
    for (let j = 0; j < ii.length; j++) if (vv[j] > out[ii[j]]) out[ii[j]] = vv[j];
  }
  return out;
}

/** ALE = 1 − Π_k (1 − MA_k): the probability that at least one study's true peak lies at the vertex. */
export function ale(studies: number[][], k: Kernels, n: number): Float64Array {
  const notAny = new Float64Array(n).fill(1);
  const ma = new Float64Array(n);
  for (const foci of studies) {
    modelledActivation(foci, k, n, ma);
    for (let v = 0; v < n; v++) notAny[v] *= 1 - ma[v];
  }
  for (let v = 0; v < n; v++) notAny[v] = 1 - notAny[v];
  return notAny;
}

/**
 * Null distribution of the maximum ALE: every study keeps its number of foci, placed at random cortical vertices
 * (spatial association between studies is random). The 95th percentile gives a family-wise (vertex-level)
 * threshold.
 */
export function aleNullMax(focusCounts: number[], k: Kernels, n: number, nPerm: number, rand: () => number): Float64Array {
  const out = new Float64Array(nPerm);
  const notAny = new Float64Array(n);
  const ma = new Float64Array(n);
  const touched: number[] = [];
  for (let p = 0; p < nPerm; p++) {
    notAny.fill(1);
    for (const c of focusCounts) {
      touched.length = 0;
      for (let j = 0; j < c; j++) {
        const f = Math.floor(rand() * n);
        const ii = k.idx[f];
        const vv = k.val[f];
        for (let q = 0; q < ii.length; q++) {
          const v = ii[q];
          if (ma[v] === 0) touched.push(v);
          if (vv[q] > ma[v]) ma[v] = vv[q];
        }
      }
      for (const v of touched) {
        notAny[v] *= 1 - ma[v];
        ma[v] = 0;
      }
    }
    let m = 0;
    for (let v = 0; v < n; v++) if (1 - notAny[v] > m) m = 1 - notAny[v];
    out[p] = m;
  }
  return out;
}

/** Stouffer's combination of study z maps: Σ z_k / √K. */
export function stouffer(zMaps: Float64Array[]): Float64Array {
  const n = zMaps[0].length;
  const out = new Float64Array(n);
  for (const z of zMaps) for (let v = 0; v < n; v++) out[v] += z[v];
  const s = Math.sqrt(zMaps.length);
  for (let v = 0; v < n; v++) out[v] /= s;
  return out;
}

/** Dice overlap of two binary maps: 2|A ∩ B| / (|A| + |B|) (1 if both are empty). */
export function dice(a: ArrayLike<boolean | number>, b: ArrayLike<boolean | number>): number {
  let both = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = !!a[i];
    const y = !!b[i];
    if (x) na++;
    if (y) nb++;
    if (x && y) both++;
  }
  return na + nb === 0 ? 1 : (2 * both) / (na + nb);
}
