/** Temporal autocorrelation: false-positive rates under pure noise for OLS and prewhitened fits, by design frequency and noise structure. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { BarsWithError } from './GlmViews';
import { constant, cosineDrift, eventOnsets, ols, regressor, rng } from '../../../lib/fmri/glm';
import { acf, arPlusWhite, arWhiten, nullFalsePositives, residualOn, yuleWalker, type NoiseMethod } from '../../../lib/fmri/analysis-glm';

const TR = 2;
const N = 200;
const N_SIM = 600;
type Design = 'events' | 'b20' | 'b40' | 'b80';
const METHODS: { id: NoiseMethod; label: string; color: string }[] = [
  { id: 'ols', label: 'OLS (white)', color: 'var(--c-pitfall)' },
  { id: 'ar1fixed', label: 'AR(1), φ = 0.2', color: 'var(--c-decide)' },
  { id: 'ar1', label: 'AR(1) fitted', color: 'var(--accent)' },
  { id: 'ar5', label: 'AR(5) fitted', color: 'var(--c-math)' },
];

function taskRegressor(d: Design) {
  if (d === 'events') {
    const { rand } = rng(3);
    const on = eventOnsets({ duration: N * TR - 12, meanSoa: 6, minSoa: 3, jitter: 'uniform', start: 4, rand });
    return regressor(on.map((onset) => ({ onset, duration: 1 })), TR, N);
  }
  const period = d === 'b20' ? 20 : d === 'b40' ? 40 : 80;
  const ev = [];
  for (let t = period / 2; t < N * TR; t += period) ev.push({ onset: t, duration: period / 2 });
  return regressor(ev, TR, N);
}

export default function AutocorrelationDemo() {
  const [design, setDesign] = useState<Design>('b40');
  const [rho, setRho] = useState(0.7);
  const [white, setWhite] = useState(0.3);

  const nuis = useMemo(() => [...cosineDrift(N, TR, 1 / 128), constant(N)], []);
  const task = useMemo(() => taskRegressor(design), [design]);
  const fpr = useMemo(() => {
    const { randn } = rng(12);
    return nullFalsePositives(task, nuis, { rho, white, nSim: N_SIM, methods: METHODS.map((m) => m.id), randn });
  }, [task, nuis, rho, white]);

  // One example run: autocorrelation of the residuals before and after whitening.
  const ex = useMemo(() => {
    const { randn } = rng(99);
    const y = arPlusWhite(N, rho, Math.sqrt(1 - white), Math.sqrt(white), randn);
    const X = [task, ...nuis];
    const r = residualOn(y, X);
    const whitened = (order: number) => {
      const phi = yuleWalker(r, order);
      const Xw = X.map((x) => arWhiten(x, phi));
      const yw = arWhiten(y, phi);
      const f = ols(Xw, yw);
      return Array.from(yw, (v, i) => v - Xw.reduce((s, x, j) => s + x[i] * f.beta[j], 0));
    };
    return { raw: acf(r, 10), ar1: acf(whitened(1), 10), ar5: acf(whitened(5), 10) };
  }, [rho, white, task, nuis]);
  const lags = Array.from({ length: 11 }, (_, k) => k);
  const se = (p: number) => 1.96 * Math.sqrt((p * (1 - p)) / N_SIM);

  return (
    <div>
      <div className="demo-row">
        <BarsWithError
          title={`False-positive rate, ${N_SIM} pure-noise runs (dashed: nominal 5 %)`}
          yLabel="P(t > critical value)"
          yDomain={[0, 0.3]}
          refLine={{ y: 0.05, label: '' }}
          bars={METHODS.map((m) => ({ label: m.label, value: fpr[m.id], err: se(fpr[m.id]), color: m.color }))}
        />
        <LinePlot
          x={lags}
          series={[
            { y: ex.raw, color: 'var(--c-pitfall)' },
            { y: ex.ar1, color: 'var(--accent)' },
            { y: ex.ar5, color: 'var(--c-math)', dashed: true },
          ]}
          xLabel="Lag (scans)"
          yLabel="Autocorrelation"
          yDomain={[-0.3, 1]}
          height={240}
          width={400}
          title="Residual autocorrelation, one run"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>OLS residuals</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>after AR(1) whitening</span>
        <span style={{ ['--sw' as string]: 'var(--c-math)' }}>after AR(5) whitening</span>
      </div>
      <div className="demo-controls">
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Design"
            options={[
              { value: 'events', label: 'Rapid events' },
              { value: 'b20', label: 'Blocks, 20-s cycle' },
              { value: 'b40', label: '40-s cycle' },
              { value: 'b80', label: '80-s cycle' },
            ]}
            value={design}
            onChange={setDesign}
          />
        </div>
        <Slider label="AR coefficient of the noise (per scan)" min={0} max={0.9} step={0.05} value={rho} onChange={setRho} />
        <Slider label="White-noise share of the variance" min={0} max={0.8} step={0.05} value={white} onChange={setWhite} />
      </div>
      <div className="demo-readout">
        {METHODS.map((m) => (
          <span key={m.id}>
            {m.label} <b>{fmt(100 * fpr[m.id], 2)} %</b>
          </span>
        ))}
      </div>
      <p className="demo-note">
        Each run is 200 scans (TR 2 s) of pure noise, analysed with the task regressor, cosine drift regressors (128 s) and a constant; a
        one-sided test at α = 0.05 should be positive in 5 % of runs. The noise is AR(1) plus white noise. Fitted models estimate the AR coefficients from each run&apos;s OLS residuals (Yule–Walker), whiten data and design, and
        refit. Whiskers are 95 % binomial intervals.
      </p>
    </div>
  );
}
