/** Aliasing of cardiac and respiratory fluctuations: what a pulse at ~1 Hz looks like when sampled once per TR. */
import { useState } from 'react';
import { LinePlot, Slider, fmt } from '../ui';
import { aliasFreq } from '../../../lib/fmri/acq';


const T_MAX = 60;
const DT = 0.02;
const T_AXIS = Array.from({ length: Math.round(T_MAX / DT) + 1 }, (_, i) => i * DT);

export default function PhysioAliasDemo() {
  const [tr, setTr] = useState(2);
  const [hr, setHr] = useState(66);
  const [rr, setRr] = useState(18);
  const fc = hr / 60;
  const fr = rr / 60;
  const cardiac = (t: number) => Math.sin(2 * Math.PI * fc * t) + 0.35 * Math.sin(4 * Math.PI * fc * t + 0.6);
  const resp = (t: number) => 0.8 * Math.sin(2 * Math.PI * fr * t);
  const sig = (t: number) => cardiac(t) + resp(t);
  // Samples once per TR, joined by straight lines: what the time series of one slice shows.
  const nS = Math.floor(T_MAX / tr);
  const samples = Array.from({ length: nS + 1 }, (_, k) => sig(k * tr));
  const sampled = T_AXIS.map((t) => {
    const k = Math.min(nS - 1, Math.floor(t / tr));
    const a = t / tr - k;
    return k + 1 <= nS ? samples[k] * (1 - a) + samples[k + 1] * a : samples[nS];
  });
  const nyq = 1 / (2 * tr);
  const ac = aliasFreq(fc, tr);
  const ac2 = aliasFreq(2 * fc, tr);
  const ar = aliasFreq(fr, tr);
  const inTask = (f: number) => f < 0.1;
  const fAxis = Array.from({ length: 151 }, (_, i) => i * 0.01);
  const peak = (f0: number, h: number) => fAxis.map((f) => h * Math.exp(-((f - f0) ** 2) / (2 * 0.006 ** 2)));
  const add = (...a: number[][]) => fAxis.map((_, i) => a.reduce((s, v) => s + v[i], 0));
  const trueSpec = add(peak(fc, 1), peak(2 * fc, 0.35), peak(fr, 0.8));
  const aliasSpec = add(peak(ac, 1), peak(ac2, 0.35), peak(ar, 0.8));

  return (
    <div>
      <LinePlot
        x={T_AXIS}
        xLabel="Time (s)"
        yLabel="Signal (a.u.)"
        height={210}
        series={[
          { y: T_AXIS.map(sig), color: 'var(--text-muted)' },
          { y: sampled, color: 'var(--accent)' },
        ]}
        dots={samples.slice(0, 31).map((v, k) => ({ x: k * tr, y: v, color: 'var(--accent)' }))}
        title="Cardiac and respiratory fluctuations, and what one slice samples"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>true signal</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>sampled once per TR</span>
      </div>
      <LinePlot
        x={fAxis}
        xLabel="Frequency (Hz)"
        yLabel="Power"
        height={200}
        yDomain={[0, 1.6]}
        series={[
          { y: trueSpec, color: 'var(--text-muted)', dashed: true },
          { y: aliasSpec.map((v, i) => (fAxis[i] <= nyq ? v : 0)), color: 'var(--accent)' },
        ]}
        spans={[{ x0: 0, x1: Math.min(nyq, 1.5), color: 'var(--c-classic)' }, { x0: 0.008, x1: 0.1, color: 'var(--c-decide)' }]}
        title="Where the fluctuations end up in the fMRI spectrum"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>true frequencies</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>apparent frequencies after sampling</span>
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>measurable range (below Nyquist)</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>typical task band (0.008–0.1 Hz)</span>
      </div>
      <div className="demo-controls">
        <Slider label="TR" unit="s" min={0.3} max={3} step={0.05} value={tr} onChange={setTr} format={(v) => v.toFixed(2)} />
        <Slider label="Heart rate" unit="bpm" min={45} max={110} step={1} value={hr} onChange={setHr} />
        <Slider label="Breathing rate" unit="/min" min={8} max={24} step={1} value={rr} onChange={setRr} />
      </div>
      <div className="demo-readout">
        <span>
          Nyquist frequency <b>{fmt(nyq, 2)} Hz</b>
        </span>
        <span>
          cardiac {fc.toFixed(2)} Hz appears at <b>{ac.toFixed(3)} Hz</b>
          {inTask(ac) ? ' (inside the task band!)' : ''}
        </span>
        <span>
          respiration {fr.toFixed(2)} Hz appears at <b>{ar.toFixed(3)} Hz</b>
          {ar < fr - 1e-9 ? ' (aliased)' : ' (not aliased)'}
        </span>
      </div>
      <p className="demo-note">
        Each slice of a volume is sampled once per TR, so any fluctuation faster than half the sampling rate folds back to a lower,
        apparent frequency. With a typical TR the cardiac pulse lands at an unpredictable low frequency that shifts as heart rate
        changes; that is why it is removed with recorded physiology (RETROICOR) rather than by filtering. Real heart and breathing
        rates vary, which smears the peaks.
      </p>
    </div>
  );
}
