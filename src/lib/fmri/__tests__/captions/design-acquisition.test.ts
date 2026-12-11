/**
 * Caption tests, design-acquisition section: each demo's key caption numbers and numeric claims recomputed with the
 * same library calls, seeds and settings as the component (see helpers.ts for the approach). Most of these captions
 * state thresholds and comparisons ("blocks of roughly 10–20 s", "T2* around 20–30 ms") rather than readout values,
 * so the tests check that the model bears the stated number out. The design simulations live only inside the
 * components (none exports a helper), so they are replicated below line for line, with the components' seeds.
 * Skipped: Which design? and Which protocol? (decision guides), Build a BIDS filename and An EPI protocol
 * calculator (no computed numbers in the caption).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GM_T2STAR, aliasFreq, sensitivity, timing, type Field, type Protocol } from '../../acq';
import { makeEvents, nuisance, scoreDesign, stimulusBins, type DesignSpec, type Ev } from '../../designs';
import { ar1Noise, constant, corr, cosineDrift, gram, invert, ols, regressor, rng, tStat, type Column, type JitterKind } from '../../glm';
import { GLOVER_HRF, type HRFParams } from '../../hrf';
import { brainPhantom, distortEPI, fieldMap3T, gaussianBlur, renderPhantom, tissueValues, unwarpEPI } from '../../image';
import { TISSUES_3T, signal90 } from '../../mr';
import { tTestPower } from '../../stats';
import { expectInCaption } from './helpers';

/** A numeric `const NAME = value` from a demo component's source, to tie a caption's stated setting to the code. */
function componentConst(file: string, name: string): number {
  const m = readFileSync(`src/components/demos/${file}`, 'utf8').match(new RegExp(`const ${name} = (-?[\\d.]+)`));
  if (!m) throw new Error(`No const ${name} in ${file}`);
  return Number(m[1]);
}

const argmax = (a: number[]) => a.indexOf(Math.max(...a));
const argmin = (a: number[]) => a.indexOf(Math.min(...a));

/* ---------------------------------------------------------------- component replicas (design) */

// MixedDesignDemo: design(timing, 7), regressors, 300 simulated voxels with rng(11), AR(1) ρ = 0.3 noise; the
// transient regressor is scaled ×5 in the simulation. Replicated from the component (it exports no helper).
type MixTiming = 'fixed2' | 'fixed4' | 'jitter';
function mixedDesign(timing: MixTiming, seed: number) {
  const DUR = 600;
  const { rand } = rng(seed);
  const blocks: Ev[] = [];
  const events: Ev[] = [];
  for (let t = 10; t < DUR - 40; t += 50) {
    blocks.push({ onset: t, duration: 30, cond: 0 });
    let u = t;
    while (u < t + 29) {
      events.push({ onset: u, duration: 1, cond: 0 });
      u += timing === 'fixed2' ? 2 : timing === 'fixed4' ? 4 : Math.min(10, 2 - 2 * Math.log(1 - rand()));
    }
  }
  return { blocks, events };
}
function mixedSim(timing: MixTiming, sus = 0.5, trans = 0.5, noise = 0.5) {
  const TR = 2, N = 300, N_SIM = 300;
  const { blocks, events } = mixedDesign(timing, 7);
  const xs = regressor(blocks, TR, N);
  const xt = regressor(events, TR, N);
  const X: Column[] = [xs, xt, ...cosineDrift(N, TR), constant(N)];
  const inv = invert(gram(X))!;
  const { randn } = rng(11);
  const bs: number[] = [];
  const bt: number[] = [];
  for (let k = 0; k < N_SIM; k++) {
    const e = ar1Noise(N, 0.3, noise, randn);
    const y = Array.from(xs, (v, i) => sus * v + trans * 5 * xt[i] + e[i]);
    const f = ols(X, y, inv);
    bs.push(f.beta[0]);
    bt.push(f.beta[1] / 5);
  }
  return { r: corr(xs, xt), s: meanSd(bs), t: meanSd(bt) };
}

function meanSd(a: number[]) {
  const m = a.reduce((s, v) => s + v, 0) / a.length;
  return { m, sd: Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)) };
}

// UnmodelledDemo: design(coupling, 3), 300 simulations with rng(8), white noise SD 0.3, true A = 1, B = 0.6,
// regressors scaled ×5. Replicated from the component.
type Coupling = 'all' | 'a-only' | 'none';
function unmodelledDesign(coupling: Coupling, seed: number) {
  const DUR = 600;
  const { rand } = rng(seed);
  const ev: Ev[] = [];
  let t = 6;
  let i = 0;
  const order: number[] = [];
  while (t < DUR - 20) {
    order.push(i % 2);
    i++;
    t += 4 - 3 * Math.log(1 - rand());
  }
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  t = 6;
  const r2 = rng(seed + 100).rand;
  for (const c of order) {
    ev.push({ onset: t, duration: 1, cond: c });
    if (coupling === 'all' || (coupling === 'a-only' && c === 0)) ev.push({ onset: t + 2, duration: 1, cond: 2 });
    t += 4 - 3 * Math.log(1 - r2());
  }
  if (coupling === 'none') {
    const nC = order.length / 2;
    for (let k = 0; k < nC; k++) ev.push({ onset: 6 + r2() * (DUR - 30), duration: 1, cond: 2 });
  }
  return ev;
}
function unmodelledSim(coupling: Coupling, modelC = false, ampC = 1) {
  const TR = 2, N = 300, N_SIM = 300, TRUE_A = 1, TRUE_B = 0.6;
  const ev = unmodelledDesign(coupling, 3);
  const rA = regressor(ev.filter((e) => e.cond === 0), TR, N);
  const rB = regressor(ev.filter((e) => e.cond === 1), TR, N);
  const rC = regressor(ev.filter((e) => e.cond === 2), TR, N);
  const nuis = [...cosineDrift(N, TR), constant(N)];
  const X: Column[] = modelC ? [rA, rB, rC, ...nuis] : [rA, rB, ...nuis];
  const inv = invert(gram(X))!;
  const { randn } = rng(8);
  const a: number[] = [];
  const b: number[] = [];
  for (let k = 0; k < N_SIM; k++) {
    const e = ar1Noise(N, 0, 0.3, randn);
    const y = Array.from(rA, (v, i) => TRUE_A * 5 * v + TRUE_B * 5 * rB[i] + ampC * 5 * rC[i] + e[i]);
    const f = ols(X, y, inv);
    a.push(f.beta[0] / 5);
    b.push(f.beta[1] / 5);
  }
  return { A: meanSd(a), B: meanSd(b), D: meanSd(a.map((v, i) => v - b[i])) };
}

// LocalizerDemo: 2000 voxels, the first 100 in the region, 200 simulations with rng(13). Replicated.
type LocMethod = 'loc' | 'split' | 'xbase' | 'circ';
function localizerSim(delta = 0, topPct = 5) {
  const N_VOX = 2000, N_ROI = 100, N_SIM = 200, LOC_EFFECT = 1.5;
  const ids: LocMethod[] = ['loc', 'split', 'xbase', 'circ'];
  const { randn } = rng(13);
  const k = Math.round((topPct / 100) * N_VOX);
  const est: Record<LocMethod, number[]> = { loc: [], split: [], xbase: [], circ: [] };
  const tru: Record<LocMethod, number[]> = { loc: [], split: [], xbase: [], circ: [] };
  for (let s = 0; s < N_SIM; s++) {
    const inRoi = (v: number) => v < N_ROI;
    const X1 = new Float64Array(N_VOX), X2 = new Float64Array(N_VOX), Y1 = new Float64Array(N_VOX), Y2 = new Float64Array(N_VOX), L = new Float64Array(N_VOX);
    for (let v = 0; v < N_VOX; v++) {
      const base = inRoi(v) ? 1 : 0;
      const d = inRoi(v) ? delta : 0;
      X1[v] = base + d / 2 + Math.SQRT2 * randn();
      X2[v] = base + d / 2 + Math.SQRT2 * randn();
      Y1[v] = base - d / 2 + Math.SQRT2 * randn();
      Y2[v] = base - d / 2 + Math.SQRT2 * randn();
      L[v] = (inRoi(v) ? LOC_EFFECT : 0) + randn();
    }
    const full = (v: number) => (X1[v] + X2[v]) / 2 - (Y1[v] + Y2[v]) / 2;
    const top = (score: (v: number) => number) =>
      Array.from({ length: N_VOX }, (_, v) => v)
        .sort((a, b) => score(b) - score(a))
        .slice(0, k);
    const sel: Record<LocMethod, { vox: number[]; test: (v: number) => number }> = {
      loc: { vox: top((v) => L[v]), test: full },
      split: { vox: top((v) => X1[v] - Y1[v]), test: (v) => X2[v] - Y2[v] },
      xbase: { vox: top((v) => (X1[v] + X2[v]) / 2), test: full },
      circ: { vox: top(full), test: full },
    };
    for (const m of ids) {
      const { vox, test } = sel[m];
      const mean = (f: (v: number) => number) => vox.reduce((a, v) => a + f(v), 0) / vox.length;
      est[m].push(mean(test));
      tru[m].push(mean((v) => (inRoi(v) ? delta : 0)));
    }
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  return Object.fromEntries(ids.map((m) => [m, { est: avg(est[m]), tru: avg(tru[m]) }])) as Record<LocMethod, { est: number; tru: number }>;
}

// DesignArenaDemo: three designs from rng(5), 300 simulated runs with rng(21), AR(1) ρ = 0.3, prewhitened with the
// true ρ; power counts t > 3.1. Replicated from the component.
type ArenaKey = 'block' | 'slow' | 'rapid';
type TrueHRF = 'canonical' | 'late' | 'wide';
const ARENA_TRUE: Record<TrueHRF, HRFParams> = {
  canonical: GLOVER_HRF,
  late: { ...GLOVER_HRF, delay: 8, undershoot: 14 },
  wide: { ...GLOVER_HRF, dispersion: 1.4, uDispersion: 1.4 },
};
function arenaEvents(k: ArenaKey): Ev[] {
  const DUR = 480;
  const { rand } = rng(5);
  if (k === 'block') return makeEvents({ kind: 'block', blockLen: 16, restLen: 16, nCond: 1 }, DUR, rand, 8);
  if (k === 'slow') {
    const out: Ev[] = [];
    for (let t = 8; t < DUR - 20; t += 12 + 8 * rand()) out.push({ onset: Math.round(t), duration: 1, cond: 0 });
    return out;
  }
  return makeEvents({ kind: 'event', meanSoa: 2, minSoa: 2, jitter: 'fixed', nullFrac: 0.5, nCond: 1 }, DUR, rand, 8);
}
function arenaSim(truth: TrueHRF = 'canonical', amp = 1, noise = 0.25) {
  const TR = 2, N = 240, N_SIM = 300, FIR = 10, RHO = 0.3, T_CRIT = 3.1;
  const whiten = (x: ArrayLike<number>) => {
    const out = new Float64Array(x.length);
    out[0] = Math.sqrt(1 - RHO * RHO) * x[0];
    for (let i = 1; i < x.length; i++) out[i] = x[i] - RHO * x[i - 1];
    return out;
  };
  const shifted = (s: Column, d: number) => {
    const c = new Float64Array(s.length);
    for (let i = d; i < s.length; i++) c[i] = s[i - d];
    return c;
  };
  const designs = (['block', 'slow', 'rapid'] as ArenaKey[]).map((k) => {
    const ev = arenaEvents(k);
    const nuis = nuisance(N, TR);
    const canon = [regressor(ev, TR, N), ...nuis].map(whiten);
    const s = stimulusBins(ev, 0, TR, N);
    const fir = [...Array.from({ length: FIR }, (_, d) => shifted(s, d)), ...nuis].map(whiten);
    return { k, ev, canon, canonInv: invert(gram(canon)), fir, firInv: invert(gram(fir)) };
  });
  const { randn } = rng(21);
  const one = regressor([{ onset: 0, duration: 1 }], TR, FIR, ARENA_TRUE[truth]);
  const trueCurve = Array.from(one, (v) => amp * v);
  return designs.map((d) => {
    const signal = regressor(d.ev, TR, N, ARENA_TRUE[truth]);
    const ts: number[] = [];
    const firSum = new Float64Array(FIR);
    for (let i = 0; i < N_SIM; i++) {
      const e = ar1Noise(N, RHO, noise, randn);
      const y = whiten(Array.from(signal, (v, j) => amp * v + e[j]));
      if (d.canonInv) ts.push(tStat(ols(d.canon, y, d.canonInv), [1, ...new Array(d.canon.length - 1).fill(0)]));
      if (d.firInv) {
        const b = ols(d.fir, y, d.firInv).beta;
        for (let j = 0; j < FIR; j++) firSum[j] += b[j] / N_SIM;
      }
    }
    return { k: d.k, nTrials: d.ev.length, power: ts.filter((v) => v > T_CRIT).length / ts.length, meanT: ts.reduce((a, v) => a + v, 0) / ts.length, firMean: Array.from(firSum), trueCurve };
  });
}

// DesignGalleryDemo: efficiencies of the four families over an 8-minute run, averaged over seeds 1–4, each relative
// to the best family. Replicated from the component.
type GalleryKind = 'block' | 'slow' | 'rapid' | 'mixed';
function galleryEvents(kind: GalleryKind, duration: number, seed: number): Ev[] {
  const { rand } = rng(seed);
  if (kind === 'mixed') {
    const events: Ev[] = [];
    for (let t = 0; t < duration; t += 50) {
      let u = t;
      while (u < t + 29) {
        events.push({ onset: u, duration: 1, cond: 0 });
        u += 2 - 2 * Math.log(1 - rand());
      }
    }
    return events;
  }
  const specs: Record<Exclude<GalleryKind, 'mixed'>, DesignSpec> = {
    block: { kind: 'block', blockLen: 16, restLen: 16, nCond: 1 },
    slow: { kind: 'event', meanSoa: 16, minSoa: 16, jitter: 'fixed', nullFrac: 0, nCond: 1 },
    rapid: { kind: 'event', meanSoa: 2, minSoa: 2, jitter: 'fixed', nullFrac: 0.5, nCond: 1 },
  };
  return makeEvents(specs[kind], duration, rand);
}
function galleryScores() {
  const kinds: GalleryKind[] = ['block', 'slow', 'rapid', 'mixed'];
  const raw = kinds.map((k) => {
    let d = 0;
    let e = 0;
    for (let s = 1; s <= 4; s++) {
      const r = scoreDesign(galleryEvents(k, 480, s), 1, 'a', 2, 240, 10);
      d += r.detection / 4;
      e += r.estimation / 4;
    }
    return { d, e };
  });
  const md = Math.max(...raw.map((r) => r.d));
  const me = Math.max(...raw.map((r) => r.e));
  return Object.fromEntries(kinds.map((k, i) => [k, { d: raw[i].d / md, e: raw[i].e / me }])) as Record<GalleryKind, { d: number; e: number }>;
}

/* ---------------------------------------------------------------- component replicas (acquisition) */

// InversionDemo (MPRAGE): inversion every 2.3 s, an 800-ms readout train centred on TI treated as saturating.
// Replicated from the component: magnitude signal PD · |Mz(TI)| and the white − grey difference.
const INV_T1 = { '3': { wm: 850, gm: 1400, csf: 4200 }, '7': { wm: 1200, gm: 2000, csf: 4400 } } as const;
const INV_PD = { wm: 0.7, gm: 0.8, csf: 1.0 };
type InvTissue = 'wm' | 'gm' | 'csf';
const invMz = (t: number, t1: number, mPre: number) => 1 - (1 + mPre) * Math.exp(-t / t1);
function mprage(field: '3' | '7', ti: number, t: InvTissue): number {
  const t1 = INV_T1[field][t];
  const mPre = 1 - Math.exp(-Math.max(0, 2300 - ti - 800 / 2) / t1);
  return INV_PD[t] * Math.abs(invMz(ti, t1, mPre));
}
function nullTi(field: '3' | '7', t: InvTissue): number {
  const t1 = INV_T1[field][t];
  for (let x = 50; x < 2000; x += 5) {
    const pre = 1 - Math.exp(-Math.max(0, 2300 - x - 800 / 2) / t1);
    if (invMz(x, t1, pre) >= 0) return x;
  }
  return NaN;
}

// LaminarDemo: depth profiles of gradient echo, spin echo and VASO, blurred across depth with FWHM = voxel size.
// Replicated from the component.
type Layer = 'deep' | 'middle' | 'superficial';
function laminar(layer: Layer, voxel: number) {
  const N = 101, THICKNESS = 2.5;
  const DEPTH = Array.from({ length: N }, (_, i) => i / (N - 1));
  const CENTRE: Record<Layer, number> = { deep: 0.2, middle: 0.5, superficial: 0.8 };
  const blur = (y: number[], fwhmDepth: number) => {
    const sigma = (fwhmDepth * (N - 1)) / 2.355;
    if (sigma < 0.5) return y;
    const h = Math.ceil(3 * sigma);
    return y.map((_, i) => {
      let s = 0;
      let c = 0;
      for (let j = Math.max(0, i - h); j <= Math.min(N - 1, i + h); j++) {
        const w = Math.exp(-((j - i) ** 2) / (2 * sigma * sigma));
        s += w * y[j];
        c += w;
      }
      return s / c;
    });
  };
  const local = DEPTH.map((d) => Math.exp(-((d - CENTRE[layer]) ** 2) / (2 * 0.07 ** 2)));
  const cum: number[] = [];
  local.reduce((acc, v, i) => (cum[i] = acc + v / (N - 1)), 0);
  const total = cum[N - 1];
  const ge = DEPTH.map((d, i) => local[i] + 1.4 * cum[i] + 6 * total * Math.exp(-(1 - d) / 0.08));
  const se = DEPTH.map((_, i) => 0.45 * (local[i] + 0.15 * cum[i]));
  const vaso = local.map((v) => 0.3 * v);
  const w = voxel / THICKNESS;
  const geB = blur(ge, w);
  const seB = blur(se, w);
  const vasoB = blur(vaso, w);
  const peakAt = (y: number[]) => DEPTH[y.indexOf(Math.max(...y))];
  const label = (d: number): Layer => (d < 0.34 ? 'deep' : d < 0.67 ? 'middle' : 'superficial');
  return {
    surfaceRatio: geB[N - 1] / geB[Math.round(CENTRE[layer] * (N - 1))],
    sePeak: label(peakAt(seB)),
    vasoPeak: label(peakAt(vasoB)),
    across: THICKNESS / voxel,
    max: { ge: Math.max(...geB), se: Math.max(...seB), vaso: Math.max(...vasoB) },
    /** Peak-to-trough ratio of each profile: how much the depth profile varies. */
    spread: { ge: Math.max(...geB) / Math.min(...geB), se: Math.max(...seB) / Math.min(...seB), vaso: Math.max(...vasoB) / Math.min(...vasoB) },
    geRises: geB.every((v, i) => i === 0 || v >= geB[i - 1] - 1e-9),
  };
}

// FieldMapDemo: residual image error after correction (fraction of the image's total), replicated from the component.
type FmMethod = 'none' | 'fieldmap' | 'topup';
let fmBase: { lab: Uint8Array; img: Float64Array; f3: Float64Array } | null = null;
function fieldMapResidual(field: '3' | '7', method: FmMethod, err = 0) {
  const N = 96, MM_PER_HZ = (3 * 64 * 0.55) / 1000, PX_PER_HZ = MM_PER_HZ / 2;
  if (!fmBase) {
    const lab = brainPhantom(N);
    fmBase = { lab, img: gaussianBlur(renderPhantom(lab, tissueValues(TISSUES_3T, (t) => signal90(t, 2000, 30))), N, N, 0.6), f3: fieldMap3T(N) };
  }
  const base = fmBase;
  const scale = field === '7' ? 7 / 3 : 1;
  const full = base.f3.map((v) => v * scale);
  const up = distortEPI(base.img, full, N, PX_PER_HZ, -1);
  const down = distortEPI(base.img, full, N, PX_PER_HZ, 1);
  let corrected: Float64Array;
  if (method === 'none') corrected = up;
  else if (method === 'fieldmap') corrected = unwarpEPI(up, full.map((v) => v * (1 + err / 100)), N, PX_PER_HZ, -1);
  else {
    const a = unwarpEPI(up, full, N, PX_PER_HZ, -1);
    const b = unwarpEPI(down, full, N, PX_PER_HZ, 1);
    const jac = (dir: number, i: number) => {
      const x = i % N;
      const y = Math.floor(i / N);
      const ya = Math.max(0, y - 1);
      const yb = Math.min(N - 1, y + 1);
      return Math.max(1e-3, 1 + (dir * (full[yb * N + x] - full[ya * N + x]) * PX_PER_HZ) / (yb - ya));
    };
    corrected = a.map((v, i) => {
      const wa = jac(-1, i);
      const wb = jac(1, i);
      return (wa * v + wb * b[i]) / (wa + wb);
    });
  }
  const total = base.img.reduce((s, v) => s + v, 0);
  return corrected.reduce((s, v, i) => s + Math.abs(v - base.img[i]), 0) / total;
}


/* ---------------------------------------------------------------- tests, one describe per page */

describe('design-acquisition/acceleration', () => {
  // AccelerationDemo: sensitivity({ field: 3, voxel, te: 30, mb, R }) for MB 1–8; defaults MB 1, R 1, voxel 2 mm.
  const at = (voxel: number, mb: number, R: number) => sensitivity({ field: 3, voxel, te: 30, mb, R });
  const page = 'design-acquisition/acceleration';
  const title = 'What acceleration buys and what it costs';

  it(title, () => {
    const MBS = [1, 2, 3, 4, 5, 6, 7, 8];
    const rows = MBS.map((m) => at(2, m, 1));
    // TR falls steeply and temporal SNR per volume falls with every step in multiband factor.
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].timing.tr).toBeLessThan(rows[i - 1].timing.tr);
      expect(rows[i].tsnr).toBeLessThan(rows[i - 1].tsnr);
    }
    // Sensitivity per minute rises only modestly (by less than half) and then falls again.
    const perMin = rows.map((s) => s.perMinute / rows[0].perMinute);
    const best = argmax(perMin);
    expect(perMin[best]).toBeGreaterThan(1.1);
    expect(perMin[best]).toBeLessThan(1.5);
    expect(perMin[MBS.length - 1]).toBeLessThan(perMin[best]);
    // In-plane ×2: shorter readout, smaller displacement, shorter TE, and image SNR down by about √2 (within 10 %).
    const r1 = at(2, 1, 1);
    const r2 = at(2, 1, 2);
    expect(r2.timing.readout).toBeLessThan(r1.timing.readout);
    expect(r2.distortion).toBeLessThan(r1.distortion);
    expect(r2.timing.tes[0]).toBeLessThan(r1.timing.tes[0]);
    expect(Math.abs(r2.snr0 / r1.snr0 - Math.SQRT1_2) / Math.SQRT1_2).toBeLessThan(0.1);
    // "With 1.5–2 mm voxels a single-band protocol needs a very long TR" (more than twice the 3-mm TR), and that is
    // where multiband helps most: the best gain in sensitivity per minute shrinks as the voxels grow.
    for (const v of [1.5, 2]) expect(at(v, 1, 1).timing.tr).toBeGreaterThan(2 * at(3, 1, 1).timing.tr);
    const gain = (v: number) => Math.max(...MBS.map((m) => at(v, m, 1).perMinute)) / at(v, 1, 1).perMinute;
    expect(gain(1.5)).toBeGreaterThan(gain(2));
    expect(gain(2)).toBeGreaterThan(gain(3));
    expectInCaption(page, title, 'Whole-brain EPI at 3 T', 'SNR drops by about √R', 'With 1.5–2 mm voxels a single-band protocol needs a very long TR');
  });
});

describe('design-acquisition/baselines-confounds', () => {
  const page = 'design-acquisition/baselines-confounds';
  const title = 'What an unmodelled event does';

  it(title, () => {
    // True A = 1, B = 0.6, so A − B = 0.4.
    const all = unmodelledSim('all');
    const aOnly = unmodelledSim('a-only');
    const none = unmodelledSim('none');
    // C after every trial: A and B inflated by about the same amount (within 0.1), A − B within 0.1 of 0.4.
    expect(all.A.m - 1).toBeGreaterThan(0.3);
    expect(all.B.m - 0.6).toBeGreaterThan(0.3);
    expect(Math.abs(all.A.m - 1 - (all.B.m - 0.6))).toBeLessThan(0.1);
    expect(Math.abs(all.D.m - 0.4)).toBeLessThan(0.1);
    // C after A only: A absorbs C's response and A − B is biased (by more than 0.5).
    expect(aOnly.A.m - 1).toBeGreaterThan(0.5);
    expect(aOnly.D.m - 0.4).toBeGreaterThan(0.5);
    // C at random: A − B close to correct, but A and B against baseline both inflated.
    expect(Math.abs(none.D.m - 0.4)).toBeLessThan(0.1);
    expect(none.A.m - 1).toBeGreaterThan(0.1);
    expect(none.B.m - 0.6).toBeGreaterThan(0.1);
    // Modelling C removes the bias in every case.
    for (const c of ['all', 'a-only', 'none'] as const) {
      const r = unmodelledSim(c, true);
      expect(Math.abs(r.A.m - 1), c).toBeLessThan(0.02);
      expect(Math.abs(r.B.m - 0.6), c).toBeLessThan(0.02);
    }
    expectInCaption(page, title, 'inflates both A and B by about the same amount', 'A − B becomes biased', 'A − B stays close to correct');
  });
});

describe('design-acquisition/compare-designs', () => {
  const page = 'design-acquisition/compare-designs';
  const title = 'Three designs, same voxel';

  it(title, () => {
    expect(componentConst('design/DesignArenaDemo.tsx', 'N_SIM')).toBe(300);
    expect(componentConst('design/DesignArenaDemo.tsx', 'DUR')).toBe(8 * 60);
    const canon = arenaSim('canonical');
    const meanT = (r: ReturnType<typeof arenaSim>) => Object.fromEntries(r.map((d) => [d.k, d.meanT])) as Record<ArenaKey, number>;
    const t0 = meanT(canon);
    // A later or wider true HRF lowers the canonical-model t most for the two event-related designs.
    for (const truth of ['late', 'wide'] as const) {
      const t = meanT(arenaSim(truth));
      const drop = (k: ArenaKey) => 1 - t[k] / t0[k];
      expect(drop('slow'), truth).toBeGreaterThan(drop('block'));
      expect(drop('rapid'), truth).toBeGreaterThan(drop('block'));
    }
    // ...while the FIR estimates follow the truth (rapid design: within 0.03 at every delay, late HRF).
    const late = arenaSim('late').find((d) => d.k === 'rapid')!;
    late.firMean.forEach((m, j) => expect(Math.abs(m - late.trueCurve[j])).toBeLessThan(0.03));
    // More noise (0.25 → 0.6, the slider's maximum): t falls in every design and power in the event-related ones;
    // the block design stays at 100 %.
    const noisy = arenaSim('canonical', 1, 0.6);
    const tN = meanT(noisy);
    for (const k of ['block', 'slow', 'rapid'] as const) expect(tN[k]).toBeLessThan(t0[k]);
    for (const k of ['slow', 'rapid'] as const) expect(noisy.find((d) => d.k === k)!.power).toBeLessThan(canon.find((d) => d.k === k)!.power);
    expect(noisy.find((d) => d.k === 'block')!.power).toBe(1);
    // The slow design fits the fewest trials and has the lowest power.
    const slow = noisy.find((d) => d.k === 'slow')!;
    for (const d of noisy) if (d.k !== 'slow') {
      expect(slow.nTrials).toBeLessThan(d.nTrials);
      expect(slow.power).toBeLessThan(d.power);
    }
    expectInCaption(page, title, 'over 300 simulated runs', 'detection drops most for the event-related designs', 'the same 8 minutes');
  });
});

describe('design-acquisition/compare-protocols', () => {
  // ProtocolArenaDemo: four protocols; orbitofrontal = T2* at 40 % of grey matter, through-slice gradient 3 Hz/mm per T.
  const PROTOCOLS: Record<'sb' | 'mb' | 'me' | 'hf', Protocol> = {
    sb: { field: 3, voxel: 3, te: 30 },
    mb: { field: 3, voxel: 2, te: 33, mb: 8, pf: 0.75 },
    me: { field: 3, voxel: 2.5, te: 12, mb: 3, R: 2, echoes: 3 },
    hf: { field: 7, voxel: 1.5, te: 22, mb: 2, R: 3 },
  };
  const ids = ['sb', 'mb', 'me', 'hf'] as const;
  const run = (region: 'cortex' | 'ofc') =>
    Object.fromEntries(
      ids.map((id) => {
        const f = PROTOCOLS[id].field;
        return [id, sensitivity(PROTOCOLS[id], region === 'ofc' ? { t2s: (f === 7 ? 28 : 50) * 0.4, gradHzPerMm: 3 * f } : {})];
      }),
    ) as Record<(typeof ids)[number], ReturnType<typeof sensitivity>>;
  const page = 'design-acquisition/compare-protocols';
  const title = 'Four protocols, two regions';

  it(title, () => {
    const cortex = run('cortex');
    // Cortex: single-band leads on temporal SNR; multiband and 7 T have much smaller voxels and far lower tSNR.
    for (const id of ['mb', 'me', 'hf'] as const) expect(cortex.sb.tsnr).toBeGreaterThan(cortex[id].tsnr);
    for (const id of ['mb', 'hf'] as const) {
      expect(PROTOCOLS[id].voxel ** 3).toBeLessThan(PROTOCOLS.sb.voxel ** 3 / 3);
      expect(cortex[id].tsnr).toBeLessThan(cortex.sb.tsnr / 2);
    }
    // Orbitofrontal: the multi-echo protocol keeps the most signal and has the highest tSNR and sensitivity per minute;
    // the thick-slice, long-TE single-band protocol loses the most signal to dropout.
    const ofc = run('ofc');
    for (const id of ['sb', 'mb', 'hf'] as const) {
      expect(ofc.me.dropout).toBeGreaterThan(ofc[id].dropout);
      expect(ofc.me.tsnr).toBeGreaterThan(ofc[id].tsnr);
      expect(ofc.me.perMinute).toBeGreaterThan(ofc[id].perMinute);
    }
    expect(argmin(ids.map((id) => ofc[id].dropout))).toBe(0);
    expectInCaption(page, title, 'the single-band protocol leads on temporal SNR per voxel', 'the multi-echo protocol', 'holds up best');
  });
});

describe('design-acquisition/design-efficiency', () => {
  // EfficiencyDemo: 8-minute run, TR 2 s, FIR 10 delays; averaged over seeds 1–4 when order or timing is random.
  const TR = 2, DUR = 480, N = 240, FIR = 10;
  const score = (sp: DesignSpec, contrast: 'a' | 'a-b', hp = 1 / 128) => {
    const nCond = contrast === 'a' ? 1 : 2;
    const seeds = sp.kind === 'event' && (sp.jitter !== 'fixed' || sp.nullFrac > 0 || nCond === 2) ? [1, 2, 3, 4] : [1];
    let d = 0;
    let e = 0;
    for (const s of seeds) {
      const r = scoreDesign(makeEvents(sp, DUR, rng(s).rand), nCond, contrast, TR, N, FIR, hp);
      d += r.detection / seeds.length;
      e += r.estimation / seeds.length;
    }
    return { d, e };
  };
  const ev = (soa: number, jitter: JitterKind, nullPct: number, nCond: 1 | 2): DesignSpec => ({
    kind: 'event', meanSoa: soa, minSoa: Math.min(2, soa), jitter, nullFrac: nullPct / 100, nCond,
  });
  const block = (len: number): DesignSpec => ({ kind: 'block', blockLen: len, restLen: 16, nCond: 1 });
  const SOAS = [2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12, 16, 20];
  const BLOCKS = [4, 6, 8, 10, 12, 16, 20, 25, 30, 40, 50, 60];
  const page = 'design-acquisition/design-efficiency';
  const title = 'Explore design efficiency';

  it(title, () => {
    // Event-related, no jitter, 'A vs baseline': at SOAs of 10 s or more detection is at least half the best value;
    // below 8 s it collapses (under 30 % of it, and under 15 % at 6 s or less).
    const fixed = SOAS.map((s) => score(ev(s, 'fixed', 0, 1), 'a'));
    const best = Math.max(...fixed.map((r) => r.d));
    SOAS.forEach((s, i) => {
      if (s >= 10) expect(fixed[i].d, `SOA ${s}`).toBeGreaterThan(0.5 * best);
      if (s < 8) expect(fixed[i].d, `SOA ${s}`).toBeLessThan((s <= 6 ? 0.15 : 0.3) * best);
    });
    // At the default SOA (4 s), exponential jitter or 25–50 % null events restore detection to at least 80 % of the
    // best unjittered value (more than ten times the unjittered value at 4 s).
    const d4 = score(ev(4, 'fixed', 0, 1), 'a').d;
    for (const [jit, nul] of [['exponential', 0], ['fixed', 25], ['fixed', 50]] as const) {
      const d = score(ev(4, jit, nul, 1), 'a').d;
      expect(d, `${jit} ${nul}`).toBeGreaterThan(0.8 * best);
      expect(d, `${jit} ${nul}`).toBeGreaterThan(10 * d4);
    }
    // 'A − B' without jitter: randomized order alone gives detection as high as exponential jitter (within 10 %).
    for (const s of [3, 4, 6, 8]) {
      const fixedAB = score(ev(s, 'fixed', 0, 2), 'a-b').d;
      const jitAB = score(ev(s, 'exponential', 0, 2), 'a-b').d;
      expect(fixedAB, `SOA ${s}`).toBeGreaterThan(0.9 * jitAB);
    }
    // Blocked: detection peaks for blocks of 10–20 s and falls for long blocks, more steeply with the 64-s filter.
    const b128 = BLOCKS.map((b) => score(block(b), 'a').d);
    const b64 = BLOCKS.map((b) => score(block(b), 'a', 1 / 64).d);
    for (const curve of [b128, b64]) {
      const peak = BLOCKS[argmax(curve)];
      expect(peak).toBeGreaterThanOrEqual(10);
      expect(peak).toBeLessThanOrEqual(20);
    }
    const fall = (c: number[]) => c[BLOCKS.length - 1] / Math.max(...c);
    expect(fall(b64)).toBeLessThan(fall(b128));
    // Without jitter, estimation efficiency is zero when the SOA is a multiple of the TR and small otherwise
    // (under 5 % of the value with exponential jitter at the same mean SOA).
    SOAS.forEach((s, i) => {
      if (s % TR === 0) expect(fixed[i].e, `SOA ${s}`).toBe(0);
      else {
        expect(fixed[i].e, `SOA ${s}`).toBeGreaterThan(0);
        expect(fixed[i].e, `SOA ${s}`).toBeLessThan(0.05 * score(ev(s, 'exponential', 0, 1), 'a').e);
      }
    });
    expectInCaption(
      page, title,
      'shorten the SOA below about 8 s',
      '25–50% null events',
      'blocks of roughly 10–20 s',
      'stricter (64 s) high-pass filter',
      'estimation efficiency is zero when the SOA is a multiple of the TR',
    );
  });
});

describe('design-acquisition/design-types', () => {
  it('Four design families', () => {
    const sc = galleryScores();
    // Blocks detect best and estimate worst (zero); rapid designs estimate best; slow designs do neither well
    // (lowest detection, zero estimation).
    expect(sc.block.d).toBe(1);
    expect(sc.block.e).toBe(0);
    expect(sc.rapid.e).toBe(1);
    expect(sc.rapid.d).toBeLessThan(0.5);
    expect(sc.slow.e).toBe(0);
    for (const k of ['block', 'rapid', 'mixed'] as const) expect(sc.slow.d).toBeLessThan(sc[k].d);
    expectInCaption('design-acquisition/design-types', 'Four design families', 'first two minutes', 'over an 8-minute run', 'Blocks detect best and estimate the shape worst');
  });

  it('Can sustained and transient responses be separated?', () => {
    const f2 = mixedSim('fixed2');
    const jit = mixedSim('jitter');
    // Trials every 2 s: correlation near 1 (above 0.99); estimates vary several times more than with jitter, but
    // stay correct on average (within 0.05 of the true 0.5).
    expect(f2.r).toBeGreaterThan(0.99);
    expect(jit.r).toBeLessThan(0.9);
    expect(f2.s.sd).toBeGreaterThan(3 * jit.s.sd);
    expect(f2.t.sd).toBeGreaterThan(3 * jit.t.sd);
    for (const r of [f2, jit]) {
      expect(Math.abs(r.s.m - 0.5)).toBeLessThan(0.05);
      expect(Math.abs(r.t.m - 0.5)).toBeLessThan(0.05);
    }
    // A true amplitude of zero is estimated as about zero with jittered timing.
    expect(Math.abs(mixedSim('jitter', 0, 0.5).s.m)).toBeLessThan(0.05);
    expect(Math.abs(mixedSim('jitter', 0.5, 0).t.m)).toBeLessThan(0.05);
    expectInCaption('design-acquisition/design-types', 'Can sustained and transient responses be separated?', 'With trials every 2 s', 'correlation near 1');
  });
});

describe('design-acquisition/epi-parameters', () => {
  // TsnrVoxelDemo: sensitivity({ field, voxel, te: 0.65 · grey-matter T2*, tr: 2, freeTR: true }), voxels 1–4 mm in
  // 0.1-mm steps; the readout calls physiological / thermal noise below 0.6 "thermal noise dominates" and between
  // 0.6 and 1.4 "both noise sources matter".
  const at = (field: Field, voxel: number) => sensitivity({ field, voxel, te: GM_T2STAR[field] * 0.65, tr: 2, freeTR: true });
  const SIZES = Array.from({ length: 31 }, (_, i) => 1 + i * 0.1);
  const page = 'design-acquisition/epi-parameters';
  const title = 'Image SNR vs temporal SNR';

  it(title, () => {
    // 3 T, 3 mm: both noise sources matter; 1.5–2 mm: thermal noise dominates.
    const r3 = at(3, 3).physRatio;
    expect(r3).toBeGreaterThan(0.6);
    expect(r3).toBeLessThan(1.4);
    for (const v of [1.5, 2]) expect(at(3, v).physRatio).toBeLessThan(0.6);
    // The 7-T voxel size whose image SNR is closest to 3 mm at 3 T, and its noise regime (both sources matter).
    const ref = at(3, 3).snr0;
    const v7 = SIZES[argmin(SIZES.map((v) => Math.abs(at(7, v).snr0 - ref)))];
    expect(Math.abs(at(7, v7).snr0 / ref - 1)).toBeLessThan(0.05);
    expect(at(7, v7).physRatio).toBeGreaterThan(0.6);
    // Large voxels at 7 T gain almost nothing in temporal SNR: 3 → 4 mm more than doubles image SNR, tSNR rises < 20 %.
    expect(at(7, 4).snr0 / at(7, 3).snr0).toBeGreaterThan(2);
    expect(at(7, 4).tsnr / at(7, 3).tsnr).toBeLessThan(1.2);
    expectInCaption(page, title, 'At 3 T with 3 mm voxels the two noise sources are about equal', 'with 1.5–2 mm voxels thermal noise dominates', `At 7 T, ${v7.toFixed(1)} mm voxels have about as much image SNR as 3 mm voxels at 3 T`);
  });
});

describe('design-acquisition/field-maps', () => {
  const page = 'design-acquisition/field-maps';
  const title = 'Measuring and correcting distortion';
  // The readout prints the residual image error with one decimal ("after 0.2 %").
  const shown = (x: number) => (100 * x).toFixed(1);

  it(title, () => {
    // 3 T: the blip-up/blip-down pair corrects as well as the field map (same readout).
    expect(shown(fieldMapResidual('3', 'topup'))).toBe(shown(fieldMapResidual('3', 'fieldmap')));
    // A field-map error of either sign makes the residual grow.
    for (const f of ['3', '7'] as const) {
      const r0 = fieldMapResidual(f, 'fieldmap');
      expect(fieldMapResidual(f, 'fieldmap', 20)).toBeGreaterThan(r0);
      expect(fieldMapResidual(f, 'fieldmap', -20)).toBeGreaterThan(r0);
    }
    // 7 T: the pair leaves a residual several times larger than at 3 T, and larger than the field map's.
    expect(fieldMapResidual('7', 'topup')).toBeGreaterThan(3 * fieldMapResidual('3', 'topup'));
    expect(fieldMapResidual('7', 'topup')).toBeGreaterThan(fieldMapResidual('7', 'fieldmap'));
    expectInCaption(page, title, 'At 3 T, the pair corrects as well as the field map', 'the residual grows in both directions', 'at 7 T, the frontal region is folded');
  });
});

describe('design-acquisition/high-field', () => {
  const page = 'design-acquisition/high-field';
  const title = 'Laminar profiles and draining veins';

  it(title, () => {
    for (const layer of ['deep', 'middle', 'superficial'] as const) {
      const r = laminar(layer, 0.8);
      // Gradient echo is largest and higher at the surface than at the active layer, whatever layer is active.
      expect(r.max.ge, layer).toBeGreaterThan(r.max.se);
      expect(r.surfaceRatio, layer).toBeGreaterThan(1);
      // Spin echo and VASO peak at the active layer, with smaller amplitudes.
      expect(r.sePeak, layer).toBe(layer);
      expect(r.vasoPeak, layer).toBe(layer);
      expect(r.max.vaso, layer).toBeLessThan(r.max.se);
      // 1.5–2.5 mm voxels: one or two voxels across the cortex, and every profile flattens.
      for (const v of [1.5, 2, 2.5]) {
        const b = laminar(layer, v);
        expect(b.across).toBeGreaterThanOrEqual(1);
        expect(b.across).toBeLessThanOrEqual(2);
        for (const k of ['ge', 'se', 'vaso'] as const) expect(b.spread[k], `${layer} ${v} ${k}`).toBeLessThan(r.spread[k]);
      }
    }
    expectInCaption(page, title, 'Gradient-echo BOLD (red) is largest', 'Spin echo and VASO (blood volume) peak at the active layer', 'Increase the voxel size to 1.5–2.5 mm: with one or two voxels across the cortex');
  });
});

describe('design-acquisition/localizers', () => {
  const page = 'design-acquisition/localizers';
  const title = 'Independent vs circular selection';

  it(title, () => {
    expect(componentConst('design/LocalizerDemo.tsx', 'N_ROI')).toBe(100);
    // True X − Y = 0: independent methods measure about zero; X − Y selection gives a large effect, X vs baseline a
    // smaller but still clearly nonzero one.
    const z = localizerSim(0);
    for (const m of ['loc', 'split'] as const) expect(Math.abs(z[m].est), m).toBeLessThan(0.05);
    expect(z.circ.est).toBeGreaterThan(z.xbase.est);
    expect(z.xbase.est).toBeGreaterThan(1);
    // A true effect: the independent methods track the true effect in their voxels, the circular ones overestimate it.
    const one = localizerSim(1);
    for (const m of ['loc', 'split'] as const) expect(Math.abs(one[m].est - one[m].tru), m).toBeLessThan(0.05);
    for (const m of ['xbase', 'circ'] as const) expect(one[m].est, m).toBeGreaterThan(one[m].tru + 1);
    // Selecting fewer voxels (1 % instead of 5 %) makes the circular bias larger.
    expect(localizerSim(0, 1).circ.est).toBeGreaterThan(z.circ.est);
    expectInCaption(page, title, '100 of which form a region', 'With a true X − Y effect of zero, the two independent methods measure zero', 'Select fewer voxels to make the circular bias larger');
  });
});

describe('design-acquisition/multi-echo', () => {
  // MultiEchoDemo: 3 echoes (default) with { field: 3, voxel: 2.5, te: 12, mb: 3, R: 2 } against one echo at
  // TE 30 ms with the same TR; CNR ratio for T2* = 10…80 ms in 2-ms steps.
  const page = 'design-acquisition/multi-echo';
  const title = 'Echoes, TE-dependence and combined sensitivity';

  it(title, () => {
    const proto: Protocol = { field: 3, voxel: 2.5, te: 12, mb: 3, R: 2, echoes: 3 };
    const single: Protocol = { ...proto, echoes: 1, te: 30, tr: timing(proto).tr };
    const AX = Array.from({ length: 36 }, (_, i) => 10 + i * 2);
    const gain = AX.map((v) => sensitivity(proto, { t2s: v }).cnr / sensitivity(single, { t2s: v }).cnr);
    // Smallest gain for T2* between 20 and 30 ms; largest at the shortest T2*; grows again at long T2*.
    const tMin = AX[argmin(gain)];
    expect(tMin).toBeGreaterThanOrEqual(20);
    expect(tMin).toBeLessThanOrEqual(30);
    expect(argmax(gain)).toBe(0);
    expect(gain[AX.length - 1]).toBeGreaterThan(gain[argmin(gain)] + 0.3);
    expectInCaption(page, title, 'single echo at TE 30 ms', 'smallest for T2* around 20–30 ms', 'a single TE of 30 ms');
  });
});

describe('design-acquisition/physio-recording', () => {
  // PhysioAliasDemo: defaults TR 2 s, heart rate 66 bpm; the task band is below 0.1 Hz.
  const page = 'design-acquisition/physio-recording';
  const title = 'Aliasing of physiological fluctuations';

  it(title, () => {
    // At TR 2 s the 1.1-Hz pulsation appears at about 0.1 Hz.
    expect(aliasFreq(66 / 60, 2)).toBeCloseTo(0.1, 6);
    // A few beats per minute either way (62–64 or 68–70 bpm) moves it between the task band and 0.17 Hz.
    expect(aliasFreq(63 / 60, 2)).toBeLessThan(0.1);
    expect(aliasFreq(70 / 60, 2)).toBeGreaterThan(0.15);
    // Below TR 0.4 s, heart rates up to 75 bpm lie below the Nyquist frequency and are not aliased; at TR 0.5 s the
    // default heart rate is.
    for (let hr = 50; hr <= 75; hr++) expect(aliasFreq(hr / 60, 0.4), `${hr} bpm`).toBeCloseTo(hr / 60, 9);
    expect(aliasFreq(66 / 60, 0.5)).toBeLessThan(1);
    expectInCaption(page, title, 'At TR 2 s, the fast pulsation turns into a slow, irregular wave', 'often into the task band', 'Shorten TR below about 0.4 s');
  });
});

describe('design-acquisition/scan-time', () => {
  // ScanTimeDemo: power = tTestPower(effect / √((1 + ratio² / trials) / n), n − 1, 0.05); defaults effect 0.5,
  // ratio 5, n 30, trials 40.
  const power = (ratio: number, n: number, trials: number) => tTestPower(0.5 / Math.sqrt((1 + (ratio * ratio) / trials) / n), n - 1, 0.05);
  const page = 'design-acquisition/scan-time';
  const title = 'Trials vs participants';

  it(title, () => {
    // Adding trials levels off below the ceiling set by between-subject variability.
    const ceiling = tTestPower(0.5 * Math.sqrt(30), 29, 0.05);
    const byTrials = [5, 10, 20, 40, 80, 200].map((t) => power(5, 30, t));
    byTrials.forEach((p, i) => i > 0 && expect(p).toBeGreaterThan(byTrials[i - 1]));
    expect(byTrials[byTrials.length - 1]).toBeLessThan(ceiling);
    // Doubling trials vs doubling participants: well under half as useful at the default trial SD (5), nearly as
    // useful (over 70 %) at a large trial SD (20).
    const ratioOfGains = (r: number) => (power(r, 30, 80) - power(r, 30, 40)) / (power(r, 60, 40) - power(r, 30, 40));
    expect(ratioOfGains(5)).toBeLessThan(0.5);
    expect(ratioOfGains(20)).toBeGreaterThan(0.7);
    expectInCaption(page, title, 'levels off below the ceiling', 'the number of trials becomes nearly as important as the number of participants');
  });
});

describe('design-acquisition/structural-scans', () => {
  const page = 'design-acquisition/structural-scans';
  const title = 'Inversion recovery and the choice of TI';

  it(title, () => {
    expect(componentConst('acquisition/InversionDemo.tsx', 'TR_INV')).toBe(2300);
    // At 3 T the white − grey difference peaks between 750 and 1000 ms and stays within 5 % of its peak up to 1000 ms.
    const tis = Array.from({ length: 381 }, (_, i) => 100 + 5 * i);
    const c = tis.map((ti) => mprage('3', ti, 'wm') - mprage('3', ti, 'gm'));
    const best = tis[argmax(c)];
    expect(best).toBeGreaterThanOrEqual(750);
    expect(best).toBeLessThanOrEqual(1000);
    expect(mprage('3', 1000, 'wm') - mprage('3', 1000, 'gm')).toBeGreaterThan(0.95 * Math.max(...c));
    // Each tissue goes dark at its zero crossing (the readout's null TI).
    for (const t of ['wm', 'gm', 'csf'] as const) expect(mprage('3', nullTi('3', t), t)).toBeLessThan(0.02);
    expectInCaption(page, title, 'an inversion every 2.3 s', 'grey–white contrast is best around 800–1000 ms at 3 T');
  });
});
