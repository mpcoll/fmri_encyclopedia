/**
 * Shared parts of the DCM page's demos: a network diagram of one model of the attention-to-motion study (V1, V5,
 * SPC, their inputs, and the connections that attention changes) and a labelled probability bar.
 */
import { useId, type ReactNode } from 'react';
import ArenaBar from '../preproc/ArenaBar';
import type { DcmModel } from '../../../lib/fmri/dcm';

const NODES = [
  { name: 'V1', x: 70, y: 200 },
  { name: 'V5', x: 175, y: 128 },
  { name: 'SPC', x: 280, y: 56 },
];
const R = 24;

/** Points of a straight connection from node a to node b, shifted sideways by `off` px. */
function edge(a: number, b: number, off: number) {
  const A = NODES[a];
  const B = NODES[b];
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  const nx = -uy * off;
  const ny = ux * off;
  return {
    x1: A.x + ux * (R + 2) + nx,
    y1: A.y + uy * (R + 2) + ny,
    x2: B.x - ux * (R + 6) + nx,
    y2: B.y - uy * (R + 6) + ny,
    mx: (A.x + B.x) / 2 + nx,
    my: (A.y + B.y) / 2 + ny,
  };
}

/** Network diagram of one model: fixed connections in grey, connections changed by attention in the accent colour. */
export function DcmNetwork({ model, title }: { model: DcmModel; title?: string }) {
  const id = useId().replace(/:/g, '');
  const mute = `${id}-m`;
  const acc = `${id}-a`;
  const fwd = edge(0, 1, 6);
  const bwd = edge(1, 0, 6);
  const up = edge(1, 2, 6);
  const down = edge(2, 1, 6);
  const line = (e: ReturnType<typeof edge>, hot: boolean, key: string) => (
    <line
      key={key}
      x1={e.x1}
      y1={e.y1}
      x2={e.x2}
      y2={e.y2}
      stroke={hot ? 'var(--accent)' : 'var(--text-muted)'}
      strokeWidth={hot ? 3 : 1.5}
      markerEnd={`url(#${hot ? acc : mute})`}
    />
  );
  const tag = (x: number, y: number, text: string, hot: boolean, anchor: 'start' | 'end' = 'start') => (
    <text
      x={x}
      y={y}
      className="tick"
      textAnchor={anchor}
      style={{ fill: hot ? 'var(--accent)' : 'var(--text-muted)', fontWeight: hot ? 700 : 400 }}
    >
      {text}
    </text>
  );
  return (
    <svg className="demo-plot" viewBox="0 0 350 250" role="img" aria-label={`${title ?? model.label} model: ${model.desc}`}>
      <defs>
        {[
          [mute, 'var(--text-muted)'],
          [acc, 'var(--accent)'],
        ].map(([mid, c]) => (
          <marker key={mid} id={mid} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={c} />
          </marker>
        ))}
      </defs>
      {title && (
        <text x={8} y={16} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {title}
        </text>
      )}
      {line(fwd, model.attFwd || model.gate, 'f')}
      {line(bwd, false, 'b')}
      {line(up, false, 'u')}
      {line(down, model.attBwd, 'd')}
      {/* Motion modulates V1 → V5 in every model. */}
      {tag(fwd.mx + 10, fwd.my + 18, '× motion', false)}
      {model.attFwd && tag(fwd.mx + 10, fwd.my + 32, '× attention', true)}
      {model.attBwd && tag(down.mx + 10, down.my + 16, '× attention', true)}
      {model.gate && (
        <>
          <path
            d={`M${NODES[2].x - R + 2},${NODES[2].y + 10} Q ${fwd.mx - 30},${NODES[2].y + 10} ${fwd.mx - 4},${fwd.my - 6}`}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.8}
            strokeDasharray="5 3"
            markerEnd={`url(#${acc})`}
          />
          {tag(fwd.mx - 34, NODES[2].y + 4, 'SPC gates', true, 'end')}
        </>
      )}
      {/* Inputs */}
      <line
        x1={NODES[0].x}
        y1={246}
        x2={NODES[0].x}
        y2={NODES[0].y + R + 6}
        stroke="var(--text-muted)"
        strokeWidth={1.5}
        markerEnd={`url(#${mute})`}
      />
      {tag(NODES[0].x + 8, 242, 'Photic', false)}
      <line
        x1={344}
        y1={NODES[2].y}
        x2={NODES[2].x + R + 6}
        y2={NODES[2].y}
        stroke="var(--text-muted)"
        strokeWidth={1.5}
        markerEnd={`url(#${mute})`}
      />
      {tag(346, NODES[2].y - 30, 'Attention', false, 'end')}
      {NODES.map((nd) => (
        <g key={nd.name}>
          <circle cx={nd.x} cy={nd.y} r={R} fill="var(--bg-elev)" stroke="var(--text)" strokeWidth={1.5} />
          <text x={nd.x} y={nd.y + 4} textAnchor="middle" className="label" style={{ fill: 'var(--text)', fontWeight: 600 }}>
            {nd.name}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** A labelled horizontal bar with a value, optionally clickable. */
export function ProbRow(props: { label: ReactNode; value: number; text: string; color: string; active?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
        <span style={{ fontWeight: props.active ? 700 : 400, color: props.active ? 'var(--text)' : undefined }}>{props.label}</span>
        <b>{props.text}</b>
      </div>
      <ArenaBar value={props.value} max={1} color={props.color} />
    </>
  );
  if (!props.onClick) return <div>{body}</div>;
  return (
    <button
      type="button"
      className="focus-ring"
      onClick={props.onClick}
      aria-pressed={props.active}
      style={{ all: 'unset', display: 'block', width: '100%', cursor: 'pointer', boxSizing: 'border-box' }}
    >
      {body}
    </button>
  );
}
