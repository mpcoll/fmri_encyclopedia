/**
 * Validity of group results, for the circularity, power, reliability and Bayesian pages: vertex-wise correlations
 * with a score, selection followed by estimation in the same or independent data, subsampling power and the
 * winner's curse, test–retest intraclass correlations and identification, and default (JZS) Bayes factors for t
 * tests (Rouder et al., 2009). Maps are participants × vertices matrices stored row by row (Y[i * nV + v]).
 */
import { tCdf, tQuantile } from './stats';

/** Subtracts each participant's mean over vertices (a within-person contrast: this vertex versus the average vertex). */
export function centreRows(Y: ArrayLike<number>, nV: number): Float32Array {
  const n = Y.length / nV;
  const out = new Float32Array(Y.length);
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let v = 0; v < nV; v++) m += Y[i * nV + v];
    m /= nV;
    for (let v = 0; v < nV; v++) out[i * nV + v] = Y[i * nV + v] - m;
  }
  return out;
}

/** Pearson correlation, across the listed participants, of each vertex with a score (one value per row in `rows`). */
export function vertexCorr(Y: ArrayLike<number>, nV: number, rows: number[], x: number[]): Float64Array {
  const n = rows.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const xc = x.map((v) => v - mx);
  const sxx = xc.reduce((a, b) => a + b * b, 0);
  const sy = new Float64Array(nV);
  const syy = new Float64Array(nV);
  const sxy = new Float64Array(nV);
  rows.forEach((i, k) => {
    const o = i * nV;
    for (let v = 0; v < nV; v++) {
      const y = Y[o + v];
      sy[v] += y;
      syy[v] += y * y;
      sxy[v] += xc[k] * y;
    }
  });
  const r = new Float64Array(nV);
  for (let v = 0; v < nV; v++) {
    const vyy = syy[v] - (sy[v] * sy[v]) / n;
    r[v] = vyy > 0 && sxx > 0 ? sxy[v] / Math.sqrt(sxx * vyy) : 0;
  }
  return r;
}

/** Critical |r| for a two-sided test at level alpha with n observations. */
export function criticalR(n: number, alpha: number): number {
  const t = tQuantile(1 - alpha / 2, n - 2);
  return t / Math.sqrt(n - 2 + t * t);
}

/** Two-sided p of a correlation r with n observations. */
export function pOfR(r: number, n: number): number {
  const t = (r * Math.sqrt(n - 2)) / Math.sqrt(Math.max(1e-12, 1 - r * r));
  return 2 * (1 - tCdf(Math.abs(t), n - 2));
}

export interface Selection {
  /** Selected vertices and the sign of their correlation in the selection data. */
  vertices: number[];
  sign: number[];
  /** True if no vertex passed the threshold and the top-k vertices by |r| were taken instead. */
  fallback: boolean;
}

/** Vertices whose |r| exceeds rCrit; if none, the k vertices with the largest |r|. */
export function selectVertices(r: ArrayLike<number>, rCrit: number, k = 10): Selection {
  const vertices: number[] = [];
  for (let v = 0; v < r.length; v++) if (Math.abs(r[v]) > rCrit) vertices.push(v);
  let fallback = false;
  if (!vertices.length) {
    fallback = true;
    const idx = Array.from({ length: r.length }, (_, v) => v).sort((a, b) => Math.abs(r[b]) - Math.abs(r[a]));
    vertices.push(...idx.slice(0, k));
  }
  return { vertices, sign: vertices.map((v) => (r[v] >= 0 ? 1 : -1)), fallback };
}

/** Mean of r over selected vertices, each flipped to the sign it had when selected (positive = same direction). */
export function alignedMean(r: ArrayLike<number>, sel: Selection): number {
  let s = 0;
  sel.vertices.forEach((v, j) => (s += sel.sign[j] * r[v]));
  return sel.vertices.length ? s / sel.vertices.length : NaN;
}

/** Each participant's mean value over selected vertices, sign-aligned (for scatter plots against the score). */
export function selectedScore(Y: ArrayLike<number>, nV: number, rows: number[], sel: Selection): number[] {
  return rows.map((i) => {
    let s = 0;
    sel.vertices.forEach((v, j) => (s += sel.sign[j] * Y[i * nV + v]));
    return s / Math.max(1, sel.vertices.length);
  });
}

/** Pearson correlation of two arrays. */
export function pearson(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  let ma = 0,
    mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i] / n;
    mb += b[i] / n;
  }
  let sab = 0,
    saa = 0,
    sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

/** Cohen's d (mean / sd) and one-sample t of each vertex over the listed rows. */
export function oneSampleD(Y: ArrayLike<number>, nV: number, rows: number[]): { d: Float64Array; t: Float64Array } {
  const n = rows.length;
  const s = new Float64Array(nV);
  const ss = new Float64Array(nV);
  for (const i of rows) {
    const o = i * nV;
    for (let v = 0; v < nV; v++) {
      s[v] += Y[o + v];
      ss[v] += Y[o + v] * Y[o + v];
    }
  }
  const d = new Float64Array(nV);
  const t = new Float64Array(nV);
  for (let v = 0; v < nV; v++) {
    const m = s[v] / n;
    const sd = Math.sqrt(Math.max(1e-20, (ss[v] - n * m * m) / (n - 1)));
    d[v] = m / sd;
    t[v] = d[v] * Math.sqrt(n);
  }
  return { d, t };
}

/**
 * Test–retest intraclass correlations of each vertex across participants, from two measurements (A and B, same
 * layout): ICC(3,1), consistency, and ICC(2,1), absolute agreement (Shrout & Fleiss, 1979).
 */
export function iccMaps(
  A: ArrayLike<number>,
  B: ArrayLike<number>,
  nV: number,
  rows: number[],
): { icc31: Float64Array; icc21: Float64Array } {
  const n = rows.length;
  const icc31 = new Float64Array(nV);
  const icc21 = new Float64Array(nV);
  const sa = new Float64Array(nV);
  const sb = new Float64Array(nV);
  for (const i of rows)
    for (let v = 0; v < nV; v++) {
      sa[v] += A[i * nV + v];
      sb[v] += B[i * nV + v];
    }
  for (let v = 0; v < nV; v++) {
    const ma = sa[v] / n;
    const mb = sb[v] / n;
    const gm = (ma + mb) / 2;
    let ssr = 0,
      sse = 0;
    for (const i of rows) {
      const a = A[i * nV + v];
      const b = B[i * nV + v];
      const sm = (a + b) / 2;
      ssr += 2 * (sm - gm) ** 2;
      sse += (a - sm - ma + gm) ** 2 + (b - sm - mb + gm) ** 2;
    }
    const msr = ssr / (n - 1);
    const mse = sse / (n - 1);
    const msc = n * ((ma - gm) ** 2 + (mb - gm) ** 2);
    icc31[v] = (msr - mse) / (msr + mse);
    icc21[v] = (msr - mse) / (msr + mse + (2 * (msc - mse)) / n);
  }
  return { icc31, icc21 };
}

/**
 * Similarity (Pearson r across vertices) of every participant's map A with every participant's map B, optionally
 * after subtracting the group mean map from each. R[i][j] compares A of rows[i] with B of rows[j].
 */
export function similarityMatrix(
  A: ArrayLike<number>,
  B: ArrayLike<number>,
  nV: number,
  rows: number[],
  removeGroupMean: boolean,
): number[][] {
  const n = rows.length;
  const gA = new Float64Array(nV);
  const gB = new Float64Array(nV);
  if (removeGroupMean)
    for (const i of rows)
      for (let v = 0; v < nV; v++) {
        gA[v] += A[i * nV + v] / n;
        gB[v] += B[i * nV + v] / n;
      }
  const unit = (M: ArrayLike<number>, g: Float64Array) =>
    rows.map((i) => {
      const x = new Float64Array(nV);
      let m = 0;
      for (let v = 0; v < nV; v++) {
        x[v] = M[i * nV + v] - g[v];
        m += x[v] / nV;
      }
      let ss = 0;
      for (let v = 0; v < nV; v++) {
        x[v] -= m;
        ss += x[v] * x[v];
      }
      const s = Math.sqrt(ss) || 1;
      for (let v = 0; v < nV; v++) x[v] /= s;
      return x;
    });
  const ua = unit(A, gA);
  const ub = unit(B, gB);
  return ua.map((a) =>
    ub.map((b) => {
      let s = 0;
      for (let v = 0; v < nV; v++) s += a[v] * b[v];
      return s;
    }),
  );
}

/** Identification accuracy: share of rows whose best match is the same participant (row-wise and column-wise). */
export function identification(R: number[][]): { rows: number; cols: number } {
  const n = R.length;
  let hr = 0,
    hc = 0;
  for (let i = 0; i < n; i++) {
    let bi = 0,
      bj = 0;
    for (let j = 0; j < n; j++) {
      if (R[i][j] > R[i][bi]) bi = j;
      if (R[j][i] > R[bj][i]) bj = j;
    }
    if (bi === i) hr++;
    if (bj === i) hc++;
  }
  return { rows: hr / n, cols: hc / n };
}

/** Median of an array. */
export function median(x: ArrayLike<number>): number {
  const s = Float64Array.from(x).sort();
  const n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN;
}

/**
 * Default (JZS) Bayes factor BF10 for a t test (Rouder et al., 2009): effect size δ ~ Cauchy(0, r) under H1,
 * δ = 0 under H0. For a one-sample test pass N = n and df = n − 1; for two samples N = n1·n2/(n1 + n2) and
 * df = n1 + n2 − 2. Integrates over g (δ ~ N(0, g r²), g ~ inverse-gamma(½, ½)) numerically on a log grid.
 */
export function jzsBf10(t: number, N: number, df: number, r = Math.SQRT1_2): number {
  const nu = df;
  // log of the H0 marginal likelihood (up to the shared constant).
  const l0 = (-(nu + 1) / 2) * Math.log(1 + (t * t) / nu);
  // ∫ (1+Ng)^-½ (1 + t²/((1+Ng)ν))^-(ν+1)/2 · r/√(2π) · g^-3/2 · e^{-r²/(2g)} dg, with g = e^u, dg = g du.
  const lo = -12;
  const hi = 12;
  const m = 480;
  const h = (hi - lo) / m;
  const logf = (u: number) => {
    const g = Math.exp(u);
    const a = 1 + N * g;
    return (
      -0.5 * Math.log(a) -
      ((nu + 1) / 2) * Math.log(1 + (t * t) / (a * nu)) +
      Math.log(r) -
      0.5 * Math.log(2 * Math.PI) -
      0.5 * u -
      (r * r) / (2 * g)
    );
  };
  // Simpson's rule on exp(logf - l0) for numerical safety.
  let s = 0;
  for (let k = 0; k <= m; k++) {
    const w = k === 0 || k === m ? 1 : k % 2 ? 4 : 2;
    s += w * Math.exp(logf(lo + k * h) - l0);
  }
  return (s * h) / 3;
}

/** Posterior probability of H1 from a Bayes factor and prior odds (H1:H0). */
export function posteriorH1(bf10: number, priorOdds = 1): number {
  const o = bf10 * priorOdds;
  return o / (1 + o);
}

/** Seeded random sample of k distinct items (partial Fisher–Yates). */
export function sample<T>(items: readonly T[], k: number, rand: () => number): T[] {
  const a = items.slice();
  const m = Math.min(k, a.length);
  for (let i = 0; i < m; i++) {
    const j = i + Math.floor(rand() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, m);
}
