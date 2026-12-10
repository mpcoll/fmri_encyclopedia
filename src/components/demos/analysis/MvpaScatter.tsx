/** A small two-dimensional scatter plot with two classes and an optional decision line (w·x + b = 0). */
import { linearScale, niceTicks } from '../ui';

export default function MvpaScatter(props: {
  points: { x: number; y: number; c: number }[];
  colors: [string, string];
  line?: { w: [number, number]; b: number };
  xLabel: string;
  yLabel: string;
  title?: string;
  lim?: number;
}) {
  const W = 360;
  const H = 320;
  const m = { top: props.title ? 26 : 10, right: 12, bottom: 40, left: 48 };
  const L = props.lim ?? 4;
  const sx = linearScale([-L, L], [m.left, W - m.right]);
  const sy = linearScale([-L, L], [H - m.bottom, m.top]);
  const ticks = niceTicks(-L, L, 5);
  let seg: [number, number, number, number] | null = null;
  if (props.line) {
    const [a, b] = props.line.w;
    const c = props.line.b;
    if (Math.abs(b) > Math.abs(a)) seg = [-L, (-c + a * L) / b, L, (-c - a * L) / b];
    else if (a !== 0) seg = [(-c + b * L) / a, -L, (-c - b * L) / a, L];
  }
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.title ?? 'scatter plot'}>
      <defs>
        <clipPath id="mvpa-scatter-clip">
          <rect x={m.left} y={m.top} width={W - m.left - m.right} height={H - m.top - m.bottom} />
        </clipPath>
      </defs>
      {props.title && (
        <text x={m.left} y={16} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {props.title}
        </text>
      )}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={m.left} x2={W - m.right} y1={sy(t)} y2={sy(t)} className="grid" />
          <line y1={m.top} y2={H - m.bottom} x1={sx(t)} x2={sx(t)} className="grid" />
          <text x={m.left - 6} y={sy(t) + 4} className="tick" textAnchor="end">
            {t}
          </text>
          <text x={sx(t)} y={H - m.bottom + 16} className="tick" textAnchor="middle">
            {t}
          </text>
        </g>
      ))}
      <g clipPath="url(#mvpa-scatter-clip)">
        {props.points.map((p, i) => (
          <circle key={i} cx={Math.round(sx(p.x) * 10) / 10} cy={Math.round(sy(p.y) * 10) / 10} r={3.2} fill={props.colors[p.c]} opacity={0.75} />
        ))}
        {seg && <line x1={sx(seg[0])} y1={sy(seg[1])} x2={sx(seg[2])} y2={sy(seg[3])} stroke="var(--text)" strokeWidth={1.6} strokeDasharray="5 4" />}
      </g>
      <text x={(m.left + W - m.right) / 2} y={H - 6} className="label" textAnchor="middle">
        {props.xLabel}
      </text>
      <text transform={`translate(14 ${(m.top + H - m.bottom) / 2}) rotate(-90)`} className="label" textAnchor="middle">
        {props.yLabel}
      </text>
    </svg>
  );
}
