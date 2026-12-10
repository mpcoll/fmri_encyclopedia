/**
 * A carpet plot (Power, 2017): traces such as framewise displacement and DVARS stacked above an image
 * of voxel time series (rows = voxels grouped by tissue, columns = volumes), sharing one time axis.
 */
import { useEffect, useState } from 'react';
import { colormaps } from '../../../lib/dsp/colormaps';
import { linearScale } from '../ui';

export interface Trace {
  y: number[];
  label: string;
  unit?: string;
  color?: string;
  threshold?: number;
  /** Fixed y range; default 0 … max(y, threshold). */
  domain?: [number, number];
}

export interface CarpetProps {
  traces: Trace[];
  /** Row-major rows × cols image of (z-scored) voxel series. */
  carpet: ArrayLike<number>;
  rows: number;
  cols: number;
  groups: { label: string; rows: number; color: string }[];
  tr: number;
  vmin?: number;
  vmax?: number;
  /** Volumes to mark (e.g. censored) with a shaded band. */
  marked?: boolean[];
}

const W = 720;
const LEFT = 92;
const RIGHT = 10;
const TRACE_H = 46;
const GAP = 6;
const CARPET_H = 210;

export default function CarpetPlot(props: CarpetProps) {
  const { traces, carpet, rows, cols, groups, tr, vmin = -2, vmax = 2, marked } = props;
  const [href, setHref] = useState('');
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(cols, rows);
    const map = colormaps.gray;
    for (let i = 0; i < rows * cols; i++) {
      const k = Math.max(0, Math.min(255, Math.round(((carpet[i] - vmin) / (vmax - vmin)) * 255)));
      img.data[i * 4] = map[k * 3];
      img.data[i * 4 + 1] = map[k * 3 + 1];
      img.data[i * 4 + 2] = map[k * 3 + 2];
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    setHref(canvas.toDataURL());
  }, [carpet, rows, cols, vmin, vmax]);

  const sx = linearScale([0, cols], [LEFT, W - RIGHT]);
  const top0 = 8;
  const carpetTop = top0 + traces.length * (TRACE_H + GAP);
  const H = carpetTop + CARPET_H + 34;
  const tMax = cols * tr;
  const ticks: number[] = [];
  const step = tMax > 600 ? 120 : 60;
  for (let t = 0; t <= tMax + 1e-9; t += step) ticks.push(t);

  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Carpet plot with motion traces">
      {marked?.map((m, t) =>
        m ? <rect key={`m${t}`} x={sx(t)} y={top0} width={Math.max(1, sx(t + 1) - sx(t))} height={carpetTop + CARPET_H - top0} fill="var(--c-pitfall)" opacity={0.18} /> : null,
      )}
      {traces.map((tr0, k) => {
        const y0 = top0 + k * (TRACE_H + GAP);
        const hi = tr0.domain?.[1] ?? Math.max(1e-9, ...tr0.y, tr0.threshold ?? 0);
        const lo = tr0.domain?.[0] ?? 0;
        const sy = linearScale([lo, hi], [y0 + TRACE_H, y0 + 2]);
        const clamp = (v: number) => Math.max(y0, Math.min(y0 + TRACE_H, sy(v)));
        const d = tr0.y.map((v, i) => `${i ? 'L' : 'M'}${sx(i + 0.5).toFixed(1)},${clamp(v).toFixed(1)}`).join('');
        return (
          <g key={k}>
            <rect x={LEFT} y={y0} width={W - LEFT - RIGHT} height={TRACE_H} fill="none" stroke="var(--border)" />
            <text x={LEFT - 6} y={y0 + 16} className="label" textAnchor="end">{tr0.label}</text>
            <text x={LEFT - 6} y={y0 + 30} className="tick" textAnchor="end">
              {`max ${Number(Math.max(...tr0.y).toPrecision(2))}${tr0.unit ? ` ${tr0.unit}` : ''}`}
            </text>
            {tr0.threshold !== undefined && (
              <line x1={LEFT} x2={W - RIGHT} y1={clamp(tr0.threshold)} y2={clamp(tr0.threshold)} stroke="var(--c-pitfall)" strokeDasharray="4 3" />
            )}
            <path d={d} fill="none" stroke={tr0.color ?? 'var(--accent)'} strokeWidth={1.3} />
          </g>
        );
      })}
      {href && <image href={href} x={LEFT} y={carpetTop} width={W - LEFT - RIGHT} height={CARPET_H} preserveAspectRatio="none" style={{ imageRendering: 'pixelated' }} />}
      {(() => {
        let r0 = 0;
        return groups.map((g) => {
          const y1 = carpetTop + (r0 / rows) * CARPET_H;
          const y2 = carpetTop + ((r0 + g.rows) / rows) * CARPET_H;
          r0 += g.rows;
          return (
            <g key={g.label}>
              <rect x={LEFT - 8} y={y1} width={5} height={Math.max(0, y2 - y1 - 1)} fill={g.color} />
              <text x={LEFT - 12} y={(y1 + y2) / 2 + 4} className="tick" textAnchor="end">{g.label}</text>
            </g>
          );
        });
      })()}
      {ticks.map((t) => (
        <text key={t} x={sx(t / tr)} y={carpetTop + CARPET_H + 14} className="tick" textAnchor="middle">{t}</text>
      ))}
      <text x={(LEFT + W - RIGHT) / 2} y={H - 4} className="label" textAnchor="middle">Time (s)</text>
    </svg>
  );
}
