/** HRF basis sets: a voxel whose response is shifted or wider than the canonical HRF, fitted with the canonical HRF, canonical + derivatives, and FIR. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { kernelRegressor, hrfDesign, prepareModels, estimate, trueResponse, truePeak, singleEvent } from '../../../lib/fmri/analysis-hrf';
import { ols, rng } from '../../../lib/fmri/glm';

const SHOW = [
  { id: 'canonical', label: 'Canonical', color: 'var(--c-pitfall)' },
  { id: 'td', label: '+ temporal derivative', color: 'var(--c-decide)' },
  { id: 'tdd', label: '+ temporal and dispersion derivatives', color: 'var(--c-math)' },
  { id: 'fir', label: 'FIR (12 bins)', color: 'var(--accent)' },
] as const;
const NOISE = 0.6;

export default function HrfModelingDemo() {
  const [shift, setShift] = useState(1.5);
  const [width, setWidth] = useState(1);
  const [data, setData] = useState<'clean' | 'noisy'>('clean');
  const design = useMemo(() => hrfDesign(), []);
  const pms = useMemo(() => prepareModels(design), [design]);
  const noise = useMemo(() => {
    const { randn } = rng(8);
    return Float64Array.from({ length: design.nScans }, () => NOISE * randn());
  }, [design]);

  const res = useMemo(() => {
    const tp = truePeak(shift, width);
    const k = trueResponse(shift, width);
    const clean = kernelRegressor(design.events, design.tr, design.nScans, k).map((v) => v / tp.value);
    const y = data === 'clean' ? clean : clean.map((v, i) => v + noise[i]);
    const tTrue = Array.from({ length: 251 }, (_, i) => i * 0.1);
    const trueCurve = tTrue.map((t) => singleEvent(k, t) / tp.value);
    let m = 0;
    clean.forEach((v) => (m += v / clean.length));
    const ss = clean.reduce((a, v) => a + (v - m) ** 2, 0);
    const models = SHOW.map((s) => {
      const pm = pms.find((p) => p.model.id === s.id)!;
      const e = estimate(pm, y, design.tr);
      // Share of the true signal's variance the model can capture (fit to the noise-free data).
      const f = ols(pm.X, clean, pm.inv);
      const captured = 1 - (f.sigma2 * f.df) / ss;
      return { ...s, e, captured };
    });
    return { tp, tTrue, trueCurve, models };
  }, [shift, width, data, design, pms, noise]);

  const fir = res.models.find((m) => m.id === 'fir')!;
  return (
    <div>
      <LinePlot
        x={res.tTrue}
        xLabel="Time after a 1-s event (s)"
        yLabel="Response (true peak = 1)"
        height={250}
        xDomain={[0, 25]}
        yDomain={[-0.5, 1.5]}
        series={[
          { y: res.trueCurve, color: 'var(--text)', dashed: true },
          ...res.models
            .filter((m) => m.id !== 'fir')
            .map((m) => ({ y: m.e.curve.y.slice(0, res.tTrue.length), color: m.color })),
        ]}
        dots={fir.e.curve.t.map((t, j) => ({ x: t, y: fir.e.curve.y[j], color: fir.color }))}
        title="True response and each model's estimate of it"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text)' }}>true response</span>
        {SHOW.map((s) => (
          <span key={s.id} style={{ ['--sw' as string]: s.color }}>{s.label}{s.id === 'fir' ? ' (dots)' : ''}</span>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Latency shift of the true response" unit="s" min={-3} max={3} step={0.5} value={shift} onChange={setShift} />
        <Slider label="Width of the true response" unit="×" min={0.8} max={1.6} step={0.1} value={width} onChange={setWidth} />
        <Segmented
          label="Fit to"
          options={[
            { value: 'clean', label: 'Noise-free data' },
            { value: 'noisy', label: 'One noisy run' },
          ]}
          value={data}
          onChange={setData}
        />
      </div>
      <table className="demo-table">
        <thead>
          <tr>
            <th>Model</th>
            <th>Task columns</th>
            <th>Peak amplitude (% of true)</th>
            <th>Time to peak (true {fmt(res.tp.time, 2)} s)</th>
            <th>Signal variance captured</th>
          </tr>
        </thead>
        <tbody>
          {res.models.map((m) => (
            <tr key={m.id}>
              <td style={{ color: m.color }}>{m.label}</td>
              <td>{m.id === 'canonical' ? 1 : m.id === 'td' ? 2 : m.id === 'tdd' ? 3 : 12}</td>
              <td>{Math.round(100 * m.e.amplitude)} %</td>
              <td>{Number.isFinite(m.e.ttp) ? `${fmt(m.e.ttp, 2)} s` : 'fixed (5.5 s)'}</td>
              <td>{Math.round(100 * m.captured)} %</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="demo-note">
        A 1-s event every 4–10 s for 8 minutes (TR 2 s, about 65 events); the true response is the canonical HRF delayed and stretched.
        &quot;Peak amplitude&quot; is the peak of each model&apos;s reconstructed response (for the canonical model, its β times the
        canonical peak). &quot;Signal variance captured&quot; is how much of the
        noise-free signal the model can fit; the rest stays in the residuals. The noisy run adds white noise (SD {NOISE} of the true peak).
      </p>
    </div>
  );
}
