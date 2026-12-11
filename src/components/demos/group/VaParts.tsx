/**
 * Shared pieces for the validity demos (circularity, power, reliability, Bayes factors): loading the real surface
 * maps, a small matrix image and a categorical legend.
 */
import { useEffect, useRef, useState } from 'react';
import { colormaps } from '../../../lib/dsp/colormaps';
import { loadMap, loadSurface, vertexMni, vertexNetwork, YEO7, type MapName, type SurfData } from '../../../lib/fmri/realsurface';

export function useSurfaceMaps<K extends MapName>(
  names: K[],
): { s: SurfData | null; maps: Record<K, Float32Array> | null; error: boolean } {
  const [state, setState] = useState<{ s: SurfData | null; maps: Record<K, Float32Array> | null; error: boolean }>({
    s: null,
    maps: null,
    error: false,
  });
  const key = names.join(',');
  useEffect(() => {
    let live = true;
    Promise.all([loadSurface(), ...names.map((n) => loadMap(n))])
      .then(([s, ...ms]) => {
        if (!live) return;
        const maps = Object.fromEntries(names.map((n, i) => [n, ms[i]])) as Record<K, Float32Array>;
        setState({ s: s as SurfData, maps, error: false });
      })
      .catch(() => live && setState((st) => ({ ...st, error: true })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export function VaLoading({ error }: { error: boolean }) {
  return (
    <p className="demo-note" style={{ minHeight: '12rem' }}>
      {error ? 'The real data could not be loaded.' : 'Loading the cortical maps of 155 participants (about 2 MB)…'}
    </p>
  );
}

/** A square matrix drawn as an image (rows top to bottom), with a blue–red scale symmetric around zero or 0–vmax. */
export function MatrixImage(props: {
  M: number[][];
  vmin: number;
  vmax: number;
  title: string;
  size?: number;
  xLabel?: string;
  yLabel?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const n = props.M.length;
  const size = props.size ?? 240;
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !n) return;
    cv.width = n;
    cv.height = n;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(n, n);
    const map = colormaps.rdbu;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const x = (props.M[i][j] - props.vmin) / (props.vmax - props.vmin);
        const k = Math.round(Math.max(0, Math.min(1, x)) * 255);
        const o = (i * n + j) * 4;
        img.data[o] = map[k * 3];
        img.data[o + 1] = map[k * 3 + 1];
        img.data[o + 2] = map[k * 3 + 2];
        img.data[o + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
  }, [props.M, props.vmin, props.vmax, n]);
  return (
    <figure style={{ margin: 0, maxWidth: size, width: '100%' }}>
      <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: 2 }}>{props.title}</div>
      <canvas
        ref={ref}
        role="img"
        aria-label={props.title}
        style={{ width: '100%', aspectRatio: '1 / 1', imageRendering: 'pixelated', display: 'block' }}
      />
      {(props.xLabel || props.yLabel) && (
        <figcaption className="demo-note">
          {props.yLabel} (rows) × {props.xLabel} (columns); colour from {props.vmin} (blue) to {props.vmax} (red).
        </figcaption>
      )}
    </figure>
  );
}

export function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.9rem', fontSize: '0.8rem' }}>
      {items.map((it) => (
        <span key={it.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 12, height: 12, borderRadius: 2, background: it.color, display: 'inline-block' }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

/** Percentage with no decimals (one below 10 %, two below 1 %). */
export function pct(x: number): string {
  if (!Number.isFinite(x)) return '–';
  const v = 100 * x;
  if (v > 0 && v < 0.005) return '< 0.01 %';
  return `${v === 0 ? '0' : v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : v.toFixed(0)} %`;
}

/** Fixed two decimals (or the given number). */
export function f2(x: number, d = 2): string {
  return Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? (0).toFixed(d) : x.toFixed(d)) : '–';
}

/**
 * Label of a compact vertex: hemisphere, Yeo network and mid-thickness coordinates. (Uses the Yeo labels rather than
 * vertexRegion: the Desikan labels in mesh.json are not aligned with the fsaverage4 vertex order.)
 */
export function vertexLabel(s: SurfData, v: number): string {
  const net = vertexNetwork(s, v);
  const [x, y, z] = vertexMni(s, v);
  return `${s.mesh.hemi[v] ? 'Right' : 'Left'} ${net ? YEO7[net - 1].toLowerCase() + ' network' : 'cortex'} (${Math.round(x)}, ${Math.round(y)}, ${Math.round(z)})`;
}
