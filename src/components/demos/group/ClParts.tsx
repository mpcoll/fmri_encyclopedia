/**
 * Shared parts of the cluster, TFCE, small-volume and corrections demos: loading the real surface maps, a
 * histogram of a null distribution with threshold markers, and small formatting helpers.
 */
import { useEffect, useState } from 'react';
import { linearScale, niceTicks } from '../ui';
import { loadMap, loadSurface, type MapName, type SurfData } from '../../../lib/fmri/realsurface';

export const MAP_OPTIONS: { value: MapName; label: string }[] = [
  { value: 'isc', label: 'Intersubject correlation' },
  { value: 'seed', label: 'Posterior cingulate connectivity' },
];

/** Surface, mesh and one map for all participants. */
export function useSurfMap(name: MapName): { s?: SurfData; Y?: Float32Array; error: boolean } {
  const [state, setState] = useState<{ name?: MapName; s?: SurfData; Y?: Float32Array; error: boolean }>({ error: false });
  useEffect(() => {
    let live = true;
    Promise.all([loadSurface(), loadMap(name)])
      .then(([s, Y]) => live && setState({ name, s, Y, error: false }))
      .catch(() => live && setState({ error: true }));
    return () => {
      live = false;
    };
  }, [name]);
  return state.name === name ? state : { s: state.s, error: state.error };
}

export function SurfLoading({ error, what = 'Loading the real maps (about 1.3 MB)…' }: { error?: boolean; what?: string }) {
  return (
    <p className="demo-note" style={{ minHeight: '12rem' }}>
      {error ? 'Could not load the data. Reload the page to try again.' : what}
    </p>
  );
}

export function Bar({ progress, what }: { progress: number; what: string }) {
  return (
    <div className="demo-note" style={{ margin: '0.4rem 0' }}>
      {what} {Math.round(100 * progress)} %
      <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, marginTop: 3 }}>
        <div style={{ height: 4, width: `${Math.round(100 * progress)}%`, background: 'var(--accent)', borderRadius: 2 }} />
      </div>
    </div>
  );
}

export interface Marker {
  x: number;
  label: string;
  color: string;
  dashed?: boolean;
}

/** Histogram of a sample with vertical markers (thresholds, observed value). */
export function NullHistogram(props: {
  values: number[];
  markers: Marker[];
  xLabel: string;
  title?: string;
  bins?: number;
  width?: number;
  height?: number;
}) {
  const { values, markers, xLabel, bins = 30, width = 420, height = 200 } = props;
  const pad = { l: 40, r: 12, t: props.title ? 22 : 10, b: 36 };
  const hi = Math.max(...values, ...markers.map((m) => m.x), 1e-9) * 1.05;
  const lo = Math.min(0, ...values);
  const counts = new Array(bins).fill(0);
  for (const v of values) counts[Math.min(bins - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * bins)))]++;
  const cmax = Math.max(...counts, 1);
  const sx = linearScale([lo, hi], [pad.l, width - pad.r]);
  const sy = linearScale([0, cmax], [height - pad.b, pad.t]);
  const bw = (width - pad.l - pad.r) / bins;
  return (
    <svg className="demo-plot" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? xLabel}>
      {props.title && (
        <text x={pad.l} y={14} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {props.title}
        </text>
      )}
      {counts.map((c, i) => (
        <rect
          key={i}
          x={pad.l + i * bw + 0.5}
          y={sy(c)}
          width={Math.max(bw - 1, 0.5)}
          height={height - pad.b - sy(c)}
          fill="var(--border)"
        />
      ))}
      <line x1={pad.l} x2={width - pad.r} y1={height - pad.b} y2={height - pad.b} className="axis" />
      {niceTicks(lo, hi, 5).map((t) => (
        <text key={t} x={sx(t)} y={height - pad.b + 14} className="tick" textAnchor="middle">
          {t >= 1000 ? `${t / 1000}k` : t}
        </text>
      ))}
      <text x={(pad.l + width - pad.r) / 2} y={height - 4} className="label" textAnchor="middle">
        {xLabel}
      </text>
      {markers.map((m, i) => (
        <g key={i}>
          <line
            x1={sx(m.x)}
            x2={sx(m.x)}
            y1={pad.t}
            y2={height - pad.b}
            stroke={m.color}
            strokeWidth={2}
            strokeDasharray={m.dashed ? '4 3' : undefined}
          />
          <text
            x={Math.min(sx(m.x) + 4, width - pad.r - 2)}
            y={pad.t + 12 + i * 13}
            className="tick"
            textAnchor={sx(m.x) > width * 0.7 ? 'end' : 'start'}
            dx={sx(m.x) > width * 0.7 ? -8 : 0}
            style={{ fill: m.color, fontWeight: 600 }}
          >
            {m.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export const pct = (x: number, d = 0) => `${(100 * x).toFixed(d)} %`;
export const area = (x: number) => `${Math.round(x)} mm²`;

/** 95th percentile (the value exceeded by 5 % of the sample, conservative rank). */
export function q95(x: number[]): number {
  const s = x.slice().sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)] : NaN;
}
