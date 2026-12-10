/**
 * 2D images for the MR demos: a real axial brain slice (MNI152 template) with tissue labels and fractions,
 * a susceptibility field map, a simplified EPI distortion model, and blurring/sampling
 * helpers. Images are N × N, row-major, row 0 = anterior (top of the display).
 */
import type { Tissue } from './mr';
import { MNI_SLICE } from './data/mni-slice';

export const LABEL = { background: 0, csf: 1, gm: 2, wm: 3 } as const;

/** Tissue fractions of an n × n slice (each pixel's share of grey matter, white matter and CSF). */
export interface Fractions {
  gm: Float64Array;
  wm: Float64Array;
  csf: Float64Array;
}

const fractionCache = new Map<number, Fractions>();
const labelFractions = new WeakMap<Uint8Array, Fractions>();

function decode(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Tissue fractions of the real axial slice (MNI152 template, z = +12 mm, 210 mm field of view),
 * area-averaged onto an n × n grid. Row 0 = anterior, column 0 = the participant's left.
 */
export function sliceFractions(n: number): Fractions {
  const hit = fractionCache.get(n);
  if (hit) return hit;
  const N = MNI_SLICE.n;
  const src = { gm: decode(MNI_SLICE.gm), wm: decode(MNI_SLICE.wm), csf: decode(MNI_SLICE.csf) };
  const out: Fractions = { gm: new Float64Array(n * n), wm: new Float64Array(n * n), csf: new Float64Array(n * n) };
  // Overlap of each source column/row [k, k+1) with each target pixel [i·N/n, (i+1)·N/n).
  const weights = (): { j: number; k: number; w: number }[] => {
    const list: { j: number; k: number; w: number }[] = [];
    const step = N / n;
    for (let j = 0; j < n; j++) {
      const a = j * step;
      const b = a + step;
      for (let k = Math.floor(a); k < Math.min(N, Math.ceil(b)); k++) {
        const w = Math.min(b, k + 1) - Math.max(a, k);
        if (w > 0) list.push({ j, k, w: w / step });
      }
    }
    return list;
  };
  const W = weights();
  for (const t of ['gm', 'wm', 'csf'] as const) {
    const s = src[t];
    const o = out[t];
    for (const r of W) for (const c of W) o[r.j * n + c.j] += (r.w * c.w * s[r.k * N + c.k]) / 255;
  }
  fractionCache.set(n, out);
  return out;
}

/**
 * Axial brain slice with tissue labels, from a real template (MNI152NLin2009cAsym; an average of
 * 152 adult brains): each pixel takes its most abundant tissue, background where brain tissue covers
 * less than half the pixel. The label map remembers its tissue fractions, so renderPhantom can draw
 * partial-volume intensities.
 */
export function brainPhantom(n: number): Uint8Array {
  const f = sliceFractions(n);
  const lab = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const g = f.gm[i];
    const w = f.wm[i];
    const c = f.csf[i];
    if (g + w + c < 0.5) continue;
    lab[i] = g >= w && g >= c ? LABEL.gm : w >= c ? LABEL.wm : LABEL.csf;
  }
  labelFractions.set(lab, f);
  return lab;
}

/**
 * Image intensities from a per-tissue signal value. For a label map made by brainPhantom, each pixel
 * mixes the tissue values by its tissue fractions (partial volume); otherwise each label takes its value.
 */
export function renderPhantom(lab: Uint8Array, values: { csf: number; gm: number; wm: number }): Float64Array {
  const out = new Float64Array(lab.length);
  const f = labelFractions.get(lab);
  if (f) {
    for (let i = 0; i < lab.length; i++) out[i] = f.gm[i] * values.gm + f.wm[i] * values.wm + f.csf[i] * values.csf;
    return out;
  }
  for (let i = 0; i < lab.length; i++) {
    const l = lab[i];
    out[i] = l === LABEL.csf ? values.csf : l === LABEL.gm ? values.gm : l === LABEL.wm ? values.wm : 0;
  }
  return out;
}

export function tissueValues(tissues: { csf: Tissue; gm: Tissue; wm: Tissue }, f: (t: Tissue) => number) {
  return { csf: f(tissues.csf), gm: f(tissues.gm), wm: f(tissues.wm) };
}

/**
 * Off-resonance field (Hz) at 3 T from air–tissue interfaces: a strong source above the
 * frontal sinuses (anterior midline) and weaker ones near the ear canals (lateral).
 */
export function fieldMap3T(n: number): Float64Array {
  const out = new Float64Array(n * n);
  const blobs = [
    { x: 0, y: 0.98, s: 0.17, a: 140 },
    { x: -0.78, y: 0.05, s: 0.12, a: 70 },
    { x: 0.78, y: 0.05, s: 0.12, a: 70 },
  ];
  for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) {
    const x = ((ix + 0.5) / n) * 2 - 1;
    const y = 1 - ((iy + 0.5) / n) * 2;
    let v = 0;
    for (const b of blobs) v += b.a * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.s * b.s));
    out[iy * n + ix] = v;
  }
  return out;
}

/**
 * Simplified EPI distortion along the phase-encoding (vertical) axis: each pixel moves by
 * `shiftPx(x, y) = field · pxPerHz · direction` pixels, with intensity splatted linearly
 * (so stretched regions get darker and compressed regions brighter).
 * direction = +1 moves signal towards the bottom of the image (posterior), −1 towards the top.
 */
export function distortEPI(img: Float64Array, field: Float64Array, n: number, pxPerHz: number, direction: 1 | -1): Float64Array {
  const out = new Float64Array(n * n);
  // Each source pixel spans [y − ½, y + ½]; its edges move by the displacement interpolated at the edge,
  // and its signal is spread uniformly over the interval they land on (stretching dilutes, compression piles up).
  const disp = (x: number, y: number) => direction * field[Math.min(n - 1, Math.max(0, y)) * n + x] * pxPerHz;
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      const v = img[y * n + x];
      if (v === 0) continue;
      const d = disp(x, y);
      let a = y - 0.5 + 0.5 * (d + disp(x, y - 1));
      let b = y + 0.5 + 0.5 * (d + disp(x, y + 1));
      if (a > b) [a, b] = [b, a];
      const len = Math.max(b - a, 1e-6);
      // Target pixel k spans [k − ½, k + ½].
      for (let k = Math.max(0, Math.floor(a + 0.5)); k <= Math.min(n - 1, Math.floor(b + 0.5)); k++) {
        const w = Math.min(b, k + 0.5) - Math.max(a, k - 0.5);
        if (w > 0) out[k * n + x] += (v * w) / len;
      }
    }
  }
  return out;
}

/**
 * Approximate inverse of `distortEPI` given a field map (Hz, in undistorted space): each output
 * pixel takes the intensity found at its displaced position along the phase-encoding axis,
 * multiplied by the local Jacobian 1 + d(shift)/dy to undo the intensity pile-up. Where the
 * distortion folded several locations onto one, the information is lost and cannot be restored.
 */
export function unwarpEPI(img: Float64Array, field: Float64Array, n: number, pxPerHz: number, direction: 1 | -1): Float64Array {
  const out = new Float64Array(n * n);
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      const shift = (yy: number) => direction * field[yy * n + x] * pxPerHz;
      const ya = Math.max(0, y - 1);
      const yb = Math.min(n - 1, y + 1);
      const jac = 1 + (shift(yb) - shift(ya)) / (yb - ya);
      const pos = y + shift(y);
      const y0 = Math.floor(pos);
      const a = pos - y0;
      const v0 = y0 >= 0 && y0 < n ? img[y0 * n + x] : 0;
      const v1 = y0 + 1 >= 0 && y0 + 1 < n ? img[(y0 + 1) * n + x] : 0;
      out[y * n + x] = Math.max(0, ((1 - a) * v0 + a * v1) * jac);
    }
  }
  return out;
}

/**
 * Through-plane dephasing (signal dropout) in a gradient-echo slice: the field varies by
 * Δf across the slice, so spins dephase by up to 2π·Δf·TE and the signal falls to
 * |sinc(Δf·TE)|. Here the through-plane variation is approximated as the local field
 * offset times thickness / 15 mm, a deliberately crude model.
 */
export function dropoutFactor(fieldHz: number, thicknessMm: number, teMs: number): number {
  const df = (Math.abs(fieldHz) * thicknessMm) / 15;
  const z = df * (teMs / 1000);
  return z < 1e-9 ? 1 : Math.abs(Math.sin(Math.PI * z) / (Math.PI * z));
}

/** Separable Gaussian blur with standard deviation sigma (pixels); the kernel is renormalized at the edges. */
export function gaussianBlur(img: Float64Array, w: number, h: number, sigma: number): Float64Array {
  if (sigma < 1e-3) return Float64Array.from(img);
  const r = Math.ceil(3 * sigma);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const tmp = new Float64Array(w * h);
  const out = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    let ws = 0;
    for (let j = -r; j <= r; j++) {
      const xx = x + j;
      if (xx >= 0 && xx < w) {
        s += img[y * w + xx] * k[j + r];
        ws += k[j + r];
      }
    }
    tmp[y * w + x] = s / ws;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    let ws = 0;
    for (let j = -r; j <= r; j++) {
      const yy = y + j;
      if (yy >= 0 && yy < h) {
        s += tmp[yy * w + x] * k[j + r];
        ws += k[j + r];
      }
    }
    out[y * w + x] = s / ws;
  }
  return out;
}

/** Average over blocks of `f` × `f` pixels (voxel sampling), returned at the original size. */
export function blockAverage(img: Float64Array, w: number, h: number, f: number): Float64Array {
  const out = new Float64Array(w * h);
  if (f <= 1) return Float64Array.from(img);
  for (let by = 0; by < h; by += f) for (let bx = 0; bx < w; bx += f) {
    let s = 0;
    let c = 0;
    for (let y = by; y < Math.min(h, by + f); y++) for (let x = bx; x < Math.min(w, bx + f); x++) {
      s += img[y * w + x];
      c++;
    }
    const m = s / c;
    for (let y = by; y < Math.min(h, by + f); y++) for (let x = bx; x < Math.min(w, bx + f); x++) out[y * w + x] = m;
  }
  return out;
}

/** Seeded uniform random numbers in [0, 1) (Park–Miller), for reproducible noise. */
export function seededRandom(seed = 1): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Standard normal samples (Box–Muller) from a uniform generator. */
export function gaussianNoise(rand: () => number): () => number {
  return () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}
