/**
 * Inflated cortical surface (fsaverage4) drawn on a canvas: lateral and medial views of each hemisphere, with a map
 * painted over the sulcal pattern. Values are per cortical (compact) vertex; vertices whose |value| is below the
 * threshold, NaN, or on the medial wall show the grey anatomy. Optional categorical labels (clusters, parcels) and
 * an outlined vertex set. Faces are sorted back to front once per view (painter's algorithm).
 */
import { useEffect, useMemo, useRef } from 'react';
import { colormaps } from '../../../lib/dsp/colormaps';
import type { SurfMesh } from '../../../lib/fmri/realsurface';

export type SurfViewName = 'L-lat' | 'L-med' | 'R-lat' | 'R-med';
const VIEW_TITLES: Record<SurfViewName, string> = {
  'L-lat': 'Left, outside',
  'L-med': 'Left, inside',
  'R-lat': 'Right, outside',
  'R-med': 'Right, inside',
};

/** Categorical colours for clusters / parcels (cycled). */
export const LABEL_COLORS = [
  '#e6194b',
  '#3cb44b',
  '#4363d8',
  '#f58231',
  '#911eb4',
  '#42d4f4',
  '#f032e6',
  '#bfef45',
  '#469990',
  '#9a6324',
  '#800000',
  '#000075',
];

interface ViewGeom {
  order: Uint32Array;
  shade: Float32Array;
  /** Screen coordinates per full-mesh vertex (only this hemisphere's are meaningful). */
  u: Float32Array;
  w: Float32Array;
  box: [number, number, number, number];
}

const geomCache = new WeakMap<SurfMesh, Partial<Record<SurfViewName, ViewGeom>>>();

function viewGeom(mesh: SurfMesh, view: SurfViewName): ViewGeom {
  let c = geomCache.get(mesh);
  if (!c) geomCache.set(mesh, (c = {}));
  if (c[view]) return c[view]!;
  const left = view[0] === 'L';
  // Viewer on −x for the left lateral and right medial views, on +x otherwise.
  const fromNeg = view === 'L-lat' || view === 'R-med';
  const half = mesh.nAll / 2;
  const P = mesh.infl;
  const u = new Float32Array(mesh.nAll);
  const w = new Float32Array(mesh.nAll);
  let u0 = Infinity,
    u1 = -Infinity,
    w0 = Infinity,
    w1 = -Infinity;
  for (let v = 0; v < mesh.nAll; v++) {
    const y = P[v * 3 + 1];
    const z = P[v * 3 + 2];
    u[v] = fromNeg ? -y : y;
    w[v] = -z;
    if (left === v < half) {
      u0 = Math.min(u0, u[v]);
      u1 = Math.max(u1, u[v]);
      w0 = Math.min(w0, w[v]);
      w1 = Math.max(w1, w[v]);
    }
  }
  const faces: number[] = [];
  const depth: number[] = [];
  const shadeAll: number[] = [];
  const F = mesh.faces;
  for (let f = 0; f < F.length / 3; f++) {
    const a = F[f * 3];
    if (left !== a < half) continue;
    const b = F[f * 3 + 1];
    const cc = F[f * 3 + 2];
    const ax = P[a * 3],
      ay = P[a * 3 + 1],
      az = P[a * 3 + 2];
    const e1 = [P[b * 3] - ax, P[b * 3 + 1] - ay, P[b * 3 + 2] - az];
    const e2 = [P[cc * 3] - ax, P[cc * 3 + 1] - ay, P[cc * 3 + 2] - az];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    const nx = n[0] / len;
    const facing = fromNeg ? -nx : nx;
    // Also light slightly from above.
    const lam = Math.abs(0.85 * facing + 0.35 * (n[2] / len));
    const x = (ax + P[b * 3] + P[cc * 3]) / 3;
    faces.push(f);
    depth.push(fromNeg ? -x : x);
    shadeAll.push(0.45 + 0.55 * Math.min(1, lam));
  }
  const idx = faces.map((_, i) => i).sort((i, j) => depth[i] - depth[j]);
  const g: ViewGeom = {
    order: Uint32Array.from(idx, (i) => faces[i]),
    shade: Float32Array.from(idx, (i) => shadeAll[i]),
    u,
    w,
    box: [u0, u1, w0, w1],
  };
  c[view] = g;
  return g;
}

export interface SurfaceViewProps {
  mesh: SurfMesh;
  /** One value per compact vertex (or null for anatomy only). */
  values?: ArrayLike<number> | null;
  /** Show |value| ≥ threshold (default 0: everything). */
  threshold?: number;
  /** Colour scale limit (default: max |value|). */
  vmax?: number;
  /** 'signed': blue–red around zero; 'positive': hot map from threshold to vmax. */
  scale?: 'signed' | 'positive';
  /** Categorical label per compact vertex (≥ 0 coloured, −1 none); drawn instead of values where ≥ 0. */
  labels?: ArrayLike<number> | null;
  labelColors?: string[];
  /** Compact vertices to draw in dark outline colour (for example a region of interest). */
  outline?: ArrayLike<number> | null;
  views?: SurfViewName[];
  title?: string;
  /** Accessible description. */
  ariaLabel?: string;
  /** Pixel width of each view at 1× (default 180). */
  viewWidth?: number;
  onPick?: (v: number | null) => void;
}

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export default function SurfaceView(props: SurfaceViewProps) {
  const {
    mesh,
    values,
    threshold = 0,
    scale = 'signed',
    labels,
    outline,
    views = ['L-lat', 'R-lat', 'L-med', 'R-med'],
    viewWidth = 180,
  } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const cols = Math.min(views.length, 2);
  const rowsN = Math.ceil(views.length / cols);
  const vw = viewWidth;
  const vh = Math.round(viewWidth * 0.68);
  const W = cols * vw;
  const H = rowsN * (vh + 16);
  const vmax = useMemo(() => {
    if (props.vmax) return props.vmax;
    let m = 0;
    if (values) for (let i = 0; i < values.length; i++) if (Number.isFinite(values[i])) m = Math.max(m, Math.abs(values[i]));
    return m || 1;
  }, [values, props.vmax]);

  // Per full-mesh vertex colour.
  const vcol = useMemo(() => {
    const out = new Float32Array(mesh.nAll * 4); // r, g, b, isOverlay
    const outlined = new Uint8Array(mesh.cortex.length);
    if (outline) for (let i = 0; i < outline.length; i++) outlined[outline[i]] = 1;
    const lc = (props.labelColors ?? LABEL_COLORS).map(hexToRgb);
    const map = scale === 'signed' ? colormaps.rdbu : colormaps.hot;
    for (let v = 0; v < mesh.nAll; v++) {
      const s = mesh.sulc[v];
      let g = s > 0 ? 150 : 200; // sulci darker
      const c = mesh.compact[v];
      if (c < 0) g = 120;
      let r = g,
        gg = g,
        b = g,
        over = 0;
      if (c >= 0) {
        const lab = labels ? labels[c] : -1;
        const val = values ? values[c] : NaN;
        if (lab >= 0) {
          [r, gg, b] = lc[lab % lc.length];
          over = 1;
        } else if (Number.isFinite(val) && Math.abs(val) >= threshold && (scale === 'signed' || val > 0)) {
          let k: number;
          if (scale === 'signed') k = Math.round(((Math.max(-1, Math.min(1, val / vmax)) + 1) / 2) * 255);
          else k = Math.round(70 + 185 * Math.max(0, Math.min(1, (val - threshold) / Math.max(vmax - threshold, 1e-9))));
          r = map[k * 3];
          gg = map[k * 3 + 1];
          b = map[k * 3 + 2];
          over = 1;
        }
        if (outlined[c]) {
          r = 20;
          gg = 20;
          b = 20;
          over = 1;
        }
      }
      out[v * 4] = r;
      out[v * 4 + 1] = gg;
      out[v * 4 + 2] = b;
      out[v * 4 + 3] = over;
    }
    return out;
  }, [mesh, values, threshold, vmax, scale, labels, outline, props.labelColors]);

  const layout = useMemo(
    () =>
      views.map((view, k) => {
        const g = viewGeom(mesh, view);
        const [u0, u1, w0, w1] = g.box;
        const sc = Math.min((vw - 8) / (u1 - u0), (vh - 4) / (w1 - w0));
        const ox = (k % cols) * vw + (vw - (u1 - u0) * sc) / 2 - u0 * sc;
        const oy = Math.floor(k / cols) * (vh + 16) + 16 + (vh - (w1 - w0) * sc) / 2 - w0 * sc;
        return { view, g, sc, ox, oy };
      }),
    [mesh, views, vw, vh, cols],
  );

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr;
    cv.height = H * dpr;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const F = mesh.faces;
    ctx.font = '11px system-ui, sans-serif';
    layout.forEach(({ view, g, sc, ox, oy }, k) => {
      ctx.fillStyle = '#777';
      ctx.fillText(VIEW_TITLES[view], (k % cols) * vw + 4, Math.floor(k / cols) * (vh + 16) + 12);
      for (let i = 0; i < g.order.length; i++) {
        const f = g.order[i];
        const a = F[f * 3],
          b = F[f * 3 + 1],
          c = F[f * 3 + 2];
        const sh = g.shade[i];
        // Face colour: overlay if any vertex has one (average of overlay vertices), else anatomy.
        let r = 0,
          gg = 0,
          bb = 0,
          n = 0;
        for (const v of [a, b, c]) {
          if (vcol[v * 4 + 3]) {
            r += vcol[v * 4];
            gg += vcol[v * 4 + 1];
            bb += vcol[v * 4 + 2];
            n++;
          }
        }
        if (n < 2) {
          r = gg = bb = 0;
          for (const v of [a, b, c]) {
            r += vcol[v * 4];
            gg += vcol[v * 4 + 1];
            bb += vcol[v * 4 + 2];
          }
          n = 3;
          if (vcol[a * 4 + 3] + vcol[b * 4 + 3] + vcol[c * 4 + 3] > 0) {
            // Mixed edge face: use the anatomy only.
            r = gg = bb = 0;
            n = 0;
            for (const v of [a, b, c]) {
              const s = mesh.sulc[v] > 0 ? 150 : 200;
              const gv = mesh.compact[v] < 0 ? 120 : s;
              r += gv;
              gg += gv;
              bb += gv;
              n++;
            }
          }
        }
        ctx.fillStyle = `rgb(${Math.round((r / n) * sh)},${Math.round((gg / n) * sh)},${Math.round((bb / n) * sh)})`;
        ctx.beginPath();
        ctx.moveTo(ox + g.u[a] * sc, oy + g.w[a] * sc);
        ctx.lineTo(ox + g.u[b] * sc, oy + g.w[b] * sc);
        ctx.lineTo(ox + g.u[c] * sc, oy + g.w[c] * sc);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    });
  }, [layout, vcol, mesh, W, H, cols, vw, vh]);

  const pick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!props.onPick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const k = Math.floor(x / vw) + cols * Math.floor(y / (vh + 16));
    const L = layout[k];
    if (!L) return props.onPick(null);
    // Nearest visible vertex: scan faces front to back, take the first containing the point.
    const F = mesh.faces;
    for (let i = L.g.order.length - 1; i >= 0; i--) {
      const f = L.g.order[i];
      const vs = [F[f * 3], F[f * 3 + 1], F[f * 3 + 2]];
      const pts = vs.map((v) => [L.ox + L.g.u[v] * L.sc, L.oy + L.g.w[v] * L.sc]);
      const d = (p: number[], q: number[], r: number[]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const s1 = d(pts[0], pts[1], [x, y]);
      const s2 = d(pts[1], pts[2], [x, y]);
      const s3 = d(pts[2], pts[0], [x, y]);
      if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) {
        let best = -1;
        let bd = Infinity;
        vs.forEach((v, j) => {
          const dd = Math.hypot(pts[j][0] - x, pts[j][1] - y);
          if (mesh.compact[v] >= 0 && dd < bd) {
            bd = dd;
            best = mesh.compact[v];
          }
        });
        return props.onPick(best >= 0 ? best : null);
      }
    }
    props.onPick(null);
  };

  return (
    <figure style={{ margin: 0, maxWidth: W, width: '100%' }}>
      {props.title && <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: 2 }}>{props.title}</div>}
      <canvas
        ref={ref}
        role="img"
        aria-label={props.ariaLabel ?? props.title ?? 'Cortical surface map'}
        style={{
          width: '100%',
          height: 'auto',
          aspectRatio: `${W} / ${H}`,
          cursor: props.onPick ? 'crosshair' : undefined,
          display: 'block',
        }}
        onClick={pick}
      />
    </figure>
  );
}

/** Small horizontal colour bar matching SurfaceView's scales. */
export function SurfColorbar(props: { vmax: number; threshold?: number; scale?: 'signed' | 'positive'; label: string; width?: number }) {
  const { vmax, threshold = 0, scale = 'signed', label, width = 220 } = props;
  const map = scale === 'signed' ? colormaps.rdbu : colormaps.hot;
  const stops = Array.from({ length: 11 }, (_, i) => {
    const k = scale === 'signed' ? Math.round((i / 10) * 255) : Math.round(70 + 185 * (i / 10));
    return `rgb(${map[k * 3]},${map[k * 3 + 1]},${map[k * 3 + 2]}) ${i * 10}%`;
  });
  const lo = scale === 'signed' ? -vmax : threshold;
  const fmt = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(1) : v.toFixed(2));
  return (
    <div style={{ width, maxWidth: '100%', fontSize: '0.75rem' }}>
      <div style={{ height: 10, borderRadius: 2, background: `linear-gradient(to right, ${stops.join(',')})` }} />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>{fmt(lo)}</span>
        <span>{label}</span>
        <span>{fmt(vmax)}</span>
      </div>
      {scale === 'signed' && threshold > 0 && <div style={{ color: 'var(--text-muted)' }}>Hidden: |value| below {fmt(threshold)}</div>}
    </div>
  );
}
