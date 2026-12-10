/**
 * GLM helpers for the analysis demos: contrasts with standard errors and F tests, variance inflation,
 * orthogonalization, autocorrelation functions, Yule–Walker AR fits and prewhitened (GLS) fits, and
 * simple event sequences with trial-wise modulators.
 */
import { gram, invert, ols, type Column, type Fit } from './glm';
import { betaInc, tQuantile } from './stats';

/** Contrast estimate cᵀβ, its standard error and t. */
export function contrast(fit: Fit, c: number[]): { est: number; se: number; t: number } {
  const est = c.reduce((s, ci, i) => s + ci * fit.beta[i], 0);
  let q = 0;
  for (let i = 0; i < c.length; i++) for (let j = 0; j < c.length; j++) q += c[i] * fit.inv[i][j] * c[j];
  const se = Math.sqrt(fit.sigma2 * q);
  return { est, se, t: est / se };
}

/** F statistic for a matrix contrast C (rows are contrast vectors): (Cβ)ᵀ [C (XᵀX)⁻¹ Cᵀ]⁻¹ (Cβ) / (r σ²). */
export function fContrast(fit: Fit, C: number[][]): { F: number; df1: number; df2: number; p: number } {
  const r = C.length;
  const cb = C.map((c) => c.reduce((s, ci, i) => s + ci * fit.beta[i], 0));
  const M = C.map((ci) => C.map((cj) => ci.reduce((s, a, i) => s + a * cj.reduce((t, b, j) => t + fit.inv[i][j] * b, 0), 0)));
  const Mi = invert(M);
  if (!Mi) return { F: NaN, df1: r, df2: fit.df, p: NaN };
  let q = 0;
  for (let i = 0; i < r; i++) for (let j = 0; j < r; j++) q += cb[i] * Mi[i][j] * cb[j];
  const F = q / (r * fit.sigma2);
  return { F, df1: r, df2: fit.df, p: 1 - fCdf(F, r, fit.df) };
}

/** Cumulative distribution of the F distribution. */
export function fCdf(F: number, d1: number, d2: number): number {
  if (!(F > 0)) return 0;
  return betaInc((d1 * F) / (d1 * F + d2), d1 / 2, d2 / 2);
}

/** Residuals of y after least-squares projection on the columns of X. */
export function residualOn(y: ArrayLike<number>, X: Column[]): Float64Array {
  const n = y.length;
  const out = Float64Array.from(y);
  if (!X.length) return out;
  const fit = ols(X, y);
  for (let i = 0; i < n; i++) {
    let yh = 0;
    for (let j = 0; j < X.length; j++) yh += X[j][i] * fit.beta[j];
    out[i] -= yh;
  }
  return out;
}

/** Orthogonalize x with respect to the columns in `wrt` (Gram–Schmidt step, as SPM and FSL do on request). */
export const orthogonalize = (x: ArrayLike<number>, wrt: Column[]): Column => residualOn(x, wrt);

/** Variance inflation factor of column j: 1 / (1 − R²) of x_j regressed on the other columns. */
export function vif(X: Column[], j: number): number {
  const y = X[j];
  const others = X.filter((_, k) => k !== j);
  const r = residualOn(y, others);
  const m = y.reduce((s, v) => s + v, 0) / y.length;
  let ss = 0;
  let sr = 0;
  for (let i = 0; i < y.length; i++) {
    ss += (y[i] - m) ** 2;
    sr += r[i] ** 2;
  }
  return ss > 0 ? ss / Math.max(sr, 1e-12) : Infinity;
}

/** Sample autocorrelation function for lags 0…maxLag. */
export function acf(x: ArrayLike<number>, maxLag: number): number[] {
  const n = x.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += x[i] / n;
  let c0 = 0;
  for (let i = 0; i < n; i++) c0 += (x[i] - m) ** 2;
  const out: number[] = [];
  for (let k = 0; k <= maxLag; k++) {
    let c = 0;
    for (let i = k; i < n; i++) c += (x[i] - m) * (x[i - k] - m);
    out.push(c0 > 0 ? c / c0 : 0);
  }
  return out;
}

/** AR(p) coefficients from the Yule–Walker equations (Levinson–Durbin recursion). */
export function yuleWalker(x: ArrayLike<number>, order: number): number[] {
  const r = acf(x, order);
  let phi: number[] = [];
  let e = 1;
  for (let k = 1; k <= order; k++) {
    let acc = r[k];
    for (let j = 1; j < k; j++) acc -= phi[j - 1] * r[k - j];
    const kappa = e > 1e-12 ? acc / e : 0;
    const next = phi.slice();
    for (let j = 1; j < k; j++) next[j - 1] = phi[j - 1] - kappa * phi[k - j - 1];
    next.push(kappa);
    phi = next;
    e *= 1 - kappa * kappa;
  }
  return phi;
}

/** Apply the AR whitening filter e_t = x_t − Σ φ_k x_{t−k}; the first p samples are dropped. */
export function arWhiten(x: ArrayLike<number>, phi: number[]): Float64Array {
  const p = phi.length;
  const out = new Float64Array(x.length - p);
  for (let t = p; t < x.length; t++) {
    let v = x[t];
    for (let k = 1; k <= p; k++) v -= phi[k - 1] * x[t - k];
    out[t - p] = v;
  }
  return out;
}

/**
 * Prewhitened fit: OLS, AR(p) estimated from its residuals (or a fixed φ), then OLS on the whitened data
 * and design. Returns the whitened fit and the AR coefficients used.
 */
export function prewhitenedFit(X: Column[], y: ArrayLike<number>, order: number, fixedPhi?: number[]): { fit: Fit; phi: number[] } {
  let phi = fixedPhi;
  if (!phi) {
    const r = residualOn(y, X);
    phi = yuleWalker(r, order);
  }
  const Xw = X.map((x) => arWhiten(x, phi!));
  const yw = arWhiten(y, phi);
  const inv = invert(gram(Xw));
  if (!inv) throw new Error('singular design');
  return { fit: ols(Xw, yw, inv), phi };
}

/** AR(1) plus white noise: the simplest model that matches fMRI noise better than AR(1) alone. */
export function arPlusWhite(n: number, rho: number, sdAr: number, sdWhite: number, randn: () => number): Float64Array {
  const out = new Float64Array(n);
  let a = sdAr * randn();
  const innov = sdAr * Math.sqrt(1 - rho * rho);
  for (let i = 0; i < n; i++) {
    if (i) a = rho * a + innov * randn();
    out[i] = a + sdWhite * randn();
  }
  return out;
}

/** Mean and standard deviation of an array. */
export function meanSd(a: ArrayLike<number>): { mean: number; sd: number } {
  const n = a.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += a[i] / n;
  let s = 0;
  for (let i = 0; i < n; i++) s += (a[i] - m) ** 2;
  return { mean: m, sd: Math.sqrt(s / Math.max(1, n - 1)) };
}

export type NoiseMethod = 'ols' | 'ar1fixed' | 'ar1' | 'ar5';

/**
 * False-positive rates of a one-sided t test (α = 0.05) for a task regressor under pure noise,
 * for several noise models. Noise is AR(1) with coefficient `rho` plus white noise (fraction of the
 * variance `white`), optionally with a slow random-walk component. The design contains the task
 * regressor, cosine drifts (`nuis`) and a constant.
 */
export function nullFalsePositives(
  task: Column,
  nuis: Column[],
  opts: { rho: number; white: number; slow?: number; nSim: number; seed?: number; methods: NoiseMethod[]; randn: () => number },
): Record<NoiseMethod, number> {
  const n = task.length;
  const X = [task, ...nuis];
  const out = {} as Record<NoiseMethod, number>;
  const hits: Record<string, number> = {};
  opts.methods.forEach((m) => (hits[m] = 0));
  const invOls = invert(gram(X))!;
  const crit = (df: number) => tCritCache(df);
  const sdAr = Math.sqrt(1 - opts.white);
  const sdW = Math.sqrt(opts.white);
  const c = X.map((_, j) => (j === 0 ? 1 : 0));
  for (let s = 0; s < opts.nSim; s++) {
    const y = arPlusWhite(n, opts.rho, sdAr, sdW, opts.randn);
    if (opts.slow) {
      let w = 0;
      for (let i = 0; i < n; i++) {
        w += opts.slow * opts.randn();
        y[i] += w;
      }
    }
    for (const m of opts.methods) {
      let fit: Fit;
      if (m === 'ols') fit = ols(X, y, invOls);
      else if (m === 'ar1fixed') fit = prewhitenedFit(X, y, 1, [0.2]).fit;
      else fit = prewhitenedFit(X, y, m === 'ar1' ? 1 : 5).fit;
      if (contrast(fit, c).t > crit(fit.df)) hits[m]++;
    }
  }
  opts.methods.forEach((m) => (out[m] = hits[m] / opts.nSim));
  return out;
}

const tCrit: Record<number, number> = {};
function tCritCache(df: number): number {
  if (!(df in tCrit)) tCrit[df] = tQuantile(0.95, df);
  return tCrit[df];
}
