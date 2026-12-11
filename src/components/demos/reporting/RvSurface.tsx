/**
 * Inflated fsaverage4 surface for the visualization page: like SurfaceView, but each vertex's colour can be blended
 * over the anatomy with an opacity (for "dual-coded" maps) and an iso-line can be drawn where |value| crosses the
 * threshold. Colour maps: blue–red diverging, jet rainbow, or hot (positive values only).
 */
import { useEffect, useMemo, useRef } from 'react';
import { colormaps } from '../../../lib/dsp/colormaps';
import { dualAlpha, isoSegments, jet } from '../../../lib/fmri/reporting-vis';
import type { SurfMesh } from '../../../lib/fmri/realsurface';

export type RvCmap = 'rdbu' | 'jet' | 'hot';
export type RvMode = 'threshold' | 'all' | 'dual';
type View = 'L-lat' | 'R-lat' | 'L-med' | 'R-med';
const VIEWS: View[] = ['L-lat', 'R-lat', 'L-med', 'R-med'];
const TITLES: Record<View, string> = {
  'L-lat': 'Left, outside',
  'R-lat': 'Right, outside',
  'L-med': 'Left, inside',
  'R-med': 'Right, inside',
};

interface Geom {
  order: Uint32Array;
  shade: Float32Array;
  u: Float32Array;
  w: Float32Array;
  box: [number, number, number, number];
}
const cache = new WeakMap<SurfMesh, Partial<Record<View, Geom>>>();

function geom(mesh: SurfMesh, view: View): Geom {
  let c = cache.get(mesh);
  if (!c) cache.set(mesh, (c = {}));
  if (c[view]) return c[view]!;
  const left = view[0] === 'L';
  const fromNeg = view === 'L-lat' || view === 'R-med';
  const half = mesh.nAll / 2;
  const P = mesh.infl;
  const u = new Float32Array(mesh.nAll);
  const w = new Float32Array(mesh.nAll);
  const box: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let v = 0; v < mesh.nAll; v++) {
    u[v] = fromNeg ? -P[v * 3 + 1] : P[v * 3 + 1];
    w[v] = -P[v * 3 + 2];
    if (left === v < half) {
      box[0] = Math.min(box[0], u[v]);
      box[1] = Math.max(box[1], u[v]);
      box[2] = Math.min(box[2], w[v]);
      box[3] = Math.max(box[3], w[v]);
    }
  }
  const F = mesh.faces;
  const items: { f: number; d: number; s: number }[] = [];
  for (let f = 0; f < F.length / 3; f++) {
    const a = F[f * 3];
    if (left !== a < half) continue;
    const b = F[f * 3 + 1];
    const cc = F[f * 3 + 2];
    const e1 = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]);
    const e2 = [0, 1, 2].map((k) => P[cc * 3 + k] - P[a * 3 + k]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    const facing = (fromNeg ? -n[0] : n[0]) / len;
    const lam = Math.abs(0.85 * facing + 0.35 * (n[2] / len));
    const x = (P[a * 3] + P[b * 3] + P[cc * 3]) / 3;
    items.push({ f, d: fromNeg ? -x : x, s: 0.45 + 0.55 * Math.min(1, lam) });
  }
  items.sort((p, q) => p.d - q.d);
  const g = { order: Uint32Array.from(items, (i) => i.f), shade: Float32Array.from(items, (i) => i.s), u, w, box };
  c[view] = g;
  return g;
}

/** RGB of a value on a colour map scaled to ±vmax (hot: 0–vmax). */
export function rvColor(v: number, vmax: number, cmap: RvCmap): [number, number, number] {
  const map = cmap === 'jet' ? jet : cmap === 'hot' ? colormaps.hot : colormaps.rdbu;
  const x = cmap === 'hot' ? Math.max(0, Math.min(1, v / vmax)) : (Math.max(-1, Math.min(1, v / vmax)) + 1) / 2;
  const k = cmap === 'hot' ? Math.round(60 + 195 * x) : Math.round(x * 255);
  return [map[k * 3], map[k * 3 + 1], map[k * 3 + 2]];
}

export default function RvSurface(props: {
  mesh: SurfMesh;
  /** One value per compact (cortical) vertex. */
  values: ArrayLike<number>;
  threshold: number;
  vmax: number;
  mode: RvMode;
  cmap: RvCmap;
  contour?: boolean;
  title?: string;
  ariaLabel: string;
  viewWidth?: number;
}) {
  const { mesh, values, threshold, vmax, mode, cmap, contour } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const vw = props.viewWidth ?? 180;
  const vh = Math.round(vw * 0.68);
  const W = 2 * vw;
  const H = 2 * (vh + 16);

  // Per full-mesh vertex: anatomy grey, overlay colour and overlay opacity.
  const vc = useMemo(() => {
    const out = new Float32Array(mesh.nAll * 4);
    for (let v = 0; v < mesh.nAll; v++) {
      const c = mesh.compact[v];
      const g = c < 0 ? 120 : mesh.sulc[v] > 0 ? 150 : 200;
      let rgb: [number, number, number] = [g, g, g];
      let a = 0;
      if (c >= 0) {
        const val = values[c];
        const shown = cmap !== 'hot' || val > 0;
        if (Number.isFinite(val) && shown) {
          if (mode === 'all') a = 1;
          else if (mode === 'threshold') a = Math.abs(val) >= threshold ? 1 : 0;
          else a = dualAlpha(val, threshold);
          if (a > 0) rgb = rvColor(val, vmax, cmap);
        }
      }
      out.set([rgb[0], rgb[1], rgb[2], a], v * 4);
    }
    return out;
  }, [mesh, values, threshold, vmax, mode, cmap]);

  const segs = useMemo(() => {
    if (!contour) return [];
    const full = (v: number) => {
      const c = mesh.compact[v];
      if (c < 0) return NaN;
      const x = values[c];
      return cmap === 'hot' && x < 0 ? 0 : x;
    };
    return isoSegments(mesh.faces, full, threshold);
  }, [mesh, values, threshold, contour, cmap]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr;
    cv.height = H * dpr;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = '11px system-ui, sans-serif';
    const F = mesh.faces;
    const half = mesh.nAll / 2;
    VIEWS.forEach((view, k) => {
      const g = geom(mesh, view);
      const [u0, u1, w0, w1] = g.box;
      const sc = Math.min((vw - 8) / (u1 - u0), (vh - 4) / (w1 - w0));
      const ox = (k % 2) * vw + (vw - (u1 - u0) * sc) / 2 - u0 * sc;
      const oy = Math.floor(k / 2) * (vh + 16) + 16 + (vh - (w1 - w0) * sc) / 2 - w0 * sc;
      ctx.fillStyle = '#777';
      ctx.fillText(TITLES[view], (k % 2) * vw + 4, Math.floor(k / 2) * (vh + 16) + 12);
      for (let i = 0; i < g.order.length; i++) {
        const f = g.order[i];
        const vs = [F[f * 3], F[f * 3 + 1], F[f * 3 + 2]];
        let r = 0,
          gg = 0,
          b = 0;
        for (const v of vs) {
          const a = vc[v * 4 + 3];
          const anat = mesh.compact[v] < 0 ? 120 : mesh.sulc[v] > 0 ? 150 : 200;
          r += anat * (1 - a) + vc[v * 4] * a;
          gg += anat * (1 - a) + vc[v * 4 + 1] * a;
          b += anat * (1 - a) + vc[v * 4 + 2] * a;
        }
        const sh = g.shade[i] / 3;
        ctx.fillStyle = `rgb(${Math.round(r * sh)},${Math.round(gg * sh)},${Math.round(b * sh)})`;
        ctx.beginPath();
        ctx.moveTo(ox + g.u[vs[0]] * sc, oy + g.w[vs[0]] * sc);
        ctx.lineTo(ox + g.u[vs[1]] * sc, oy + g.w[vs[1]] * sc);
        ctx.lineTo(ox + g.u[vs[2]] * sc, oy + g.w[vs[2]] * sc);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
      if (segs.length) {
        // Iso-lines on the visible side only: keep segments whose vertices face the viewer (inflated x on the near side).
        const left = view[0] === 'L';
        const fromNeg = view === 'L-lat' || view === 'R-med';
        const P = mesh.infl;
        let xs = 0,
          n = 0;
        for (let v = left ? 0 : half; v < (left ? half : mesh.nAll); v++) {
          xs += P[v * 3];
          n++;
        }
        const cx = xs / n;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (const [a1, b1, t1, a2, b2, t2] of segs) {
          if (left !== a1 < half) continue;
          const near = fromNeg ? P[a1 * 3] < cx && P[a2 * 3] < cx : P[a1 * 3] > cx && P[a2 * 3] > cx;
          if (!near) continue;
          const pu1 = g.u[a1] + (g.u[b1] - g.u[a1]) * t1;
          const pw1 = g.w[a1] + (g.w[b1] - g.w[a1]) * t1;
          const pu2 = g.u[a2] + (g.u[b2] - g.u[a2]) * t2;
          const pw2 = g.w[a2] + (g.w[b2] - g.w[a2]) * t2;
          ctx.moveTo(ox + pu1 * sc, oy + pw1 * sc);
          ctx.lineTo(ox + pu2 * sc, oy + pw2 * sc);
        }
        ctx.stroke();
      }
    });
  }, [mesh, vc, segs, W, H, vw, vh]);

  return (
    <figure style={{ margin: 0, maxWidth: W, width: '100%' }}>
      {props.title && <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: 2 }}>{props.title}</div>}
      <canvas
        ref={ref}
        role="img"
        aria-label={props.ariaLabel}
        style={{ width: '100%', height: 'auto', aspectRatio: `${W} / ${H}`, display: 'block' }}
      />
    </figure>
  );
}

/** Colour bar for RvSurface's maps. */
export function RvColorbar(props: { vmax: number; cmap: RvCmap; label: string; width?: number }) {
  const { vmax, cmap, label, width = 220 } = props;
  const stops = Array.from({ length: 21 }, (_, i) => {
    const v = cmap === 'hot' ? (i / 20) * vmax : (i / 10 - 1) * vmax;
    const [r, g, b] = rvColor(v, vmax, cmap);
    return `rgb(${r},${g},${b}) ${i * 5}%`;
  });
  return (
    <div style={{ width, maxWidth: '100%', fontSize: '0.75rem' }}>
      <div style={{ height: 10, borderRadius: 2, background: `linear-gradient(to right, ${stops.join(',')})` }} />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>{cmap === 'hot' ? '0' : (-vmax).toFixed(0)}</span>
        <span>{label}</span>
        <span>{vmax.toFixed(0)}</span>
      </div>
    </div>
  );
}
