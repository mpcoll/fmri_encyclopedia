/** Do overlapping BOLD responses add up? Two events in the (nonlinear) balloon model vs the linear prediction. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Slider } from '../ui';
import { simulateBalloon } from '../../../lib/fmri/balloon';

const DT = 0.02;
const T = 40;
const ONSET = 2;
const DUR = 0.5;

function train(onsets: { t: number; a: number }[], n: number, dur: number) {
  const u = new Float64Array(n);
  for (const o of onsets) for (let i = Math.round(o.t / DT); i < Math.min(n, Math.round((o.t + dur) / DT)); i++) u[i] += o.a;
  return u;
}

/** Illustrative neural adaptation: the second response is reduced, recovering with a 3 s time constant. */
const adaptation = (isi: number) => 1 - 0.5 * Math.exp(-(isi - DUR) / 3);

export default function LinearityDemo() {
  const [isi, setIsi] = useState(2);
  const [adapt, setAdapt] = useState(false);

  const n = Math.round(T / DT);
  const t = useMemo(() => Array.from({ length: n }, (_, i) => i * DT - ONSET), [n]);

  const pair = useMemo(() => {
    const a2 = adapt ? adaptation(isi) : 1;
    const one = simulateBalloon(train([{ t: ONSET, a: 1 }], n, DUR), DT).bold;
    const k = Math.round(isi / DT);
    const shifted = new Float64Array(n);
    for (let i = k; i < n; i++) shifted[i] = one[i - k];
    const linear = one.map((v, i) => v + shifted[i]);
    const actual = simulateBalloon(train([{ t: ONSET, a: 1 }, { t: ONSET + isi, a: a2 }], n, DUR), DT).bold;
    const area = (y: Float64Array) => y.reduce((s, v) => s + v, 0);
    return { one: Array.from(one), shifted: Array.from(shifted), linear: Array.from(linear), actual: Array.from(actual), ratio: area(actual) / area(linear) };
  }, [isi, adapt, n]);

  const durations = useMemo(() => {
    const ds = [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 10, 12, 16, 20];
    const m = Math.round(60 / DT);
    const perSec = ds.map((d) => simulateBalloon(train([{ t: ONSET, a: 1 }], m, d), DT).bold.reduce((s, v) => s + v, 0) * DT / d);
    const ref = perSec[perSec.length - 1];
    return { ds, rel: perSec.map((v) => v / ref) };
  }, []);

  return (
    <div>
      <LinePlot
        title="Two brief events"
        x={t}
        series={[
          { y: pair.one, color: 'var(--text-muted)', dashed: true },
          { y: pair.shifted, color: 'var(--text-muted)', dashed: true },
          { y: pair.linear, color: 'var(--c-classic)' },
          { y: pair.actual, color: 'var(--accent)' },
        ]}
        xLabel="Time from first event (s)"
        yLabel="% signal change"
        spans={[
          { x0: 0, x1: DUR, color: 'var(--c-math)' },
          { x0: isi, x1: isi + DUR, color: 'var(--c-math)' },
        ]}
        height={240}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>each event alone</span>
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>linear prediction (their sum)</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>response to both events</span>
      </div>
      <div className="demo-controls">
        <Slider label="Interval between events" unit="s" min={0.5} max={15} step={0.5} value={isi} onChange={setIsi} />
        <Checkbox label="Add neural adaptation (second response reduced)" checked={adapt} onChange={setAdapt} />
      </div>
      <div className="demo-readout">
        <span>
          actual / linear prediction (area) <b>{(100 * pair.ratio).toFixed(0)} %</b>
        </span>
      </div>
      <LinePlot
        title="Response per second of stimulation, by stimulus duration"
        x={durations.ds}
        series={[
          { y: durations.rel, color: 'var(--accent)' },
          { y: durations.ds.map(() => 1), color: 'var(--c-classic)', dashed: true },
        ]}
        xLabel="Stimulus duration (s)"
        yLabel="Relative to a 20 s block"
        yDomain={[0.8, Math.max(...durations.rel) * 1.08]}
        dots={durations.ds.map((x, i) => ({ x, y: durations.rel[i], color: 'var(--accent)' }))}
        height={220}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>balloon model</span>
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>linear prediction (response proportional to duration)</span>
      </div>
      <p className="demo-note">
        The balloon model's own nonlinearity is modest (a few percent). The adaptation option is an illustrative neural refractory
        effect, not a fitted model; measured refractory effects differ across regions and tasks.
      </p>
    </div>
  );
}
