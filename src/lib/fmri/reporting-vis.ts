/**
 * Helpers for the visualization and reporting pages: colour maps and their perceived lightness, opacity for
 * "dual-coded" maps, iso-lines on a triangle mesh, peak tables with atlas labels, the MNI-to-Talairach transform
 * and the Bayesian arithmetic of reverse inference.
 */
import { findClusters, type Clusters } from './groupstats';
import { vertexMni, vertexNetwork, vertexRegion, YEO7, type SurfData } from './realsurface';

/* ---------- Colour maps and lightness ---------- */

function lut(stops: [number, number, number][]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const x = (i / 255) * (stops.length - 1);
    const k = Math.min(Math.floor(x), stops.length - 2);
    const a = x - k;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(stops[k][c] * (1 - a) + stops[k + 1][c] * a);
  }
  return out;
}

/** The "jet" rainbow (dark blue → blue → cyan → yellow → red → dark red), piecewise linear as in MATLAB/matplotlib. */
export const jet = lut([
  [0, 0, 128],
  [0, 0, 255],
  [0, 128, 255],
  [0, 255, 255],
  [128, 255, 128],
  [255, 255, 0],
  [255, 128, 0],
  [255, 0, 0],
  [128, 0, 0],
]);

/** CIE L* (0 black – 100 white) of an sRGB colour (D65 white). */
export function lightness(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y;
}

/** Lightness of each of the 256 entries of a lookup table. */
export function lightnessProfile(map: Uint8ClampedArray): number[] {
  return Array.from({ length: map.length / 3 }, (_, i) => lightness(map[i * 3], map[i * 3 + 1], map[i * 3 + 2]));
}

/** Number of turning points of a profile (local maxima and minima), ignoring wiggles smaller than tol. */
export function turningPoints(y: number[], tol = 1): number {
  let n = 0;
  let dir = 0;
  let ref = y[0];
  for (let i = 1; i < y.length; i++) {
    const d = y[i] - ref;
    if (Math.abs(d) < tol) continue;
    const s = Math.sign(d);
    if (dir !== 0 && s !== dir) n++;
    dir = s;
    ref = y[i];
  }
  return n;
}

/** Position (0–1 along the scale) of the lightest entry. */
export function peakPosition(profile: number[]): number {
  let k = 0;
  profile.forEach((v, i) => {
    if (v > profile[k]) k = i;
  });
  return k / (profile.length - 1);
}

/** Share of the steps of a 256-entry scale along which lightness changes by less than tol L* units. */
export function flatShare(profile: number[], tol = 0.1): number {
  let n = 0;
  for (let i = 1; i < profile.length; i++) if (Math.abs(profile[i] - profile[i - 1]) < tol) n++;
  return n / (profile.length - 1);
}

/* ---------- Dual coding ---------- */

/**
 * Opacity for a "highlighted" display (Allen et al., 2012; Taylor et al., 2023): values below the threshold are
 * shown translucent, in proportion to |value| / threshold, instead of being hidden; values at or above it are opaque.
 */
export function dualAlpha(value: number, threshold: number, floor = 0): number {
  if (!Number.isFinite(value)) return 0;
  const a = Math.abs(value) / Math.max(threshold, 1e-9);
  return a >= 1 ? 1 : floor + (1 - floor) * a;
}

/**
 * Iso-line segments of |value| = threshold on a triangle mesh (marching triangles). For each face whose vertices
 * straddle the threshold, returns the two crossing points, each as [vertex a, vertex b, fraction from a to b].
 */
export function isoSegments(
  faces: ArrayLike<number>,
  value: (v: number) => number,
  threshold: number,
): [number, number, number, number, number, number][] {
  const out: [number, number, number, number, number, number][] = [];
  for (let f = 0; f < faces.length / 3; f++) {
    const vs = [faces[f * 3], faces[f * 3 + 1], faces[f * 3 + 2]];
    const m = vs.map((v) => Math.abs(value(v)));
    if (m.some((x) => !Number.isFinite(x))) continue;
    const pts: [number, number, number][] = [];
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ]) {
      const ai = m[i] >= threshold;
      const aj = m[j] >= threshold;
      if (ai !== aj) pts.push([vs[i], vs[j], (threshold - m[i]) / (m[j] - m[i])]);
    }
    if (pts.length === 2) out.push([...pts[0], ...pts[1]]);
  }
  return out;
}

/* ---------- Peak tables ---------- */

/**
 * MNI to Talairach with the icbm2tal transform of Lancaster et al. (2007), version for templates other than
 * those of SPM and FSL (BrainMap's icbm_other2tal; the same matrix as NiMARE's mni2tal).
 */
export function mniToTal([x, y, z]: [number, number, number]): [number, number, number] {
  return [
    0.9357 * x + 0.0029 * y - 0.0072 * z - 1.0423,
    -0.0065 * x + 0.9396 * y - 0.0726 * z - 1.394,
    0.0103 * x + 0.0752 * y + 0.8967 * z + 3.6475,
  ];
}

export interface PeakRow {
  cluster: number;
  sign: 1 | -1;
  vertices: number[];
  areaMm2: number;
  peak: number;
  peakVertex: number;
  mni: [number, number, number];
  tal: [number, number, number];
  region: string;
  network: string;
}

/** Clusters of |t| > thr (positive and negative separately), largest first, with peak coordinates and labels. */
export function peakTable(s: SurfData, t: ArrayLike<number>, thr: number, maxRows = 10): PeakRow[] {
  const rows: PeakRow[] = [];
  for (const sign of [1, -1] as const) {
    const st = Float64Array.from(t, (x) => sign * x);
    const c: Clusters = findClusters(st, s.mesh.adj, thr, s.mesh.cArea);
    c.size.forEach((_, k) => {
      const verts: number[] = [];
      for (let v = 0; v < s.nV; v++) if (c.label[v] === k) verts.push(v);
      const pv = c.peakVertex[k];
      const mni = vertexMni(s, pv);
      const net = vertexNetwork(s, pv);
      rows.push({
        cluster: 0,
        sign,
        vertices: verts,
        areaMm2: c.area[k],
        peak: sign * c.peak[k],
        peakVertex: pv,
        mni,
        tal: mniToTal(mni),
        region: vertexRegion(s, pv),
        network: net ? YEO7[net - 1] : 'none',
      });
    });
  }
  rows.sort((a, b) => b.areaMm2 - a.areaMm2);
  return rows.slice(0, maxRows).map((r, i) => ({ ...r, cluster: i + 1 }));
}

/** Share of a set of vertices carrying each label, largest first. */
export function composition(vertices: number[], label: (v: number) => string): { label: string; share: number }[] {
  const n = new Map<string, number>();
  for (const v of vertices) n.set(label(v), (n.get(label(v)) ?? 0) + 1);
  return [...n.entries()].map(([l, c]) => ({ label: l, share: c / Math.max(vertices.length, 1) })).sort((a, b) => b.share - a.share);
}

/* ---------- Reverse inference ---------- */

/**
 * Posterior probability that a process is engaged given activation, by Bayes' rule (Poldrack, 2006):
 * P(P | A) = P(A | P) P(P) / [P(A | P) P(P) + P(A | ¬P) (1 − P(P))].
 */
export function reversePosterior(pActGivenProc: number, pActGivenOther: number, prior: number): number {
  const num = pActGivenProc * prior;
  const den = num + pActGivenOther * (1 - prior);
  return den > 0 ? num / den : NaN;
}

/** Likelihood ratio (Bayes factor) carried by an activation: P(A | P) / P(A | ¬P). */
export function activationBayesFactor(pActGivenProc: number, pActGivenOther: number): number {
  return pActGivenProc / Math.max(pActGivenOther, 1e-12);
}
