/**
 * Synthetic 2D images for the MR demos: an axial brain-like phantom with tissue labels,
 * a susceptibility field map, a simplified EPI distortion model, and blurring/sampling
 * helpers. Images are N × N, row-major, row 0 = anterior (top of the display).
 */
import type { Tissue } from './mr';

export const LABEL = { background: 0, csf: 1, gm: 2, wm: 3 } as const;

/** Axial slice phantom: CSF rim, folded cortex, white matter, ventricles and deep grey matter. */
export function brainPhantom(n: number): Uint8Array {
  const lab = new Uint8Array(n * n);
  for (let iy = 0; iy < n; iy++) {
    for (let ix = 0; ix < n; ix++) {
      const x = ((ix + 0.5) / n) * 2 - 1;
      const y = 1 - ((iy + 0.5) / n) * 2; // +1 = anterior
      const rho = Math.hypot(x / 0.74, y / 0.92);
      if (rho > 0.95) continue;
      const th = Math.atan2(y, x);
      let l: number = LABEL.wm;
      const inner = 0.8 + 0.045 * Math.sin(9 * th) + 0.025 * Math.sin(17 * th + 1);
      if (rho > 0.915) l = LABEL.csf;
      else if (rho > inner) l = LABEL.gm;
      // Interhemispheric fissure
      if (Math.abs(x) < 0.018 && (y > 0.35 || y < -0.55)) l = LABEL.csf;
      // Deep grey matter (thalamus/caudate)
      for (const sx of [-1, 1]) {
        if (Math.hypot((x - sx * 0.2) / 0.11, (y + 0.04) / 0.14) < 1) l = LABEL.gm;
        // Lateral ventricles
        if (Math.hypot((x - sx * 0.085) / 0.05, (y - 0.12) / 0.24) < 1) l = LABEL.csf;
      }
      lab[iy * n + ix] = l;
    }
  }
  return lab;
}

/** Image intensities from labels and a per-tissue signal value. */
export function renderPhantom(lab: Uint8Array, values: { csf: number; gm: number; wm: number }): Float64Array {
  const out = new Float64Array(lab.length);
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
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      const v = img[y * n + x];
      if (v === 0) continue;
      const yy = y + direction * field[y * n + x] * pxPerHz;
      const y0 = Math.floor(yy);
      const a = yy - y0;
      if (y0 >= 0 && y0 < n) out[y0 * n + x] += v * (1 - a);
      if (y0 + 1 >= 0 && y0 + 1 < n) out[(y0 + 1) * n + x] += v * a;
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
