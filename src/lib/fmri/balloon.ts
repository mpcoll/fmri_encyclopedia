/**
 * Balloon–Windkessel hemodynamic model (Buxton et al., 1998; Friston et al., 2000):
 * neural activity u(t) → vasodilatory signal s → blood inflow f → venous volume v and
 * deoxyhemoglobin content q → BOLD signal. Integrated with forward Euler.
 *
 * Default parameters are close to those used in dynamic causal modelling
 * (Stephan et al., 2007); the BOLD output equation uses the coefficients of
 * Friston et al. (2000).
 */
export interface BalloonParams {
  /** Neural efficacy: how strongly activity drives the vasodilatory signal (1/s). */
  efficacy: number;
  /** Rate of signal decay κ (1/s). */
  kappa: number;
  /** Rate of flow-dependent elimination γ (1/s). */
  gamma: number;
  /** Hemodynamic transit time τ (s). */
  tau: number;
  /** Grubb's exponent α (vessel stiffness). */
  alpha: number;
  /** Resting oxygen extraction fraction E0. */
  E0: number;
  /** Resting venous blood volume fraction V0. */
  V0: number;
}

export const BALLOON_DEFAULTS: BalloonParams = { efficacy: 0.3, kappa: 0.64, gamma: 0.32, tau: 2, alpha: 0.32, E0: 0.4, V0: 0.02 };

export interface BalloonResult {
  /** Vasodilatory signal. */
  s: Float64Array;
  /** Normalized blood inflow (1 = rest). */
  f: Float64Array;
  /** Normalized venous volume (1 = rest). */
  v: Float64Array;
  /** Normalized deoxyhemoglobin content (1 = rest). */
  q: Float64Array;
  /** BOLD signal change in percent. */
  bold: Float64Array;
}

export function simulateBalloon(u: ArrayLike<number>, dt: number, params: Partial<BalloonParams> = {}): BalloonResult {
  const p = { ...BALLOON_DEFAULTS, ...params };
  const n = u.length;
  const res: BalloonResult = {
    s: new Float64Array(n),
    f: new Float64Array(n),
    v: new Float64Array(n),
    q: new Float64Array(n),
    bold: new Float64Array(n),
  };
  const k1 = 7 * p.E0;
  const k2 = 2;
  const k3 = 2 * p.E0 - 0.2;
  let s = 0;
  let f = 1;
  let v = 1;
  let q = 1;
  for (let i = 0; i < n; i++) {
    res.s[i] = s;
    res.f[i] = f;
    res.v[i] = v;
    res.q[i] = q;
    res.bold[i] = 100 * p.V0 * (k1 * (1 - q) + k2 * (1 - q / v) + k3 * (1 - v));
    const fout = v ** (1 / p.alpha);
    const E = 1 - (1 - p.E0) ** (1 / f);
    const ds = p.efficacy * u[i] - p.kappa * s - p.gamma * (f - 1);
    const df = s;
    const dv = (f - fout) / p.tau;
    const dq = ((f * E) / p.E0 - (fout * q) / v) / p.tau;
    s += dt * ds;
    f = Math.max(1e-3, f + dt * df);
    v = Math.max(1e-3, v + dt * dv);
    q = Math.max(1e-3, q + dt * dq);
  }
  return res;
}
