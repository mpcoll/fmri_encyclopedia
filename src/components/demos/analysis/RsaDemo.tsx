/** Representational similarity analysis: data RDMs from simulated participants, model RDMs, Kendall τA and the noise ceiling. */
import { useMemo, useState } from 'react';
import { Checkbox, Segmented, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { colormaps } from '../../../lib/dsp/colormaps';
import { RSA_CATS, RSA_K, RSA_MODELS, type RsaDistance, modelRdms, ranks, rsaEvaluate, rsaGroup, squareRdm } from '../../../lib/fmri/analysis-rep';

const MODEL_COLORS = ['var(--c-decide)', 'var(--c-math)', 'var(--accent)', 'var(--c-pitfall)'];

const catLines = (
  <g>
    {[4, 8, 12].map((b) => (
      <g key={b}>
        <line x1={b} x2={b} y1={0} y2={RSA_K} stroke="var(--bg)" strokeWidth={0.12} />
        <line y1={b} y2={b} x1={0} x2={RSA_K} stroke="var(--bg)" strokeWidth={0.12} />
      </g>
    ))}
  </g>
);

/** A small RDM drawn directly in SVG (for the model RDMs). */
function MiniRdm(props: { tri: ArrayLike<number>; title: string; color: string }) {
  const r = ranks(props.tri);
  const max = Math.max(...Array.from(r));
  const sq = squareRdm(Float64Array.from(r, (v) => v / max), RSA_K, 0);
  const c = 7;
  return (
    <svg viewBox={`0 0 ${RSA_K * c} ${RSA_K * c + 26}`} className="demo-plot" style={{ maxWidth: 150 }}>
      <text x={0} y={11} style={{ fill: props.color, fontWeight: 600, fontSize: 8.5 }}>
        {props.title}
      </text>
      <g transform="translate(0 18)">
        {Array.from(sq).map((v, k) => {
          const q = Math.round(v * 255) * 3;
          const vir = colormaps.viridis;
          return <rect key={k} x={(k % RSA_K) * c} y={Math.floor(k / RSA_K) * c} width={c} height={c} fill={`rgb(${vir[q]},${vir[q + 1]},${vir[q + 2]})`} />;
        })}
      </g>
    </svg>
  );
}

function FitBars(props: { fits: Record<string, { mean: number; se: number }>; ceiling: { lower: number; upper: number } }) {
  const W = 720;
  const H = 200;
  const L = 44;
  const top = 10;
  const bottom = 40;
  const ymax = 0.9;
  const ymin = -0.1;
  const y = (v: number) => top + ((ymax - v) / (ymax - ymin)) * (H - top - bottom);
  const bw = (W - L) / RSA_MODELS.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="demo-plot" role="img" aria-label="Model fits">
      <rect x={L} y={y(props.ceiling.upper)} width={W - L} height={Math.max(1, y(props.ceiling.lower) - y(props.ceiling.upper))} fill="var(--border)" />
      <text x={W - 4} y={y(props.ceiling.upper) - 3} textAnchor="end" className="label">
        noise ceiling
      </text>
      {[0, 0.2, 0.4, 0.6, 0.8].map((t) => (
        <g key={t}>
          <line x1={L - 4} x2={L} y1={y(t)} y2={y(t)} stroke="var(--text-muted)" />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" className="label">
            {t.toFixed(1)}
          </text>
        </g>
      ))}
      <line x1={L} x2={W} y1={y(0)} y2={y(0)} stroke="var(--text-muted)" />
      <text x={10} y={(H - bottom) / 2} className="label" transform={`rotate(-90 10 ${(H - bottom) / 2})`} textAnchor="middle">
        Kendall τA
      </text>
      {RSA_MODELS.map((m, i) => {
        const f = props.fits[m.key];
        const x0 = L + i * bw + bw * 0.2;
        const w = bw * 0.6;
        return (
          <g key={m.key}>
            <rect x={x0} y={Math.min(y(f.mean), y(0))} width={w} height={Math.abs(y(f.mean) - y(0))} fill={MODEL_COLORS[i]} />
            <line x1={x0 + w / 2} x2={x0 + w / 2} y1={y(f.mean - 1.96 * f.se)} y2={y(f.mean + 1.96 * f.se)} stroke="var(--text)" />
            <text x={x0 + w / 2} y={H - bottom + 16} textAnchor="middle" className="label">
              {m.name.split(' ').slice(0, 2).join(' ')}
            </text>
            <text x={x0 + w / 2} y={H - bottom + 30} textAnchor="middle" className="label">
              {m.name.split(' ').slice(2).join(' ')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function RsaDemo() {
  const [region, setRegion] = useState<'ventral' | 'early'>('ventral');
  const [distance, setDistance] = useState<RsaDistance>('correlation');
  const [noise, setNoise] = useState(1.5);
  const [noSignal, setNoSignal] = useState(false);
  const models = useMemo(() => modelRdms(), []);
  const ev = useMemo(() => rsaEvaluate(rsaGroup({ region, noise, distance, signal: !noSignal }), models), [region, noise, distance, noSignal, models]);
  const groupRanks = useMemo(() => {
    const r = ranks(ev.groupRdm);
    return squareRdm(Float64Array.from(r, (v) => v / r.length), RSA_K, NaN);
  }, [ev]);
  const meanDist = ev.groupRdm.reduce((a, b) => a + b, 0) / ev.groupRdm.length;
  const best = RSA_MODELS.reduce((b, m) => (ev.fits[m.key].mean > ev.fits[b.key].mean ? m : b), RSA_MODELS[0]);
  const bestFit = ev.fits[best.key];

  return (
    <div>
      <div className="demo-row">
        <ImageView
          data={groupRanks}
          w={RSA_K}
          h={RSA_K}
          colormap="viridis"
          vmin={0}
          vmax={1}
          title="Group-mean RDM (rank-transformed)"
          note={RSA_CATS.join(' · ') + ' (4 exemplars each)'}
          colorbarLabel="dissimilarity rank"
          overlay={catLines}
          pixelated
        />
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {RSA_MODELS.map((m, i) => (
              <MiniRdm key={m.key} tri={models[m.key]} title={m.name} color={MODEL_COLORS[i]} />
            ))}
          </div>
        </div>
      </div>
      <FitBars fits={ev.fits} ceiling={ev.ceiling} />
      <div className="demo-controls">
        <Segmented
          label="Region"
          options={[
            { value: 'ventral', label: 'Ventral temporal' },
            { value: 'early', label: 'Early visual' },
          ]}
          value={region}
          onChange={setRegion}
        />
        <Segmented
          label="Distance"
          options={[
            { value: 'correlation', label: 'Correlation' },
            { value: 'euclidean', label: 'Euclidean' },
            { value: 'crossnobis', label: 'Cross-validated' },
          ]}
          value={distance}
          onChange={setDistance}
        />
        <Slider label="Noise" min={0.5} max={4} step={0.5} value={noise} onChange={setNoise} />
        <Checkbox label="No stimulus information (noise only)" checked={noSignal} onChange={setNoSignal} />
      </div>
      <div className="demo-readout">
        <span>
          best model <b>{best.name}</b> τA <b>{fmt(bestFit.mean, 2)}</b>
        </span>
        <span>
          noise ceiling <b>{fmt(ev.ceiling.lower, 2)} – {fmt(ev.ceiling.upper, 2)}</b>
        </span>
        <span>
          {ev.ceiling.lower < 0.05 ? (
            <b>no consistent structure across participants</b>
          ) : (
            <>
              best model {bestFit.mean >= ev.ceiling.lower ? <b>reaches the ceiling</b> : <b>below the ceiling</b>}
            </>
          )}
        </span>
        <span>
          mean distance <b>{fmt(meanDist, 3)}</b>
        </span>
      </div>
      <p className="demo-note">
        Twelve simulated participants, 80 voxels each, four runs. Each participant&apos;s true patterns mix an animacy component, a
        category component, exemplar-specific differences shared by everyone, and low-level image features; ventral temporal cortex
        weights the first three, early visual cortex mainly the last. Each participant has their own voxels, so patterns are compared
        only through RDMs. Model fit is Kendall&apos;s τA between each participant&apos;s RDM and the model RDM, averaged (bars: 95 %
        intervals across participants). The noise ceiling is the mean τA of each participant with the group mean excluding (lower) or
        including (upper) them. The cross-validated distance multiplies pattern differences from different runs, so noise does not
        inflate it.
      </p>
    </div>
  );
}
