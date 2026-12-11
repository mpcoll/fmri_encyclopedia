/**
 * Shared pieces for the group-model demos: loading the real surface maps, a scatter plot with fitted lines and a
 * small design-matrix picture.
 */
import { useEffect, useState } from 'react';
import { linearScale, niceTicks } from '../ui';
import { loadMap, loadSurface, type MapName, type SurfData } from '../../../lib/fmri/realsurface';

/** Desikan–Killiany label of every fsaverage4 vertex (left then right), from the shared mesh. */
function loadDk(): Promise<Int16Array> {
  return loadSurface().then((s) => s.mesh.dk);
}

/** Compact (cortical) vertices of a Desikan–Killiany region, both hemispheres. */
export function regionVertices(s: SurfData, dk: Int16Array, name: string): number[] {
  const code = Number(Object.entries(s.mesh.dkNames).find(([, n]) => n === name)?.[0]);
  const out: number[] = [];
  for (let v = 0; v < s.nV; v++) if (dk[s.mesh.cortex[v]] === code) out.push(v);
  return out;
}

/** Region name of a compact vertex with a hemisphere prefix. */
export function regionLabel(s: SurfData, dk: Int16Array, v: number): string {
  const name = s.mesh.dkNames[dk[s.mesh.cortex[v]]] ?? 'unknown';
  return `${s.mesh.hemi[v] ? 'R' : 'L'} ${name}`;
}

export function useSurfMaps(names: MapName[]): {
  s: SurfData | null;
  maps: Partial<Record<MapName, Float32Array>>;
  dk: Int16Array | null;
  error: string | null;
} {
  const [s, setS] = useState<SurfData | null>(null);
  const [dk, setDk] = useState<Int16Array | null>(null);
  const [maps, setMaps] = useState<Partial<Record<MapName, Float32Array>>>({});
  const [error, setError] = useState<string | null>(null);
  const key = names.join(',');
  useEffect(() => {
    let live = true;
    Promise.all([loadSurface(), loadDk(), ...names.map((n) => loadMap(n))])
      .then(([surf, d, ...ms]) => {
        if (!live) return;
        setS(surf as SurfData);
        setDk(d as Int16Array);
        setMaps(Object.fromEntries(names.map((n, i) => [n, ms[i] as Float32Array])));
      })
      .catch((e) => live && setError(String(e)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { s, maps, dk, error };
}

export function GmLoading(props: { error: string | null }) {
  return <p className="demo-note">{props.error ? `Could not load the maps: ${props.error}` : 'Loading 155 real cortical maps…'}</p>;
}

export const GROUP_COLORS = { child: '#d97706', adult: '#2563eb' };

export interface ScatterLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color?: string;
  dashed?: boolean;
  width?: number;
}

export function Scatter(props: {
  x: number[];
  y: number[];
  colors?: string[];
  lines?: ScatterLine[];
  xLabel?: string;
  yLabel?: string;
  title?: string;
  xDomain?: [number, number];
  yDomain?: [number, number];
  /** Category labels on the x axis instead of numbers (at integer positions). */
  xCats?: string[];
  width?: number;
  height?: number;
  r?: number;
}) {
  const { x, y, colors, lines = [], xLabel, yLabel, title, xCats, width = 400, height = 280, r = 2.6 } = props;
  const W = width;
  const H = height;
  const m = { top: title ? 24 : 12, right: 12, bottom: xLabel ? 42 : 26, left: yLabel ? 54 : 40 };
  const allX = [...x, ...lines.flatMap((l) => [l.x0, l.x1])];
  const allY = [...y, ...lines.flatMap((l) => [l.y0, l.y1])];
  const pad = (a: number, b: number): [number, number] => {
    const d = (b - a) * 0.06 || 1;
    return [a - d, b + d];
  };
  const xd = props.xDomain ?? pad(Math.min(...allX), Math.max(...allX));
  const yd = props.yDomain ?? pad(Math.min(...allY), Math.max(...allY));
  const sx = linearScale(xd, [m.left, W - m.right]);
  const sy = linearScale(yd, [H - m.bottom, m.top]);
  const clampY = (v: number) => Math.max(m.top, Math.min(H - m.bottom, sy(v)));
  const xt = xCats ? xCats.map((_, i) => i) : niceTicks(xd[0], xd[1], 6);
  const yt = niceTicks(yd[0], yd[1], 5);
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title ?? 'scatter plot'}>
      {title && (
        <text x={m.left} y={15} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {title}
        </text>
      )}
      {yt.map((v) => (
        <g key={`y${v}`}>
          <line x1={m.left} x2={W - m.right} y1={sy(v)} y2={sy(v)} className="grid" />
          <text x={m.left - 6} y={sy(v) + 4} className="tick" textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      {xt.map((v, i) => (
        <text key={`x${v}`} x={sx(v)} y={H - m.bottom + 16} className="tick" textAnchor="middle">
          {xCats ? xCats[i] : v}
        </text>
      ))}
      <line x1={m.left} x2={W - m.right} y1={H - m.bottom} y2={H - m.bottom} className="axis" />
      {x.map((xv, i) => (
        <circle key={i} cx={sx(xv)} cy={clampY(y[i])} r={r} fill={colors?.[i] ?? 'var(--accent)'} fillOpacity={0.7} />
      ))}
      {lines.map((l, i) => (
        <line
          key={`l${i}`}
          x1={sx(l.x0)}
          y1={clampY(l.y0)}
          x2={sx(l.x1)}
          y2={clampY(l.y1)}
          stroke={l.color ?? 'var(--text)'}
          strokeWidth={l.width ?? 2}
          strokeDasharray={l.dashed ? '5 4' : undefined}
        />
      ))}
      {xLabel && (
        <text x={(m.left + W - m.right) / 2} y={H - 6} className="label" textAnchor="middle">
          {xLabel}
        </text>
      )}
      {yLabel && (
        <text transform={`translate(14 ${(m.top + H - m.bottom) / 2}) rotate(-90)`} className="label" textAnchor="middle">
          {yLabel}
        </text>
      )}
    </svg>
  );
}

/**
 * Design matrix as an image: one row per participant, one column per regressor, each column scaled to its own
 * range (grey levels), with the contrast vector underneath.
 */
export function DesignMatrixPic(props: { X: number[][]; names: string[]; c: number[]; title?: string; height?: number }) {
  const { X, names, c, title = 'Design matrix', height = 230 } = props;
  const p = names.length;
  const colW = 54;
  const L = 34;
  const W = L + p * colW + 10;
  const top = 22;
  const bottom = 46;
  const H = height;
  const rowH = (H - top - bottom) / X.length;
  const ranges = names.map((_, j) => {
    const v = X.map((r) => r[j]);
    return [Math.min(...v), Math.max(...v)];
  });
  return (
    <svg
      className="demo-plot"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${title}: ${names.join(', ')}`}
      style={{ maxWidth: W * 1.4 }}
    >
      <text x={0} y={14} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
        {title}
      </text>
      {names.map((n, j) => {
        const [lo, hi] = ranges[j];
        return (
          <g key={n}>
            {X.map((r, i) => {
              const g = hi > lo ? (r[j] - lo) / (hi - lo) : 1;
              const v = Math.round(30 + 210 * g);
              return (
                <rect key={i} x={L + j * colW + 4} y={top + i * rowH} width={colW - 8} height={rowH + 0.4} fill={`rgb(${v},${v},${v})`} />
              );
            })}
            <text x={L + j * colW + colW / 2} y={H - bottom + 14} className="tick" textAnchor="middle">
              {n}
            </text>
            <text x={L + j * colW + colW / 2} y={H - 8} className="tick" textAnchor="middle" style={{ fontWeight: 600 }}>
              {c[j]}
            </text>
          </g>
        );
      })}
      <text x={2} y={H - 8} className="tick">
        c
      </text>
      <text x={L - 4} y={top + 8} className="tick" textAnchor="end">
        1
      </text>
      <text x={L - 4} y={H - bottom - 2} className="tick" textAnchor="end">
        {X.length}
      </text>
    </svg>
  );
}
