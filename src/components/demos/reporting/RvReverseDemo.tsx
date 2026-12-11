/**
 * Reverse inference as Bayes' rule (Poldrack, 2006): how much seeing a region active should raise our belief that
 * a process was engaged, given how often the region activates with the process, without it, and the prior.
 * All numbers are illustrative; nothing here is estimated from data.
 */
import { useState } from 'react';
import { activationBayesFactor, reversePosterior } from '../../../lib/fmri/reporting-vis';
import { LinePlot, Slider } from '../ui';

const PRESETS = [
  { label: 'Selective region', hit: 0.8, other: 0.1 },
  { label: 'Region active in many tasks', hit: 0.8, other: 0.5 },
  { label: 'Weak, unselective', hit: 0.4, other: 0.3 },
];

export default function RvReverseDemo() {
  const [hit, setHit] = useState(0.8);
  const [other, setOther] = useState(0.5);
  const [prior, setPrior] = useState(0.5);
  const post = reversePosterior(hit, other, prior);
  const bf = activationBayesFactor(hit, other);
  // 100 hypothetical studies in which the region was examined.
  const N = 100;
  const withP = Math.round(prior * N);
  const actP = Math.round(hit * withP);
  const actO = Math.round(other * (N - withP));
  const xs = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
  const fmtP = (x: number) => x.toFixed(2);

  return (
    <div>
      <div className="demo-controls">
        <Slider label="P(active | process engaged)" value={hit} min={0.05} max={0.95} step={0.01} onChange={setHit} format={fmtP} />
        <Slider label="P(active | process not engaged)" value={other} min={0.01} max={0.95} step={0.01} onChange={setOther} format={fmtP} />
        <Slider label="Prior P(process engaged)" value={prior} min={0.01} max={0.99} step={0.01} onChange={setPrior} format={fmtP} />
        <div>
          <div className="demo-sub">Illustrative presets</div>
          <div className="demo-seg" role="group" aria-label="Presets">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={hit === p.hit && other === p.other}
                onClick={() => {
                  setHit(p.hit);
                  setOther(p.other);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.8rem', alignItems: 'start' }}>
        <figure style={{ margin: 0 }}>
          <svg
            viewBox="0 0 200 200"
            className="demo-plot"
            role="img"
            aria-label="One hundred hypothetical studies, coloured by whether the process was engaged and whether the region was active"
          >
            {Array.from({ length: N }, (_, i) => {
              const engaged = i < withP;
              const active = engaged ? i < actP : i - withP < actO;
              const fill = engaged ? (active ? '#b91c1c' : '#fca5a5') : active ? '#1d4ed8' : '#bfdbfe';
              return <rect key={i} x={(i % 10) * 20 + 2} y={Math.floor(i / 10) * 20 + 2} width={16} height={16} rx={3} fill={fill} />;
            })}
          </svg>
          <figcaption style={{ fontSize: '0.75rem' }}>
            <span style={{ color: '#b91c1c' }}>■</span> process, region active · <span style={{ color: '#fca5a5' }}>■</span> process, not
            active · <span style={{ color: '#1d4ed8' }}>■</span> no process, region active · <span style={{ color: '#bfdbfe' }}>■</span>{' '}
            neither
          </figcaption>
        </figure>
        <LinePlot
          x={xs}
          series={[{ y: xs.map((o) => reversePosterior(hit, o, prior)), label: 'posterior' }]}
          dots={[{ x: other, y: post, r: 5 }]}
          xLabel="P(active | process not engaged)"
          yLabel="P(process | active)"
          yDomain={[0, 1]}
          height={220}
          width={400}
        />
      </div>
      <div className="demo-readout">
        <div>
          Of 100 studies, the region is active in <b>{actP + actO}</b>; the process was engaged in <b>{actP}</b> of them
        </div>
        <div>
          P(process | region active) = <b>{post.toFixed(2)}</b>, against a prior of <b>{prior.toFixed(2)}</b>; the activation multiplies the
          odds by <b>{bf.toFixed(1)}</b>
        </div>
      </div>
    </div>
  );
}
