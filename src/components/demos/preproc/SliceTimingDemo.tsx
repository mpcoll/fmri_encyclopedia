/** Slice timing: when each slice is acquired, what a late slice samples, and how much of the response a model at the reference time explains, with and without correction. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider, fmt, linearScale } from '../ui';
import { constant, regressor, rng } from '../../../lib/fmri/glm';
import { fourierShift, residualize, sliceTimes, type SliceOrder } from '../../../lib/fmri/preproc';

const NS = 36;
const DUR = 360;
const FINE = 0.05;
type Method = 'none' | 'stc' | 'deriv';
type Design = 'event' | 'block';

function events(design: Design) {
  if (design === 'block') return Array.from({ length: DUR / 40 }, (_, i) => ({ onset: 10 + i * 40, duration: 20 }));
  const { rand } = rng(3);
  const ev: { onset: number; duration: number }[] = [];
  for (let t = 8; t < DUR - 20; t += 3 + 6 * rand()) ev.push({ onset: t, duration: 0.5 });
  return ev;
}

/** Fraction of the variance of y explained by the model columns (plus a constant). */
function r2(y: Float64Array, X: Float64Array[]): number {
  const n = y.length;
  const c = residualize(y, [constant(n)]);
  const r = residualize(y, [...X, constant(n)]);
  const ss = (a: Float64Array) => a.reduce((s, v) => s + v * v, 0);
  return 1 - ss(r) / ss(c);
}

export default function SliceTimingDemo() {
  const [tr, setTr] = useState(2);
  const [order, setOrder] = useState<SliceOrder>('ascending');
  const [design, setDesign] = useState<Design>('event');
  const [slice, setSlice] = useState(34);
  const [show, setShow] = useState<'raw' | 'stc'>('raw');
  const [spike, setSpike] = useState(false);

  const fine = useMemo(() => regressor(events(design), FINE, Math.round(DUR / FINE)), [design]);
  const times = useMemo(() => sliceTimes(NS, tr, order), [tr, order]);
  const tRef = tr / 2; // reference: the middle of the volume (fMRIPrep's default)
  const nVol = Math.floor((DUR - tr) / tr);
  const at = (t: number) => {
    const p = t / FINE;
    const i = Math.floor(p);
    const a = p - i;
    return i + 1 < fine.length ? (1 - a) * fine[i] + a * fine[i + 1] : fine[fine.length - 1];
  };
  const model = useMemo(() => Float64Array.from({ length: nVol }, (_, k) => at(k * tr + tRef)), [fine, tr, nVol]); // eslint-disable-line react-hooks/exhaustive-deps
  const deriv = useMemo(() => model.map((_, k) => (model[Math.min(nVol - 1, k + 1)] - model[Math.max(0, k - 1)]) / 2), [model, nVol]);
  const sampled = (s: number) => Float64Array.from({ length: nVol }, (_, k) => at(k * tr + times[s]));
  const corrected = (y: Float64Array, s: number) => fourierShift(y, (times[s] - tRef) / tr);
  const fitFor = (s: number, m: Method) => {
    const y = sampled(s);
    if (m === 'stc') return r2(corrected(y, s), [model]);
    if (m === 'deriv') return r2(y, [model, deriv]);
    return r2(y, [model]);
  };
  const curves = useMemo(
    () => (['none', 'stc', 'deriv'] as Method[]).map((m) => Array.from({ length: NS }, (_, s) => 100 * fitFor(s, m))),
    [times, model, deriv], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const ySel = sampled(slice);
  if (spike) ySel[Math.floor(60 / tr)] += 1.5;
  const yCorr = corrected(ySel, slice);
  const showT = 100;
  const kMax = Math.floor(showT / tr);
  const tFine = Array.from({ length: Math.round(showT / FINE) }, (_, i) => i * FINE);

  // Acquisition diagram.
  const W = 300;
  const H = 210;
  const sx = linearScale([0, tr], [36, W - 8]);
  const sy = linearScale([0, NS], [H - 24, 8]);

  return (
    <div>
      <div className="demo-row">
        <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Slice acquisition times">
          {times.map((t, s) => (
            <rect key={s} x={sx(t)} y={sy(s + 1)} width={Math.max(2, sx(tr / (order === 'multiband' ? NS / 4 : NS)) - sx(0))} height={Math.max(1, sy(s) - sy(s + 1) - 0.5)} fill={s === slice ? 'var(--c-pitfall)' : 'var(--accent)'} opacity={s === slice ? 1 : 0.55} />
          ))}
          <line x1={sx(tRef)} x2={sx(tRef)} y1={6} y2={H - 24} stroke="var(--text-muted)" strokeDasharray="3 3" />
          <text x={sx(tRef) + 3} y={16} className="tick">reference</text>
          <text x={W / 2} y={H - 4} className="label" textAnchor="middle">Time within the TR (s)</text>
          <text transform={`translate(12 ${H / 2}) rotate(-90)`} className="label" textAnchor="middle">Slice (bottom → top)</text>
          <text x={sx(0)} y={H - 12} className="tick" textAnchor="middle">0</text>
          <text x={sx(tr)} y={H - 12} className="tick" textAnchor="middle">{tr.toFixed(1)}</text>
        </svg>
        <LinePlot
          x={Array.from({ length: NS }, (_, s) => s + 1)}
          xLabel="Slice"
          yLabel="Response explained (%)"
          width={400}
          height={210}
          yDomain={[40, 100]}
          series={[
            { y: curves[0], color: 'var(--text-muted)' },
            { y: curves[1], color: 'var(--accent)' },
            { y: curves[2], color: 'var(--c-decide)', dashed: true },
          ]}
          vlines={[{ x: slice + 1 }]}
          title="How well a model at the reference time fits"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>no correction</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>slice-timing correction</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>temporal derivative instead</span>
      </div>
      <LinePlot
        x={tFine}
        xLabel="Time (s)"
        yLabel="Response"
        height={210}
        series={[{ y: tFine.map(at), color: 'var(--text-muted)' }]}
        dots={[
          ...Array.from({ length: kMax }, (_, k) => ({ x: k * tr + times[slice], y: ySel[k], color: 'var(--c-pitfall)' })),
          ...(show === 'stc' ? Array.from({ length: kMax }, (_, k) => ({ x: k * tr + tRef, y: yCorr[k], color: 'var(--accent)' })) : []),
        ]}
        title={`Slice ${slice + 1}: acquired ${fmt(times[slice] - tRef, 2)} s from the reference time`}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>true response</span>
        <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>samples at the slice&apos;s actual times</span>
        {show === 'stc' && <span style={{ ['--sw' as string]: 'var(--accent)' }}>after correction, at the reference time</span>}
      </div>
      <div className="demo-controls">
        <Slider label="TR" unit="s" min={0.5} max={3} step={0.1} value={tr} onChange={setTr} format={(v) => v.toFixed(1)} />
        <Slider label="Slice" min={0} max={NS - 1} value={slice} onChange={setSlice} format={(v) => String(v + 1)} />
        <Segmented
          label="Slice order"
          options={[
            { value: 'ascending', label: 'Ascending' },
            { value: 'interleaved', label: 'Interleaved' },
            { value: 'multiband', label: 'Multiband' },
          ]}
          value={order}
          onChange={setOrder}
        />
        <Segmented
          label="Design"
          options={[
            { value: 'event', label: 'Event-related' },
            { value: 'block', label: 'Blocks' },
          ]}
          value={design}
          onChange={setDesign}
        />
        <Segmented
          label="Samples"
          options={[
            { value: 'raw', label: 'Raw' },
            { value: 'stc', label: 'Corrected' },
          ]}
          value={show}
          onChange={setShow}
        />
        <Checkbox label="Add a motion spike at 60 s" checked={spike} onChange={setSpike} />
      </div>
      <div className="demo-readout">
        <span>
          slice {slice + 1}, no correction <b>{fmt(curves[0][slice], 3)} %</b>
        </span>
        <span>
          corrected <b>{fmt(curves[1][slice], 3)} %</b>
        </span>
        <span>
          with derivative <b>{fmt(curves[2][slice], 3)} %</b>
        </span>
      </div>
      <p className="demo-note">
        36 slices, noiseless responses, and a model that assumes every slice was acquired at the middle of the TR. The percentage is the
        variance of the sampled response explained by the model. Correction shifts each slice&apos;s series with band-limited (Fourier)
        interpolation; at long TRs the response is undersampled and interpolation cannot fully recover it. The spike shows how
        interpolation spreads a single bad volume into its neighbours.
      </p>
    </div>
  );
}
