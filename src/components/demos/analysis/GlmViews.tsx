/** Small views shared by the GLM demos: a design-matrix image, a scatter plot and a bar chart with error bars. */
import { linearScale, niceTicks } from '../ui';

/** Design matrix drawn the usual way: one column per regressor, time running downwards, each column scaled to its own range. */
export function DesignMatrixView(props: { columns: ArrayLike<number>[]; labels: string[]; title?: string; highlight?: number[]; height?: number; tr?: number }) {
  const { columns, labels, title, highlight = [], height = 300, tr } = props;
  const n = columns[0]?.length ?? 0;
  const colW = 34;
  const left = 40;
  const top = title ? 22 : 6;
  const labH = 64;
  const W = left + columns.length * colW + 40;
  const H = top + height + labH;
  const rows = Math.min(n, 150);
  const step = n / rows;
  const rh = height / rows;
  const ticks = tr ? niceTicks(0, n * tr, 4).filter((t) => t <= n * tr) : [];
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title ?? 'design matrix'} style={{ maxWidth: W * 1.25 }}>
      {title && (
        <text x={2} y={14} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {title}
        </text>
      )}
      {columns.map((c, j) => {
        let lo = Infinity;
        let hi = -Infinity;
        for (let i = 0; i < n; i++) {
          lo = Math.min(lo, c[i]);
          hi = Math.max(hi, c[i]);
        }
        const span = hi - lo || 1;
        const x0 = left + j * colW;
        return (
          <g key={j}>
            {Array.from({ length: rows }, (_, r) => {
              const i0 = Math.floor(r * step);
              const v = hi === lo ? 0.5 : (c[i0] - lo) / span;
              const g = Math.round(20 + 225 * v);
              return <rect key={r} x={x0} y={Math.round((top + r * rh) * 10) / 10} width={colW - 3} height={Math.ceil(rh * 10) / 10 + 0.3} fill={`rgb(${g},${g},${g})`} />;
            })}
            <rect x={x0} y={top} width={colW - 3} height={height} fill="none" stroke={highlight.includes(j) ? 'var(--accent)' : 'var(--border)'} strokeWidth={highlight.includes(j) ? 2.5 : 1} />
            <text className="tick" transform={`translate(${x0 + colW / 2 - 1},${top + height + 6}) rotate(55)`} style={{ fontSize: 10 }}>
              {labels[j]}
            </text>
          </g>
        );
      })}
      {tr &&
        ticks.map((t) => (
          <text key={t} x={left - 4} y={Math.round(top + (t / (n * tr)) * height) + 4} textAnchor="end" className="tick">
            {t}
          </text>
        ))}
      {tr && (
        <text className="label" transform={`translate(10,${top + height / 2}) rotate(-90)`} textAnchor="middle">
          time (s)
        </text>
      )}
    </svg>
  );
}

/** Scatter plot with optional reference point and lines. */
export function Scatter(props: {
  points: { x: number; y: number; color?: string }[];
  xLabel: string;
  yLabel: string;
  xDomain: [number, number];
  yDomain: [number, number];
  truth?: { x: number; y: number };
  title?: string;
  width?: number;
  height?: number;
}) {
  const { points, xLabel, yLabel, xDomain, yDomain, truth, title, width = 400, height = 300 } = props;
  const m = { top: title ? 24 : 10, right: 12, bottom: 42, left: 52 };
  const sx = linearScale(xDomain, [m.left, width - m.right]);
  const sy = linearScale(yDomain, [height - m.bottom, m.top]);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const clampX = (v: number) => Math.max(m.left, Math.min(width - m.right, sx(v)));
  const clampY = (v: number) => Math.max(m.top, Math.min(height - m.bottom, sy(v)));
  return (
    <svg className="demo-plot" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title ?? `${yLabel} vs ${xLabel}`}>
      {title && (
        <text x={m.left} y={15} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {title}
        </text>
      )}
      {niceTicks(xDomain[0], xDomain[1], 5).map((t) => (
        <g key={`x${t}`}>
          <line className="grid" x1={r1(sx(t))} x2={r1(sx(t))} y1={m.top} y2={height - m.bottom} />
          <text className="tick" x={r1(sx(t))} y={height - m.bottom + 14} textAnchor="middle">
            {t}
          </text>
        </g>
      ))}
      {niceTicks(yDomain[0], yDomain[1], 5).map((t) => (
        <g key={`y${t}`}>
          <line className="grid" x1={m.left} x2={width - m.right} y1={r1(sy(t))} y2={r1(sy(t))} />
          <text className="tick" x={m.left - 6} y={r1(sy(t)) + 4} textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      {points.map((p, i) => (
        <circle key={i} cx={r1(clampX(p.x))} cy={r1(clampY(p.y))} r={2.4} fill={p.color ?? 'var(--accent)'} opacity={0.55} />
      ))}
      {truth && (
        <g>
          <line x1={r1(sx(truth.x))} x2={r1(sx(truth.x))} y1={m.top} y2={height - m.bottom} stroke="var(--text)" strokeDasharray="4 3" />
          <line x1={m.left} x2={width - m.right} y1={r1(sy(truth.y))} y2={r1(sy(truth.y))} stroke="var(--text)" strokeDasharray="4 3" />
        </g>
      )}
      <text className="label" x={(m.left + width - m.right) / 2} y={height - 6} textAnchor="middle">
        {xLabel}
      </text>
      <text className="label" transform={`translate(14,${(m.top + height - m.bottom) / 2}) rotate(-90)`} textAnchor="middle">
        {yLabel}
      </text>
    </svg>
  );
}

/** Bars with ±error whiskers and optional true values (hollow markers). */
export function BarsWithError(props: {
  bars: { label: string; value: number; err: number; truth?: number; color?: string }[];
  yLabel: string;
  yDomain: [number, number];
  title?: string;
  width?: number;
  height?: number;
  /** Horizontal reference line (e.g. the nominal false-positive rate). */
  refLine?: { y: number; label: string };
}) {
  const { bars, yLabel, yDomain, title, width = 400, height = 240, refLine } = props;
  const m = { top: title ? 24 : 10, right: 10, bottom: 34, left: 52 };
  const sy = linearScale(yDomain, [height - m.bottom, m.top]);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const cy = (v: number) => r1(Math.max(m.top, Math.min(height - m.bottom, sy(v))));
  const bw = (width - m.left - m.right) / bars.length;
  return (
    <svg className="demo-plot" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title ?? yLabel}>
      {title && (
        <text x={m.left} y={15} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {title}
        </text>
      )}
      {niceTicks(yDomain[0], yDomain[1], 5).map((t) => (
        <g key={t}>
          <line className="grid" x1={m.left} x2={width - m.right} y1={r1(sy(t))} y2={r1(sy(t))} />
          <text className="tick" x={m.left - 6} y={r1(sy(t)) + 4} textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      <line className="axis" x1={m.left} x2={width - m.right} y1={cy(0)} y2={cy(0)} />
      {refLine && (
        <g>
          <line x1={m.left} x2={width - m.right} y1={cy(refLine.y)} y2={cy(refLine.y)} stroke="var(--c-pitfall)" strokeDasharray="5 3" strokeWidth={1.5} />
          {refLine.label && (
            <text x={m.left + 4} y={cy(refLine.y) - 4} textAnchor="start" className="tick" style={{ fill: 'var(--c-pitfall)' }}>
              {refLine.label}
            </text>
          )}
        </g>
      )}
      {bars.map((b, i) => {
        const x = m.left + i * bw + bw * 0.2;
        const w = bw * 0.6;
        const y0 = cy(0);
        const y1 = cy(b.value);
        return (
          <g key={b.label}>
            <rect x={r1(x)} y={Math.min(y0, y1)} width={r1(w)} height={Math.abs(y1 - y0)} fill={b.color ?? 'var(--accent)'} opacity={0.8} />
            <line x1={r1(x + w / 2)} x2={r1(x + w / 2)} y1={cy(b.value - b.err)} y2={cy(b.value + b.err)} stroke="var(--text)" strokeWidth={1.5} />
            <line x1={r1(x + w / 2 - 6)} x2={r1(x + w / 2 + 6)} y1={cy(b.value - b.err)} y2={cy(b.value - b.err)} stroke="var(--text)" strokeWidth={1.5} />
            <line x1={r1(x + w / 2 - 6)} x2={r1(x + w / 2 + 6)} y1={cy(b.value + b.err)} y2={cy(b.value + b.err)} stroke="var(--text)" strokeWidth={1.5} />
            {b.truth !== undefined && <circle cx={r1(x + w / 2)} cy={cy(b.truth)} r={5} fill="none" stroke="var(--text)" strokeWidth={2} />}
            <text className="tick" x={r1(x + w / 2)} y={height - m.bottom + 15} textAnchor="middle">
              {b.label}
            </text>
          </g>
        );
      })}
      <text className="label" transform={`translate(14,${(m.top + height - m.bottom) / 2}) rotate(-90)`} textAnchor="middle">
        {yLabel}
      </text>
    </svg>
  );
}
