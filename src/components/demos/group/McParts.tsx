/**
 * Shared pieces for the multiple-comparisons demos: loading the real surface data and maps, a histogram plot,
 * and a hook that runs long loops in chunks with progress.
 */
import { useEffect, useRef, useState } from 'react';
import { loadMap, loadSurface, type MapName, type SurfData } from '../../../lib/fmri/realsurface';
import { linearScale, niceTicks } from '../ui';

export function useSurfMaps(names: MapName[]): { s: SurfData | null; maps: Partial<Record<MapName, Float32Array>>; error: string | null } {
  const [s, setS] = useState<SurfData | null>(null);
  const [maps, setMaps] = useState<Partial<Record<MapName, Float32Array>>>({});
  const [error, setError] = useState<string | null>(null);
  const key = names.join(',');
  useEffect(() => {
    let live = true;
    Promise.all([loadSurface(), ...names.map((n) => loadMap(n))])
      .then(([sd, ...ms]) => {
        if (!live) return;
        setS(sd as SurfData);
        setMaps(Object.fromEntries(names.map((n, i) => [n, ms[i] as Float32Array])));
      })
      .catch((e) => live && setError(String(e)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { s, maps, error };
}

export function McLoading(props: { error: string | null }) {
  return (
    <p className="demo-note">
      {props.error ? `Could not load the data: ${props.error}` : 'Loading the cortical maps of 155 participants…'}
    </p>
  );
}

/** Bar histogram with optional vertical marker lines and an optional density curve (same units as counts). */
export function Histogram(props: {
  counts: number[];
  lo: number;
  hi: number;
  xLabel: string;
  title?: string;
  vlines?: { x: number; label: string; color: string; dashed?: boolean }[];
  curve?: { x: number[]; y: number[]; label?: string };
  width?: number;
  height?: number;
  barColor?: string;
}) {
  const { counts, lo, hi, xLabel, title, vlines = [], curve, width = 420, height = 200 } = props;
  const m = { top: title ? 24 : 10, right: 10, bottom: 38, left: 36 };
  const yMax = Math.max(1, ...counts, ...(curve ? curve.y : []));
  const sx = linearScale([lo, hi], [m.left, width - m.right]);
  const sy = linearScale([0, yMax * 1.08], [height - m.bottom, m.top]);
  const bw = (hi - lo) / counts.length;
  return (
    <svg className="demo-plot" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title ?? xLabel}>
      {title && (
        <text x={m.left} y={15} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {title}
        </text>
      )}
      {counts.map((c, i) => (
        <rect
          key={i}
          x={sx(lo + i * bw) + 0.5}
          y={sy(c)}
          width={Math.max(0, sx(lo + (i + 1) * bw) - sx(lo + i * bw) - 1)}
          height={Math.max(0, sy(0) - sy(c))}
          fill={props.barColor ?? 'var(--accent)'}
          opacity={0.55}
        />
      ))}
      {curve && (
        <path
          fill="none"
          stroke="var(--text)"
          strokeWidth={1.4}
          d={curve.x.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(curve.y[i]).toFixed(1)}`).join('')}
        />
      )}
      <line x1={m.left} x2={width - m.right} y1={sy(0)} y2={sy(0)} className="axis" />
      {niceTicks(lo, hi, 6).map((v) => (
        <text key={v} x={sx(v)} y={height - m.bottom + 15} className="tick" textAnchor="middle">
          {v}
        </text>
      ))}
      {vlines.map((v, i) =>
        v.x >= lo && v.x <= hi ? (
          <g key={i}>
            <line
              x1={sx(v.x)}
              x2={sx(v.x)}
              y1={m.top}
              y2={sy(0)}
              stroke={v.color}
              strokeWidth={1.6}
              strokeDasharray={v.dashed ? '4 3' : undefined}
            />
            <text
              x={sx(v.x) + (sx(v.x) > width * 0.7 ? -4 : 4)}
              y={m.top + 11 + i * 12}
              className="tick"
              textAnchor={sx(v.x) > width * 0.7 ? 'end' : 'start'}
              style={{ fill: v.color }}
            >
              {v.label}
            </text>
          </g>
        ) : null,
      )}
      <text x={(m.left + width - m.right) / 2} y={height - 6} className="label" textAnchor="middle">
        {xLabel}
      </text>
    </svg>
  );
}

/**
 * Runs `step(i)` for i = 0 … n − 1 in chunks of about 30 ms, reporting progress; `start` launches a run and
 * `done` is called with nothing when it finishes. A new start cancels the previous run.
 */
export function useChunkedRun() {
  const [progress, setProgress] = useState<number | null>(null);
  const token = useRef(0);
  useEffect(() => () => void token.current++, []);
  const start = (n: number, step: (i: number) => void, done: () => void) => {
    const my = ++token.current;
    let i = 0;
    setProgress(0);
    const tick = () => {
      if (my !== token.current) return;
      const t0 = performance.now();
      while (i < n && performance.now() - t0 < 30) step(i++);
      if (i < n) {
        setProgress(i / n);
        setTimeout(tick, 0);
      } else {
        setProgress(null);
        done();
      }
    };
    setTimeout(tick, 0);
  };
  return { progress, start, cancel: () => (token.current++, setProgress(null)) };
}

export const pct = (x: number, digits = 1) => `${(100 * x).toFixed(digits)} %`;
