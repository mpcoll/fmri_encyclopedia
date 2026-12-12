/**
 * A small dynamic causal model (DCM) of the attention-to-visual-motion study (Büchel & Friston, 1997; Friston et
 * al., 2003; Stephan et al., 2008), for the DCM page's demos.
 *
 * Three regions (V1, V5, SPC) and three inputs (Photic, Motion, Attention) on the study's block design (360 scans,
 * TR 3.22 s). Neural states follow the bilinear state equation dx/dt = (A + Σ u_j B_j + Σ x_k D_k) x + C u
 * (integrated with fourth-order Runge–Kutta), and each region's activity drives the balloon model of balloon.ts
 * (forward Euler, fixed haemodynamic parameters). Models differ only in where attention acts.
 *
 * Inversion is a simplified version of what SPM does: maximum a posteriori estimation with Gaussian shrinkage
 * priors, Levenberg–Marquardt steps on a finite-difference Jacobian, a point estimate of each region's noise
 * variance, and a Laplace approximation to the log evidence (accuracy minus complexity). It is not SPM: no
 * hidden-state noise, no estimated haemodynamics, no hyperpriors on the noise, white observation noise.
 */
import { BALLOON_DEFAULTS } from './balloon';
import { cosineDrift, rng } from './glm';
import { logGamma } from './hrf';
import { betaInc } from './stats';

// ---------------------------------------------------------------------------------------------------------
// Design
// ---------------------------------------------------------------------------------------------------------

export const DCM_TR = 3.22;
export const DCM_SCANS = 360;
/** Integration steps per scan (dt = TR / 8 ≈ 0.4 s). */
export const DCM_SUB = 8;
export const REGIONS = ['V1', 'V5', 'SPC'] as const;
export const INPUTS = ['Photic', 'Motion', 'Attention'] as const;

export type BlockKind = 'S' | 'N' | 'A';
export interface AttentionDesign {
  tr: number;
  n: number;
  /** One value (0 or 1) per scan for each input. */
  photic: Float64Array;
  motion: Float64Array;
  attention: Float64Array;
  /** 10-scan blocks: stationary dots (S), motion without attention (N), attention to motion (A). */
  blocks: { start: number; kind: BlockKind }[];
}

/**
 * Block onsets (0-based scan indices after the dummy scans were removed) of the study as distributed with SPM's
 * DCM tutorial: four sessions of F A F N F A F N S (A and N swapped in sessions 3 and 4), concatenated.
 */
export const BLOCK_STARTS: Record<BlockKind, number[]> = {
  S: [80, 170, 260, 350],
  N: [30, 70, 120, 160, 190, 230, 280, 320],
  A: [10, 50, 100, 140, 210, 250, 300, 340],
};

export function attentionDesign(): AttentionDesign {
  const n = DCM_SCANS;
  const photic = new Float64Array(n);
  const motion = new Float64Array(n);
  const attention = new Float64Array(n);
  const blocks: { start: number; kind: BlockKind }[] = [];
  for (const kind of ['S', 'N', 'A'] as BlockKind[])
    for (const s of BLOCK_STARTS[kind]) {
      blocks.push({ start: s, kind });
      for (let i = s; i < s + 10 && i < n; i++) {
        photic[i] = 1;
        if (kind !== 'S') motion[i] = 1;
        if (kind === 'A') attention[i] = 1;
      }
    }
  blocks.sort((a, b) => a.start - b.start);
  return { tr: DCM_TR, n, photic, motion, attention, blocks };
}

// ---------------------------------------------------------------------------------------------------------
// Model space
// ---------------------------------------------------------------------------------------------------------

export type DcmModelId = 'fwd' | 'bwd' | 'both' | 'none' | 'gate';
export type DcmFamily = 'forward' | 'backward' | 'both';

export interface DcmModel {
  id: DcmModelId;
  label: string;
  /** What attention does in this model. */
  desc: string;
  /** Attention modulates V1 → V5. */
  attFwd: boolean;
  /** Attention modulates SPC → V5. */
  attBwd: boolean;
  /** SPC activity gates V1 → V5 (nonlinear DCM). */
  gate: boolean;
  /** The connection through which attention changes V5. */
  family: DcmFamily;
}

export const DCM_MODELS: DcmModel[] = [
  { id: 'fwd', label: 'Forward', desc: 'attention modulates V1 → V5', attFwd: true, attBwd: false, gate: false, family: 'forward' },
  { id: 'bwd', label: 'Backward', desc: 'attention modulates SPC → V5', attFwd: false, attBwd: true, gate: false, family: 'backward' },
  { id: 'both', label: 'Both', desc: 'attention modulates V1 → V5 and SPC → V5', attFwd: true, attBwd: true, gate: false, family: 'both' },
  {
    id: 'none',
    label: 'No modulation',
    desc: 'attention changes no connection',
    attFwd: false,
    attBwd: false,
    gate: false,
    family: 'backward',
  },
  {
    id: 'gate',
    label: 'Gating',
    desc: 'SPC activity gates V1 → V5 (nonlinear)',
    attFwd: false,
    attBwd: false,
    gate: true,
    family: 'forward',
  },
];

/**
 * Families: the route by which attention changes V5. Forward: the V1 → V5 connection becomes stronger (modulated
 * by attention, or gated by SPC). Backward: the change arrives from SPC (a modulated SPC → V5 connection, or the
 * fixed one carrying SPC's attention-driven activity). Both: the two connections are modulated.
 */
export const FAMILIES: { id: DcmFamily; label: string }[] = [
  { id: 'forward', label: 'forward route' },
  { id: 'backward', label: 'backward route' },
  { id: 'both', label: 'both' },
];

export const modelById = (id: DcmModelId) => DCM_MODELS.find((m) => m.id === id)!;

export type ParamKind = 'A' | 'B' | 'C' | 'D' | 'H';
export interface ParamDef {
  key: string;
  label: string;
  kind: ParamKind;
  /** Target and source region (0 V1, 1 V5, 2 SPC); for C, source is the input; for H, the region (−1: all). */
  to: number;
  from: number;
  /** Modulating input (B) or gating region (D). */
  by?: number;
  priorVar: number;
}

/**
 * Prior variances: fixed connections N(0, 1/4); modulations, gating and driving inputs N(0, 1); haemodynamic
 * parameters (log scale factors) N(0, 1/256), as in SPM12's spm_dcm_fmri_priors.
 */
export const PRIOR_VAR: Record<ParamKind, number> = { A: 0.25, B: 1, C: 1, D: 1, H: 1 / 256 };

/**
 * Haemodynamics. 'fixed': the balloon model of balloon.ts with its default parameters (the simulations). 'spm':
 * SPM12's haemodynamic and BOLD signal equations (spm_fx_fmri, spm_gx_fmri) at their prior means. 'estimated':
 * the same equations with SPM12's free haemodynamic parameters estimated with the connections: a transit time for
 * each region, and one signal decay and one ratio of intra- to extravascular signal (ε) shared by all regions.
 */
export type Hemo = 'fixed' | 'spm' | 'estimated';
/** Self-connections are fixed at this rate (1/s): a time constant of 1 s. */
export const SELF = -0.5;

const P = (key: string, label: string, kind: ParamKind, to: number, from: number, by?: number): ParamDef => ({
  key,
  label,
  kind,
  to,
  from,
  by,
  priorVar: PRIOR_VAR[kind],
});

/** Free parameters of a model, in a fixed order (the haemodynamic ones last, when estimated). */
export function modelParams(m: DcmModel, hemo: Hemo = 'fixed'): ParamDef[] {
  const out = [
    P('a21', 'V1 → V5', 'A', 1, 0),
    P('a12', 'V5 → V1', 'A', 0, 1),
    P('a32', 'V5 → SPC', 'A', 2, 1),
    P('a23', 'SPC → V5', 'A', 1, 2),
    P('c11', 'Photic → V1', 'C', 0, 0),
    P('bm21', 'Motion on V1 → V5', 'B', 1, 0, 1),
    // Attention drives SPC in every model (as in models 3 and 4 of Stephan et al., 2008).
    P('c33', 'Attention → SPC', 'C', 2, 2),
  ];
  if (m.attFwd) out.push(P('ba21', 'Attention on V1 → V5', 'B', 1, 0, 2));
  if (m.attBwd) out.push(P('ba23', 'Attention on SPC → V5', 'B', 1, 2, 2));
  if (m.gate) out.push(P('d21', 'SPC gates V1 → V5', 'D', 1, 0, 2));
  if (hemo === 'estimated')
    out.push(
      P('tt1', 'Transit time, V1 (log factor)', 'H', 0, 0),
      P('tt2', 'Transit time, V5 (log factor)', 'H', 1, 1),
      P('tt3', 'Transit time, SPC (log factor)', 'H', 2, 2),
      P('decay', 'Signal decay (log factor)', 'H', -1, -1),
      P('eps', 'ε (log factor)', 'H', -1, -1),
    );
  return out;
}

/** SPM12's haemodynamic constants (spm_fx_fmri: H) and BOLD signal constants (spm_gx_fmri). */
export const SPM_HEMO = { kappa: 0.64, gamma: 0.32, tau: 2, alpha: 0.32, E0: 0.4, TE: 0.04, V0: 4, r0: 25, nu0: 40.3 };

/** The parameters that carry attention's effect (shown in the demo). */
export const isAttentionParam = (p: ParamDef) => p.key === 'ba21' || p.key === 'ba23' || p.key === 'd21';

/** Parameter values used to simulate data (the common part, then each model's attention parameters). */
export const TRUE_COMMON: Record<string, number> = { a21: 0.15, a12: 0.05, a32: 0.25, a23: 0.1, c11: 0.5, bm21: 0.2, c33: 0.15 };
export const TRUE_ATT: Record<DcmModelId, Record<string, number>> = {
  fwd: { ba21: 0.2 },
  bwd: { ba23: 0.25 },
  both: { ba21: 0.1, ba23: 0.125 },
  none: {},
  gate: { d21: 0.25 },
};

export function trueTheta(m: DcmModel): Float64Array {
  return Float64Array.from(modelParams(m), (p) => TRUE_COMMON[p.key] ?? TRUE_ATT[m.id][p.key] ?? 0);
}

// ---------------------------------------------------------------------------------------------------------
// Forward model
// ---------------------------------------------------------------------------------------------------------

interface Mats {
  A: Float64Array; // 9, row-major [to * 3 + from]
  B: Float64Array[]; // per input
  C: Float64Array; // [to * 3 + input]
  D: Float64Array[] | null; // per gating region
  /** SPM12 haemodynamics with these log scale factors (null: the fixed balloon model). */
  hemo: { transit: Float64Array; decay: number; eps: number } | null;
}

function buildMats(defs: ParamDef[], theta: ArrayLike<number>, hemo: Hemo = 'fixed'): Mats {
  const A = new Float64Array(9);
  A[0] = A[4] = A[8] = SELF;
  const B = [new Float64Array(9), new Float64Array(9), new Float64Array(9)];
  const C = new Float64Array(9);
  let D: Float64Array[] | null = null;
  const H = hemo === 'fixed' ? null : { transit: new Float64Array(3), decay: 0, eps: 0 };
  defs.forEach((p, k) => {
    const v = theta[k];
    const ix = p.to * 3 + p.from;
    if (p.kind === 'H') {
      if (p.key === 'decay') H!.decay = v;
      else if (p.key === 'eps') H!.eps = v;
      else H!.transit[p.to] = v;
    } else if (p.kind === 'A') A[ix] += v;
    else if (p.kind === 'B') B[p.by!][ix] += v;
    else if (p.kind === 'C') C[ix] += v;
    else {
      D ??= [new Float64Array(9), new Float64Array(9), new Float64Array(9)];
      D[p.by!][ix] += v;
    }
  });
  return { A, B, C, D, hemo: H };
}

export interface DcmSim {
  /** Sampled BOLD (% signal change), one array of n scans per region. */
  bold: Float64Array[];
  /** Neural states at every integration step (n × DCM_SUB values per region; only when requested). */
  neural?: Float64Array[];
}

/**
 * Predicted BOLD of the three regions for parameters theta of model m. Neural states: RK4 with inputs constant
 * within each scan; haemodynamics: the balloon model with the default parameters, forward Euler at the same step.
 * Each scan is sampled at its midpoint.
 */
export function simulateDcmBold(
  m: DcmModel,
  theta: ArrayLike<number>,
  d: AttentionDesign,
  keepNeural = false,
  hemo: Hemo = 'fixed',
): DcmSim {
  return simulateMats(buildMats(modelParams(m, hemo), theta, hemo), d, keepNeural);
}

function simulateMats(M: Mats, d: AttentionDesign, keepNeural: boolean): DcmSim {
  const n = d.n;
  const dt = d.tr / DCM_SUB;
  const half = DCM_SUB / 2;
  const bold = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  const neural = keepNeural ? [0, 1, 2].map(() => new Float64Array(n * DCM_SUB)) : undefined;
  // Haemodynamic constants: the fixed balloon model, or SPM12's (efficacy 1, per-region transit times, BOLD
  // signal y = V0 (k1 (1 − q) + k2 (1 − q/v) + k3 (1 − v)) with V0 already in percent).
  const H = M.hemo;
  const efficacy = H ? 1 : BALLOON_DEFAULTS.efficacy;
  const gamma = H ? SPM_HEMO.gamma : BALLOON_DEFAULTS.gamma;
  const alpha = H ? SPM_HEMO.alpha : BALLOON_DEFAULTS.alpha;
  const E0 = H ? SPM_HEMO.E0 : BALLOON_DEFAULTS.E0;
  const kappa = H ? SPM_HEMO.kappa * Math.exp(H.decay) : BALLOON_DEFAULTS.kappa;
  const tauR = [0, 1, 2].map((r) => (H ? SPM_HEMO.tau * Math.exp(H.transit[r]) : BALLOON_DEFAULTS.tau));
  const ep = H ? Math.exp(H.eps) : 0;
  const gain = H ? SPM_HEMO.V0 : 100 * BALLOON_DEFAULTS.V0;
  const k1 = H ? 4.3 * SPM_HEMO.nu0 * E0 * SPM_HEMO.TE : 7 * E0;
  const k2 = H ? ep * SPM_HEMO.r0 * E0 * SPM_HEMO.TE : 2;
  const k3 = H ? 1 - ep : 2 * E0 - 0.2;
  const invAlpha = 1 / alpha;
  const lnE = Math.log(1 - E0);
  const x = new Float64Array(3);
  const s = new Float64Array(3);
  const f = new Float64Array([1, 1, 1]);
  const v = new Float64Array([1, 1, 1]);
  const q = new Float64Array([1, 1, 1]);
  const J = new Float64Array(9);
  const cu = new Float64Array(3);
  const k1x = new Float64Array(3);
  const k2x = new Float64Array(3);
  const k3x = new Float64Array(3);
  const k4x = new Float64Array(3);
  const tmp = new Float64Array(3);
  const D = M.D;
  const deriv = (xx: Float64Array, out: Float64Array) => {
    for (let i = 0; i < 3; i++) {
      let acc = cu[i];
      for (let j = 0; j < 3; j++) {
        let g = J[i * 3 + j];
        if (D) g += xx[0] * D[0][i * 3 + j] + xx[1] * D[1][i * 3 + j] + xx[2] * D[2][i * 3 + j];
        acc += g * xx[j];
      }
      out[i] = acc;
    }
  };
  let lastKey = -1;
  for (let t = 0; t < n; t++) {
    const u0 = d.photic[t];
    const u1 = d.motion[t];
    const u2 = d.attention[t];
    const key = u0 + 2 * u1 + 4 * u2;
    if (key !== lastKey) {
      for (let k = 0; k < 9; k++) J[k] = M.A[k] + u0 * M.B[0][k] + u1 * M.B[1][k] + u2 * M.B[2][k];
      for (let i = 0; i < 3; i++) cu[i] = M.C[i * 3] * u0 + M.C[i * 3 + 1] * u1 + M.C[i * 3 + 2] * u2;
      lastKey = key;
    }
    for (let st = 0; st < DCM_SUB; st++) {
      if (st === half) for (let r = 0; r < 3; r++) bold[r][t] = gain * (k1 * (1 - q[r]) + k2 * (1 - q[r] / v[r]) + k3 * (1 - v[r]));
      if (neural) for (let r = 0; r < 3; r++) neural[r][t * DCM_SUB + st] = x[r];
      // Haemodynamics driven by the neural state at the start of the step (as in simulateBalloon).
      for (let r = 0; r < 3; r++) {
        const fout = Math.exp(Math.log(v[r]) * invAlpha);
        const E = 1 - Math.exp(lnE / f[r]);
        const ds = efficacy * x[r] - kappa * s[r] - gamma * (f[r] - 1);
        const dv = (f[r] - fout) / tauR[r];
        const dq = ((f[r] * E) / E0 - (fout * q[r]) / v[r]) / tauR[r];
        const fr = f[r] + dt * s[r];
        s[r] += dt * ds;
        f[r] = fr > 1e-3 ? fr : 1e-3;
        const vr = v[r] + dt * dv;
        v[r] = vr > 1e-3 ? vr : 1e-3;
        const qr = q[r] + dt * dq;
        q[r] = qr > 1e-3 ? qr : 1e-3;
      }
      // Neural states: classical RK4.
      deriv(x, k1x);
      for (let i = 0; i < 3; i++) tmp[i] = x[i] + 0.5 * dt * k1x[i];
      deriv(tmp, k2x);
      for (let i = 0; i < 3; i++) tmp[i] = x[i] + 0.5 * dt * k2x[i];
      deriv(tmp, k3x);
      for (let i = 0; i < 3; i++) tmp[i] = x[i] + dt * k3x[i];
      deriv(tmp, k4x);
      for (let i = 0; i < 3; i++) {
        const nx = x[i] + (dt / 6) * (k1x[i] + 2 * k2x[i] + 2 * k3x[i] + k4x[i]);
        // Guard against runaway excitation during the search (an unstable proposal then fits badly and is rejected).
        x[i] = Number.isFinite(nx) ? Math.max(-50, Math.min(50, nx)) : 50;
      }
    }
  }
  return { bold, neural };
}

// ---------------------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------------------

export interface SessionOpts {
  truth: DcmModelId;
  /** Noise SD as a multiple of each region's signal SD. */
  noise: number;
  seed: number;
  /** Between-participant variability: each true parameter is multiplied by (1 + jitter · z), z ~ N(0, 1). */
  jitter?: number;
}

export interface Session {
  y: Float64Array[];
  clean: Float64Array[];
  theta: Float64Array;
}

let designCache: AttentionDesign | null = null;
export const dcmDesign = () => (designCache ??= attentionDesign());

function sdOf(x: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < x.length; i++) m += x[i];
  m /= x.length;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2;
  return Math.sqrt(s / x.length);
}

/** One simulated session: the true model's BOLD plus white noise scaled to each region's signal SD. */
export function simulateSession(o: SessionOpts): Session {
  const d = dcmDesign();
  const m = modelById(o.truth);
  const { randn } = rng(o.seed);
  const theta = trueTheta(m);
  if (o.jitter) for (let k = 0; k < theta.length; k++) theta[k] *= 1 + o.jitter * randn();
  const clean = simulateDcmBold(m, theta, d).bold;
  const y = clean.map((c) => {
    const sd = o.noise * sdOf(c);
    return Float64Array.from(c, (v) => v + sd * randn());
  });
  return { y, clean, theta };
}

// ---------------------------------------------------------------------------------------------------------
// Inversion
// ---------------------------------------------------------------------------------------------------------

/** Confounds removed from data and predictions: the mean and a cosine drift basis (high-pass 1/128 Hz). */
const DRIFT = cosineDrift(DCM_SCANS, DCM_TR, 1 / 128);
/** Degrees of freedom per region after the confounds. */
export const DCM_DF = DCM_SCANS - 1 - DRIFT.length;

/** Remove the mean and the (orthonormal) cosine drifts. */
export function removeConfounds(y: ArrayLike<number>): Float64Array {
  const n = y.length;
  const out = Float64Array.from(y);
  let m = 0;
  for (let i = 0; i < n; i++) m += out[i];
  m /= n;
  for (let i = 0; i < n; i++) out[i] -= m;
  for (const c of DRIFT) {
    let b = 0;
    for (let i = 0; i < n; i++) b += c[i] * out[i];
    for (let i = 0; i < n; i++) out[i] -= b * c[i];
  }
  return out;
}

export interface DcmFit {
  model: DcmModelId;
  params: ParamDef[];
  theta: Float64Array;
  /** Posterior SDs (Laplace). */
  sd: Float64Array;
  /** Approximate log evidence F = accuracy − complexity. */
  F: number;
  accuracy: number;
  complexity: number;
  /** Fitted BOLD with confounds removed, per region. */
  fit: Float64Array[];
  /** Estimated noise variance per region. */
  sigma2: Float64Array;
  /** Posterior covariance of the parameters (Laplace). */
  cov: number[][];
  iterations: number;
}

/** Solve a symmetric positive definite system by Cholesky; returns the solution and log|M|, or null. */
function cholSolve(M: number[][], b: number[]): { x: number[]; logDet: number; inv: number[][] } | null {
  const n = b.length;
  const L = M.map((r) => r.map(() => 0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = M[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (!(s > 0)) return null;
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  const solve = (rhs: number[]) => {
    const z = rhs.slice();
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < i; k++) z[i] -= L[i][k] * z[k];
      z[i] /= L[i][i];
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let k = i + 1; k < n; k++) z[i] -= L[k][i] * z[k];
      z[i] /= L[i][i];
    }
    return z;
  };
  let logDet = 0;
  for (let i = 0; i < n; i++) logDet += 2 * Math.log(L[i][i]);
  const inv = Array.from({ length: n }, (_, j) => solve(Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))));
  return { x: solve(b), logDet, inv };
}

export interface FitOpts {
  maxIter?: number;
  /** Haemodynamic model (default 'fixed'). */
  hemo?: Hemo;
  /** Starting point; defaults to a neutral point (connections 0.1, inputs 0.5, modulations 0). */
  start?: ArrayLike<number>;
}

const FD_STEP = 1e-4;

/**
 * Invert model m for data y (three regions): MAP estimate by Levenberg–Marquardt on the log joint, with each
 * region's noise variance re-estimated from its residuals after every accepted step, then the Laplace
 * approximation to the log evidence at the optimum.
 */
export function fitDcm(m: DcmModel, y: Float64Array[], opts: FitOpts = {}): DcmFit {
  const d = dcmDesign();
  const hemo = opts.hemo ?? 'fixed';
  const defs = modelParams(m, hemo);
  const np = defs.length;
  const n = d.n;
  const ry = y.map(removeConfounds);
  const prec = defs.map((p) => 1 / p.priorVar);
  const theta = opts.start
    ? Float64Array.from(opts.start)
    : Float64Array.from(defs, (p) => (p.kind === 'A' ? 0.1 : p.kind === 'C' ? 0.5 : 0));

  const predict = (th: ArrayLike<number>) => simulateMats(buildMats(defs, th, hemo), d, false).bold.map(removeConfounds);
  const rssOf = (pr: Float64Array[]) =>
    pr.map((p, r) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += (ry[r][i] - p[i]) ** 2;
      return s;
    });
  const sig2 = (rss: number[]) => Float64Array.from(rss, (s) => Math.max(s / DCM_DF, 1e-10));
  const logJoint = (rss: number[], s2: Float64Array, th: ArrayLike<number>) => {
    let L = 0;
    for (let r = 0; r < 3; r++) L -= (0.5 * rss[r]) / s2[r];
    for (let k = 0; k < np; k++) L -= 0.5 * prec[k] * th[k] ** 2;
    return L;
  };
  const jacobian = (th: Float64Array, base: Float64Array[]) => {
    const Jc: Float64Array[][] = [];
    for (let k = 0; k < np; k++) {
      const t2 = Float64Array.from(th);
      t2[k] += FD_STEP;
      const p2 = predict(t2);
      Jc.push(p2.map((p, r) => Float64Array.from(p, (v, i) => (v - base[r][i]) / FD_STEP)));
    }
    return Jc; // Jc[k][r][i]
  };
  const normal = (Jc: Float64Array[][], s2: Float64Array) => {
    const H = Array.from({ length: np }, () => new Array<number>(np).fill(0));
    for (let a = 0; a < np; a++)
      for (let b = a; b < np; b++) {
        let s = 0;
        for (let r = 0; r < 3; r++) {
          const ja = Jc[a][r];
          const jb = Jc[b][r];
          let t = 0;
          for (let i = 0; i < n; i++) t += ja[i] * jb[i];
          s += t / s2[r];
        }
        H[a][b] = H[b][a] = s;
      }
    return H;
  };

  let pred = predict(theta);
  let rss = rssOf(pred);
  let s2 = sig2(rss);
  let lambda = 0.1;
  const maxIter = opts.maxIter ?? 40;
  let it = 0;
  let Jc = jacobian(theta, pred);
  for (; it < maxIter; it++) {
    const H = normal(Jc, s2);
    const g = new Array<number>(np).fill(0);
    for (let k = 0; k < np; k++) {
      let s = 0;
      for (let r = 0; r < 3; r++) {
        let t = 0;
        for (let i = 0; i < n; i++) t += Jc[k][r][i] * (ry[r][i] - pred[r][i]);
        s += t / s2[r];
      }
      g[k] = s - prec[k] * theta[k];
    }
    const L0 = logJoint(rss, s2, theta);
    let gain = 0;
    for (let tries = 0; tries < 8 && gain <= 0; tries++) {
      const M = H.map((row, a) => row.map((v, b) => v + (a === b ? prec[a] + lambda * (H[a][a] + prec[a]) : 0)));
      const sol = cholSolve(M, g);
      if (!sol) {
        lambda *= 10;
        continue;
      }
      const t2 = Float64Array.from(theta, (v, k) => v + sol.x[k]);
      const p2 = predict(t2);
      const r2 = rssOf(p2);
      const L1 = logJoint(r2, s2, t2);
      if (Number.isFinite(L1) && L1 > L0) {
        gain = L1 - L0;
        theta.set(t2);
        pred = p2;
        rss = r2;
        s2 = sig2(rss);
        lambda = Math.max(lambda / 10, 1e-6);
        Jc = jacobian(theta, pred);
      } else lambda *= 10;
    }
    // Stop when no step improves the objective, or the last one barely did.
    if (gain < 1e-2) {
      it++;
      break;
    }
  }

  // Laplace approximation at the optimum.
  const H = normal(Jc, s2);
  const Hp = H.map((row, a) => row.map((v, b) => v + (a === b ? prec[a] : 0)));
  const sol = cholSolve(Hp, new Array<number>(np).fill(0));
  const postCov = sol ? sol.inv : Hp.map((r, a) => r.map((_, b) => (a === b ? 1 / Hp[a][a] : 0)));
  const logDetPost = sol ? -sol.logDet : -Hp.reduce((s, r, a) => s + Math.log(r[a]), 0);
  let accuracy = 0;
  for (let r = 0; r < 3; r++) accuracy -= 0.5 * (DCM_DF * Math.log(2 * Math.PI * s2[r]) + rss[r] / s2[r]);
  let quad = 0;
  let logDetPrior = 0;
  for (let k = 0; k < np; k++) {
    quad += prec[k] * theta[k] ** 2;
    logDetPrior += Math.log(defs[k].priorVar);
  }
  const complexity = 0.5 * quad + 0.5 * (logDetPrior - logDetPost);
  return {
    model: m.id,
    params: defs,
    theta,
    sd: Float64Array.from(postCov, (r, k) => Math.sqrt(Math.max(r[k], 0))),
    F: accuracy - complexity,
    accuracy,
    complexity,
    fit: pred,
    sigma2: s2,
    cov: postCov,
    iterations: it,
  };
}

/** Posterior correlation between two parameters of a fit, by key. */
export function posteriorCorr(f: DcmFit, a: string, b: string): number {
  const i = f.params.findIndex((p) => p.key === a);
  const j = f.params.findIndex((p) => p.key === b);
  return f.cov[i][j] / Math.sqrt(f.cov[i][i] * f.cov[j][j]);
}

// ---------------------------------------------------------------------------------------------------------
// Model comparison
// ---------------------------------------------------------------------------------------------------------

/** Posterior model probabilities from log evidences under a uniform prior over models. */
export function posteriorProbs(F: number[]): number[] {
  const mx = Math.max(...F);
  const w = F.map((f) => Math.exp(f - mx));
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((v) => v / s);
}

/**
 * Family log evidence: the log of the mean evidence of its members, i.e. a uniform prior within the family
 * (Penny et al., 2010).
 */
export function familyLogEvidence(models: DcmModel[], F: number[]): Partial<Record<DcmFamily, number>> {
  const out: Partial<Record<DcmFamily, number>> = {};
  for (const { id } of FAMILIES) {
    const f = F.filter((_, k) => models[k].family === id);
    if (!f.length) continue;
    const mx = Math.max(...f);
    out[id] = mx + Math.log(f.reduce((s, v) => s + Math.exp(v - mx), 0) / f.length);
  }
  return out;
}

/** Family posterior probabilities with a uniform prior over families (and over models within each family). */
export function familyProbs(models: DcmModel[], F: number[]): Record<DcmFamily, number> {
  const le = familyLogEvidence(models, F);
  const ids = Object.keys(le) as DcmFamily[];
  const p = posteriorProbs(ids.map((id) => le[id]!));
  const out = { forward: 0, backward: 0, both: 0 } as Record<DcmFamily, number>;
  ids.forEach((id, k) => (out[id] = p[k]));
  return out;
}

/** Starting point for model m: the shared parameters of a fit of the model without modulation, 0 for the rest. */
export function warmStart(m: DcmModel, base: DcmFit, hemo: Hemo = 'fixed'): number[] {
  const common = new Map(base.params.map((p, k) => [p.key, base.theta[k]]));
  return modelParams(m, hemo).map((p) => common.get(p.key) ?? 0);
}

/**
 * Fit several models to the same data. The model without attentional modulation is fitted first, and its
 * estimates of the shared parameters start the search for the others (a warm start: it saves iterations; the
 * objective is unchanged).
 */
export function fitModels(models: DcmModel[], y: Float64Array[], fitOpts: FitOpts = {}): DcmFit[] {
  const base = fitDcm(modelById('none'), y, fitOpts);
  return models.map((m) => (m.id === 'none' ? base : fitDcm(m, y, { ...fitOpts, start: warmStart(m, base, fitOpts.hemo) })));
}

export interface SessionResult {
  session: Session;
  fits: DcmFit[];
  F: number[];
  post: number[];
  fam: Record<DcmFamily, number>;
}

/** Simulate one session and fit every model in `models` (default: the whole model space). */
export function runSession(o: SessionOpts, models: DcmModel[] = DCM_MODELS, fitOpts: FitOpts = {}): SessionResult {
  const session = simulateSession(o);
  const fits = fitModels(models, session.y, fitOpts);
  const F = fits.map((f) => f.F);
  return { session, fits, F, post: posteriorProbs(F), fam: familyProbs(models, F) };
}

/** Summary of one session's comparison relative to the true model (used by the tallies). */
export interface SessionScore {
  /** The true model has the highest log evidence. */
  win: boolean;
  /** Posterior probability of the true model. */
  post: number;
  /**
   * Log Bayes factor for the true route: the forward against the backward family (or the reverse) when the true
   * model is in one of them; the "both" family against the better of the two otherwise.
   */
  routeLogBF: number;
}

export function scoreSession(truth: DcmModelId, F: number[], models: DcmModel[] = DCM_MODELS): SessionScore {
  const ti = models.findIndex((m) => m.id === truth);
  const fam = models[ti].family;
  const le = familyLogEvidence(models, F);
  const routeLogBF =
    fam === 'forward'
      ? le.forward! - le.backward!
      : fam === 'backward'
        ? le.backward! - le.forward!
        : le.both! - Math.max(le.forward!, le.backward!);
  return { win: F[ti] === Math.max(...F), post: posteriorProbs(F)[ti], routeLogBF };
}

export interface SessionTally {
  n: number;
  /** Sessions in which the true model has the highest log evidence. */
  wins: number;
  /** Sum of the true model's posterior probabilities. */
  sumPost: number;
  /** Sessions with strong evidence (log BF > 3) for the true route. */
  routeStrong: number;
  /** Sessions with strong evidence against it. */
  routeWrong: number;
  /** Sum of the route log Bayes factors. */
  sumRouteLogBF: number;
}

export const emptyTally = (): SessionTally => ({ n: 0, wins: 0, sumPost: 0, routeStrong: 0, routeWrong: 0, sumRouteLogBF: 0 });

export function addScore(t: SessionTally, s: SessionScore): SessionTally {
  return {
    n: t.n + 1,
    wins: t.wins + (s.win ? 1 : 0),
    sumPost: t.sumPost + s.post,
    routeStrong: t.routeStrong + (s.routeLogBF > 3 ? 1 : 0),
    routeWrong: t.routeWrong + (s.routeLogBF < -3 ? 1 : 0),
    sumRouteLogBF: t.sumRouteLogBF + s.routeLogBF,
  };
}

/** The session shown in the demo; tallies use other seeds. */
export const SESSION_SEED = 101;
/** Seed of the k-th session of a tally. */
export const tallySeed = (k: number) => 1000 + 37 * k;

/** Score of the k-th simulated session of a tally. */
export function tallyScore(truth: DcmModelId, noise: number, k: number): SessionScore {
  return scoreSession(truth, runSession({ truth, noise, seed: tallySeed(k) }).F);
}

export function sessionTally(truth: DcmModelId, noise: number, count: number, start = 0): SessionTally {
  let t = emptyTally();
  for (let k = start; k < start + count; k++) t = addScore(t, tallyScore(truth, noise, k));
  return t;
}

// ---------------------------------------------------------------------------------------------------------
// Group-level Bayesian model selection
// ---------------------------------------------------------------------------------------------------------

/** Digamma function (asymptotic series after shifting the argument above 6). */
export function digamma(x: number): number {
  let r = 0;
  while (x < 6) {
    r -= 1 / x;
    x += 1;
  }
  const f = 1 / (x * x);
  return r + Math.log(x) - 0.5 / x - f * (1 / 12 - f * (1 / 120 - f * (1 / 252 - f * (1 / 240 - f / 132))));
}

export interface FfxResult {
  /** Summed log evidence per model. */
  sumF: number[];
  /** Posterior model probabilities under fixed effects (every participant uses the same model). */
  post: number[];
}

/** Fixed-effects group BMS: the group log evidence is the sum over participants. lme[n][k]. */
export function ffxBms(lme: number[][]): FfxResult {
  const K = lme[0].length;
  const sumF = Array.from({ length: K }, (_, k) => lme.reduce((s, row) => s + row[k], 0));
  return { sumF, post: posteriorProbs(sumF) };
}

export interface RfxResult {
  /** Dirichlet parameters of the posterior over model frequencies. */
  alpha: number[];
  /** Expected model frequencies. */
  r: number[];
  /** Exceedance probabilities. */
  xp: number[];
  /** Bayesian omnibus risk. */
  bor: number;
  /** Protected exceedance probabilities. */
  pxp: number[];
  /** Posterior probability of each model for each participant. */
  g: number[][];
}

/** Exceedance probabilities of a Dirichlet: exact for two models, Monte Carlo (seeded) otherwise. */
export function exceedance(alpha: number[], samples = 20000, seed = 5): number[] {
  if (alpha.length === 2) {
    const p1 = 1 - betaInc(0.5, alpha[0], alpha[1]);
    return [p1, 1 - p1];
  }
  const { rand, randn } = rng(seed);
  const gammaSample = (a: number): number => {
    // Marsaglia & Tsang
    if (a < 1) return gammaSample(a + 1) * Math.pow(rand(), 1 / a);
    const dd = a - 1 / 3;
    const c = 1 / Math.sqrt(9 * dd);
    for (;;) {
      let z: number;
      let v: number;
      do {
        z = randn();
        v = 1 + c * z;
      } while (v <= 0);
      v = v * v * v;
      const u = rand();
      if (Math.log(u) < 0.5 * z * z + dd - dd * v + dd * Math.log(v)) return dd * v;
    }
  };
  const count = new Array<number>(alpha.length).fill(0);
  for (let s = 0; s < samples; s++) {
    let best = 0;
    let bv = -1;
    alpha.forEach((a, k) => {
      const g = gammaSample(a);
      if (g > bv) {
        bv = g;
        best = k;
      }
    });
    count[best]++;
  }
  return count.map((c) => c / samples);
}

/**
 * Random-effects group BMS (Stephan et al., 2009): variational Bayes for a Dirichlet posterior over model
 * frequencies, with a uniform Dirichlet prior (α₀ = 1). The Bayesian omnibus risk compares this model with one in
 * which all models are equally frequent (Rigoux et al., 2014), and protects the exceedance probabilities.
 */
export function rfxBms(lme: number[][], maxIter = 500): RfxResult {
  const N = lme.length;
  const K = lme[0].length;
  const a0 = new Array<number>(K).fill(1);
  let alpha = a0.slice();
  let g: number[][] = [];
  for (let it = 0; it < maxIter; it++) {
    const sa = alpha.reduce((a, b) => a + b, 0);
    const dg = alpha.map((a) => digamma(a) - digamma(sa));
    g = lme.map((row) => {
      const l = row.map((v, k) => v + dg[k]);
      const mx = Math.max(...l);
      const u = l.map((v) => Math.exp(v - mx));
      const s = u.reduce((a, b) => a + b, 0);
      return u.map((v) => v / s);
    });
    const next = a0.map((a, k) => a + g.reduce((s, row) => s + row[k], 0));
    const change = next.reduce((s, v, k) => s + Math.abs(v - alpha[k]), 0);
    alpha = next;
    if (change < 1e-10) break;
  }
  const sa = alpha.reduce((a, b) => a + b, 0);
  const r = alpha.map((a) => a / sa);
  const xp = exceedance(alpha);

  // Free energy of the random-effects model (F1) and of the null in which all frequencies are equal (F0).
  const dg = alpha.map((a) => digamma(a) - digamma(sa));
  let F1 = 0;
  for (let nn = 0; nn < N; nn++)
    for (let k = 0; k < K; k++) {
      const gk = g[nn][k];
      F1 += gk * (lme[nn][k] + dg[k]) - (gk > 0 ? gk * Math.log(gk) : 0);
    }
  const sa0 = a0.reduce((a, b) => a + b, 0);
  const logB = (a: number[]) => a.reduce((s, v) => s + logGamma(v), 0) - logGamma(a.reduce((s, v) => s + v, 0));
  // E[log Dir(r | α0)] − E[log Dir(r | α)] under q(r) = Dir(α)
  F1 += -logB(a0) + a0.reduce((s, v, k) => s + (v - 1) * dg[k], 0);
  F1 -= -logB(alpha) + alpha.reduce((s, v, k) => s + (v - 1) * dg[k], 0);
  void sa0;
  let F0 = 0;
  for (const row of lme) {
    const mx = Math.max(...row);
    F0 += mx + Math.log(row.reduce((s, v) => s + Math.exp(v - mx), 0) / K);
  }
  const bor = 1 / (1 + Math.exp(F1 - F0));
  const pxp = xp.map((x) => x * (1 - bor) + bor / K);
  return { alpha, r, xp, bor, pxp, g };
}

// ---------------------------------------------------------------------------------------------------------
// Group demo
// ---------------------------------------------------------------------------------------------------------

/** The two models compared at the group level. */
export const GROUP_MODELS: DcmModelId[] = ['fwd', 'bwd'];
export const GROUP_JITTER = 0.2;
export const OUTLIER_NOISE = 0.05;
export const groupSeed = (k: number) => 5000 + 53 * k;
export const OUTLIER_SEED = 4999;

export interface GroupSubject {
  truth: DcmModelId;
  outlier: boolean;
  /** Log evidences of GROUP_MODELS. */
  F: number[];
}

/** Fit one participant of the group demo with the two group models. */
export function groupSubject(k: number, truth: DcmModelId, noise: number, outlier = false): GroupSubject {
  const r = runSession(
    { truth, noise: outlier ? OUTLIER_NOISE : noise, seed: outlier ? OUTLIER_SEED : groupSeed(k), jitter: GROUP_JITTER },
    GROUP_MODELS.map(modelById),
  );
  return { truth, outlier, F: r.F };
}

/** True model of participant k when `nFwd` of the participants use the forward model. */
export const groupTruth = (k: number, nFwd: number): DcmModelId => (k < nFwd ? 'fwd' : 'bwd');

// ---------------------------------------------------------------------------------------------------------
// Real data (src/data/dcm-attention.json, written by scripts/make_dcm_attention.py)
// ---------------------------------------------------------------------------------------------------------

/**
 * SPM's rescaling before inversion (spm_dcm_estimate): all regions are multiplied by one factor so that the range of
 * the data is at most 4 (data already within that range are left alone).
 */
export function spmScale(y: ArrayLike<number>[]): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (const r of y)
    for (let i = 0; i < r.length; i++) {
      lo = Math.min(lo, r[i]);
      hi = Math.max(hi, r[i]);
    }
  return 4 / Math.max(hi - lo, 4);
}

/** The real V1, V5 and SPC series, rescaled as SPM does. */
export function realAttentionData(y: number[][]): Float64Array[] {
  const k = spmScale(y);
  return y.map((r) => Float64Array.from(r, (v) => v * k));
}

/**
 * Model spaces for the real data, in the order the history of this dataset went: is there backward modulation at
 * all; forward against backward; then gating; then all five models.
 */
export const REAL_SPACES: { id: string; label: string; models: DcmModelId[] }[] = [
  { id: 'bwd', label: 'Backward or none', models: ['none', 'bwd'] },
  { id: 'fb', label: '+ forward', models: ['none', 'bwd', 'fwd'] },
  { id: 'gate', label: '+ gating', models: ['none', 'bwd', 'fwd', 'gate'] },
  { id: 'all', label: 'All five', models: ['none', 'bwd', 'fwd', 'gate', 'both'] },
];
