/**
 * Anatomical models for the registration, normalization and surface demos: brains of different
 * participants (size, ventricles and folding pattern vary), a functional area tied to a gyrus, and
 * a folded cortical ribbon with a coordinate along the surface.
 */
import { LABEL } from './image';

/* ---------- Brains of different participants ---------- */

export interface SubjectParams {
  /** Head scale along x (left–right) and y (anterior–posterior). */
  sx: number;
  sy: number;
  /** Ventricle size relative to the template. */
  vent: number;
  /** Phases of the two folding harmonics (radians). */
  phi1: number;
  phi2: number;
  /** Angular offset of the functional area from its gyrus (radians): function–anatomy variability. */
  areaJitter: number;
}

export const TEMPLATE: SubjectParams = { sx: 1, sy: 1, vent: 1, phi1: 0, phi2: 0, areaJitter: 0 };

/** Radius of the white-matter surface at angle th (in normalized brain coordinates). */
export function innerRadius(th: number, p: SubjectParams): number {
  return 0.8 + 0.045 * Math.sin(9 * th + p.phi1) + 0.025 * Math.sin(17 * th + 1 + p.phi2);
}

/** Angle of the centre of the functional area: on the gyral crown of the first harmonic nearest 2.1 rad. */
export function areaAngle(p: SubjectParams): number {
  const k = Math.round((9 * 2.1 + p.phi1 - Math.PI / 2) / (2 * Math.PI));
  return (Math.PI / 2 - p.phi1 + 2 * Math.PI * k) / 9 + p.areaJitter;
}

/**
 * Tissue label (and functional-area membership) at a point (x, y) in the participant's normalized
 * coordinates, x, y ∈ [−1, 1], +y anterior.
 */
export function subjectLabel(x: number, y: number, p: SubjectParams): { label: number; area: boolean } {
  const xs = x / p.sx;
  const ys = y / p.sy;
  const rho = Math.hypot(xs / 0.74, ys / 0.92);
  if (rho > 0.95) return { label: LABEL.background, area: false };
  const th = Math.atan2(ys, xs);
  let label: number = LABEL.wm;
  const inner = innerRadius(th, p);
  if (rho > 0.915) label = LABEL.csf;
  else if (rho > inner) label = LABEL.gm;
  if (Math.abs(xs) < 0.018 && (ys > 0.35 || ys < -0.55)) label = LABEL.csf;
  for (const s of [-1, 1]) {
    if (Math.hypot((xs - s * 0.2) / 0.11, (ys + 0.04) / 0.14) < 1) label = LABEL.gm;
    if (Math.hypot((xs - s * 0.085) / (0.05 * p.vent), (ys - 0.12) / (0.24 * Math.sqrt(p.vent))) < 1) label = LABEL.csf;
  }
  const dth = Math.atan2(Math.sin(th - areaAngle(p)), Math.cos(th - areaAngle(p)));
  return { label, area: label === LABEL.gm && rho > 0.6 && Math.abs(dth) < 0.09 };
}

/** Random participants (seeded generator `rand` in [0, 1)). */
export function randomSubjects(k: number, rand: () => number): SubjectParams[] {
  const u = (a: number) => (rand() * 2 - 1) * a;
  return Array.from({ length: k }, () => ({
    sx: 1 + u(0.08),
    sy: 1 + u(0.08),
    vent: 1 + u(0.5),
    phi1: u(Math.PI),
    phi2: u(Math.PI),
    areaJitter: u(0.04),
  }));
}

export type Normalization = 'none' | 'affine' | 'nonlinear';

/**
 * Where a template point (x, y) lands in a participant's brain under each registration model:
 * 'none' leaves coordinates unchanged (head centred only), 'affine' undoes the global scaling,
 * 'nonlinear' also matches the ventricles and partly aligns the folding pattern (a fraction
 * `foldAlign` of the first harmonic's phase difference; the second harmonic is left unmatched),
 * mimicking a smooth deformation that cannot match every fold.
 */
export function templateToSubject(x: number, y: number, p: SubjectParams, method: Normalization, foldAlign = 0.6): [number, number] {
  if (method === 'none') return [x, y];
  let xs = x;
  let ys = y;
  if (method === 'nonlinear') {
    const rho = Math.hypot(x / 0.74, y / 0.92);
    let th = Math.atan2(y / 0.92, x / 0.74);
    // Partial alignment of folds: rotate the cortex by part of the phase difference (only near the surface).
    const wCortex = Math.min(1, Math.max(0, (rho - 0.55) / 0.2));
    th -= (wCortex * foldAlign * p.phi1) / 9;
    // Ventricles: scale the deep region with the participant's ventricle size.
    const wDeep = Math.max(0, 1 - rho / 0.45);
    const rs = rho * (1 + wDeep * (Math.sqrt(p.vent) - 1) * 0.6);
    xs = rs * 0.74 * Math.cos(th);
    ys = rs * 0.92 * Math.sin(th);
  }
  return [xs * p.sx, ys * p.sy];
}

/* ---------- A folded cortical ribbon ---------- */

export interface Ribbon {
  w: number;
  h: number;
  /** Millimetres per pixel. */
  px: number;
  /** For each pixel: inside the grey-matter ribbon? */
  inside: Uint8Array;
  /** Arc-length coordinate (mm) of the nearest point of the mid-cortical surface. */
  s: Float64Array;
  /** Distance (mm) from the mid-cortical surface. */
  d: Float64Array;
  /** Total length of the surface (mm). */
  length: number;
  /** The mid-surface as a polyline, in pixel coordinates. */
  curve: [number, number][];
  /** Arc length at each curve point. */
  curveS: number[];
}

/**
 * A 2D section through folded cortex. The mid-cortical surface is the parametric curve
 * x = t + b·sin(ωt), y = y0 − (depth/2)·cos(ωt) (ω = 2π/wavelength, y pointing down), which gives
 * broad gyral crowns and narrow sulci with nearly parallel banks. The grey-matter ribbon is everything
 * within thickness/2 of the curve. `phase` shifts the folding pattern (mm), to model differences
 * between participants.
 */
export function foldedRibbon(opts: { w?: number; h?: number; px?: number; depth?: number; wavelength?: number; thickness?: number; phase?: number } = {}): Ribbon {
  const { w = 120, h = 56, px = 1, depth = 18, wavelength = 24, thickness = 3, phase = 0 } = opts;
  const y0 = h * px * 0.5;
  const om = (2 * Math.PI) / wavelength;
  const b = (0.82 * wavelength) / (2 * Math.PI);
  const curve: [number, number][] = [];
  const curveS: number[] = [];
  let sAcc = 0;
  for (let t = -wavelength; t <= w * px + wavelength; t += 0.04) {
    const xmm = t + phase + b * Math.sin(om * t);
    const ymm = y0 - (depth / 2) * Math.cos(om * t);
    if (xmm < -3 || xmm > w * px + 3) continue;
    const pt: [number, number] = [xmm / px, ymm / px];
    if (curve.length) {
      const [qx, qy] = curve[curve.length - 1];
      sAcc += Math.hypot(pt[0] - qx, pt[1] - qy) * px;
    }
    curve.push(pt);
    curveS.push(sAcc);
  }
  const inside = new Uint8Array(w * h);
  const s = new Float64Array(w * h);
  const d = new Float64Array(w * h);
  for (let iy = 0; iy < h; iy++) for (let ix = 0; ix < w; ix++) {
    const cx = ix + 0.5;
    const cy = iy + 0.5;
    let best = Infinity;
    let bk = 0;
    for (let k = 0; k < curve.length; k++) {
      const dx = curve[k][0] - cx;
      if (dx > 20 / px || dx < -20 / px) continue;
      const dd = dx * dx + (curve[k][1] - cy) ** 2;
      if (dd < best) {
        best = dd;
        bk = k;
      }
    }
    const dist = Math.sqrt(best) * px;
    const i = iy * w + ix;
    s[i] = curveS[bk];
    d[i] = dist;
    inside[i] = dist <= thickness / 2 ? 1 : 0;
  }
  return { w, h, px, inside, s, d, length: sAcc, curve, curveS };
}
