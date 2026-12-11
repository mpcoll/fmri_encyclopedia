/**
 * Granger causality on simulated BOLD: region A drives region B with a neural lag, both signals are blurred by
 * an HRF (B's may peak earlier or later), sampled every TR and tested in both directions.
 */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import { granger, hrfKernel, simulateDirected, directedTally, mergeTallies, type DirectedTally } from '../../../lib/fmri/conn-task';
import { ProgressBar, pct, useChunked } from './TaskConnParts';

const N_SIM = 40;
const CHUNK = 5;

export default function EffectiveConnDemo() {
  const [tr, setTr] = useState<'2' | '0.7'>('2');
  const [lag, setLag] = useState(0.5);
  const [coupled, setCoupled] = useState(true);
  const [shiftB, setShiftB] = useState(0);

  const o = {
    tr: Number(tr),
    lag,
    strength: coupled ? 0.5 : 0,
    shiftB,
    noise: 0.3,
    seed: 3,
  };
  const key = `${tr}|${lag}|${coupled}|${shiftB}`;
  const one = useMemo(() => {
    const r = simulateDirected({ ...o, seed: 3000 });
    return { ...r, g: granger(r.a, r.b, 1) };
  }, [key]);
  const { items, done } = useChunked<DirectedTally>(key, N_SIM / CHUNK, (k) => directedTally(o, CHUNK, k * CHUNK), 1);
  const t = items.length ? items.reduce(mergeTallies) : null;

  const hrf = useMemo(() => {
    const dt = 0.1;
    const ka = hrfKernel(dt, 0);
    const kb = hrfKernel(dt, shiftB);
    const n = Math.round(20 / dt);
    const x = Array.from({ length: n }, (_, i) => i * dt);
    const peak = (k: Float64Array) => k.indexOf(Math.max(...k)) * dt;
    return {
      x,
      a: x.map((_, i) => ka[i] / Math.max(...ka)),
      b: x.map((_, i) => (kb[i] ?? 0) / Math.max(...kb)),
      pa: peak(ka),
      pb: peak(kb),
    };
  }, [shiftB]);

  const nShow = Math.round(120 / Number(tr));
  const time = Array.from({ length: nShow }, (_, i) => i * Number(tr));
  const outcomes = t
    ? [
        { label: 'A → B only', v: t.ab, color: 'var(--accent)' },
        { label: 'B → A only', v: t.ba, color: 'var(--c-decide)' },
        { label: 'both directions', v: t.both, color: 'var(--c-math)' },
        { label: 'neither', v: t.neither, color: 'var(--text-muted)' },
      ]
    : [];

  return (
    <div>
      <div className="demo-pair">
        <LinePlot
          x={time}
          series={[
            {
              y: Array.from(one.a.slice(0, nShow)),
              label: 'A',
              color: 'var(--accent)',
            },
            {
              y: Array.from(one.b.slice(0, nShow)),
              label: 'B',
              color: 'var(--c-decide)',
            },
          ]}
          xLabel="time (s)"
          yLabel="BOLD (z)"
          title="One simulated run (first 2 minutes)"
          width={400}
          height={240}
        />
        <LinePlot
          x={hrf.x}
          series={[
            { y: hrf.a, label: 'A', color: 'var(--accent)' },
            { y: hrf.b, label: 'B', color: 'var(--c-decide)', dashed: true },
          ]}
          vlines={
            coupled
              ? [
                  {
                    x: lag,
                    label: `neural lag ${lag} s`,
                    color: 'var(--c-math)',
                  },
                ]
              : []
          }
          xLabel="time after neural event (s)"
          yLabel="HRF (scaled)"
          title="Haemodynamic responses of A and B"
          width={400}
          height={240}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>region A</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>region B</span>
      </div>
      <div className="demo-readout">
        <span>
          HRF peaks: A <b>{hrf.pa.toFixed(1)} s</b>, B <b>{hrf.pb.toFixed(1)} s</b>
        </span>
        <span>
          this run: p(A → B) <b>{fmtP(one.g.pAB)}</b>, p(B → A) <b>{fmtP(one.g.pBA)}</b>
        </span>
      </div>
      <div className="arena-card" style={{ marginTop: '0.6rem' }}>
        <h4>Granger tests in {N_SIM} simulated runs (order 1, p &lt; 0.05 per direction)</h4>
        {!done && <ProgressBar value={items.length / (N_SIM / CHUNK)} label="Simulating…" />}
        {t && (
          <div className="demo-readout" style={{ display: 'block' }}>
            {outcomes.map((oc) => (
              <div key={oc.label}>
                <div>
                  {oc.label} <b>{pct(oc.v, t.n)} %</b>
                </div>
                <ArenaBar value={oc.v} max={t.n} color={oc.color} />
              </div>
            ))}
            <div>
              mean asymmetry (positive = A → B) <b>{t.meanIndex.toFixed(3)}</b>; mean correlation of A and B <b>{t.meanR.toFixed(2)}</b>
            </div>
          </div>
        )}
      </div>
      <div className="demo-controls">
        <Segmented
          label="TR"
          options={[
            { value: '2', label: '2 s' },
            { value: '0.7', label: '0.7 s' },
          ]}
          value={tr}
          onChange={setTr}
        />
        <Slider
          label="Neural lag of A → B"
          unit="s"
          min={0.05}
          max={2}
          step={0.05}
          value={lag}
          onChange={setLag}
          format={(v) => v.toFixed(2)}
        />
        <Slider
          label="B's HRF shift relative to A"
          unit="s"
          min={-1}
          max={1}
          step={0.5}
          value={shiftB}
          onChange={setShiftB}
          format={(v) => (v > 0 ? `+${v}` : `${v}`)}
        />
        <Checkbox label="A drives B (uncheck: independent regions)" checked={coupled} onChange={setCoupled} />
      </div>
      <p className="demo-note">
        Ten-minute runs. Neural activity fluctuates with a 0.5-s time constant; when coupled, half of B's neural variance is A's activity
        delayed by the lag. Each signal is convolved with its HRF, sampled every TR, z-scored, and measurement noise (SD 0.3) is added.
        Granger tests ask whether the previous volume of one region improves the prediction of the other beyond its own previous volume.
      </p>
    </div>
  );
}

const fmtP = (p: number) => (p < 0.001 ? '< 0.001' : p.toFixed(3));
