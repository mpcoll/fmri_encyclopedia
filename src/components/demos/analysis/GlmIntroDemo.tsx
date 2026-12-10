/** The GLM on one voxel: data = design matrix × betas + error. Fit, residuals, betas with standard errors and t. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Slider, fmt } from '../ui';
import { DesignMatrixView, BarsWithError } from './GlmViews';
import { constant, cosineDrift, eventOnsets, ols, regressor, rng, assignConditions } from '../../../lib/fmri/glm';
import { arPlusWhite, contrast } from '../../../lib/fmri/analysis-glm';
import { tCdf } from '../../../lib/fmri/stats';

const TR = 2;
const N = 200;
const DUR = 4;

function makeDesign() {
  const { rand } = rng(21);
  const onsets = eventOnsets({ duration: N * TR - 24, meanSoa: 10, minSoa: 6, jitter: 'uniform', start: 6, rand });
  const cond = assignConditions(onsets.length, 2, rand);
  const ev = (c: number) => onsets.filter((_, i) => cond[i] === c).map((onset) => ({ onset, duration: DUR }));
  return { faces: regressor(ev(0), TR, N), houses: regressor(ev(1), TR, N), nEv: onsets.length };
}

export default function GlmIntroDemo() {
  const [bF, setBF] = useState(1.2);
  const [bH, setBH] = useState(0.5);
  const [noise, setNoise] = useState(0.6);
  const [drift, setDrift] = useState(true);
  const [seed, setSeed] = useState(1);

  const design = useMemo(makeDesign, []);
  const cos = useMemo(() => cosineDrift(N, TR, 1 / 128), []);
  const base = useMemo(() => {
    const { randn } = rng(100 + seed);
    const e = arPlusWhite(N, 0.7, 1, 0.6, randn);
    const sd = Math.sqrt(1 + 0.36);
    const slow = Float64Array.from({ length: N }, (_, i) => 1.4 * Math.sin((2 * Math.PI * i) / N + 0.5) + 0.9 * (i / N));
    return { e: e.map((v) => v / sd), slow };
  }, [seed]);

  const y = useMemo(() => Float64Array.from({ length: N }, (_, i) => 100 + bF * design.faces[i] + bH * design.houses[i] + base.slow[i] + noise * base.e[i]), [bF, bH, noise, design, base]);

  const X = useMemo(() => [design.faces, design.houses, ...(drift ? cos : []), constant(N)], [design, cos, drift]);
  const labels = ['faces', 'houses', ...(drift ? cos.map((_, k) => `cos ${k + 1}`) : []), 'constant'];
  const fit = useMemo(() => ols(X, y), [X, y]);
  const yhat = Array.from({ length: N }, (_, i) => X.reduce((s, x, j) => s + x[i] * fit.beta[j], 0));
  const resid = Array.from(y, (v, i) => v - yhat[i]);
  const p = X.length;
  const cF = contrast(fit, [1, ...Array(p - 1).fill(0)]);
  const cH = contrast(fit, [0, 1, ...Array(p - 2).fill(0)]);
  const cD = contrast(fit, [1, -1, ...Array(p - 2).fill(0)]);
  const pval = (t: number) => 1 - tCdf(t, fit.df);
  let ssT = 0;
  const my = y.reduce((s, v) => s + v, 0) / N;
  y.forEach((v) => (ssT += (v - my) ** 2));
  const r2 = 1 - resid.reduce((s, v) => s + v * v, 0) / ssT;
  const t = Array.from({ length: N }, (_, i) => i * TR);
  const rMax = Math.max(1.5, Math.ceil(1.1 * Math.max(...resid.map(Math.abs))));

  return (
    <div>
      <LinePlot
        x={t}
        series={[
          { y: Array.from(y), color: 'var(--text-muted)' },
          { y: yhat, color: 'var(--accent)' },
        ]}
        xLabel="Time (s)"
        yLabel="Signal (a.u.)"
        height={220}
        title="One voxel: data and fitted model"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>data y</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>fitted model Xβ</span>
      </div>
      <LinePlot x={t} series={[{ y: resid, color: 'var(--c-pitfall)' }]} xLabel="Time (s)" yLabel="Residual" height={140} yDomain={[-rMax, rMax]} title="Residuals (data minus fit)" />
      <div className="demo-row">
        <DesignMatrixView columns={X} labels={labels} title="Design matrix X" highlight={[0, 1]} height={240} tr={TR} />
        <BarsWithError
          title="Estimated betas (±1 SE); circles = true values"
          yLabel="β"
          yDomain={[-0.5, 2.5]}
          bars={[
            { label: 'faces', value: fit.beta[0], err: cF.se, truth: bF, color: 'var(--accent)' },
            { label: 'houses', value: fit.beta[1], err: cH.se, truth: bH, color: 'var(--c-decide)' },
          ]}
        />
      </div>
      <div className="demo-controls">
        <Slider label="True faces effect" min={0} max={2} step={0.1} value={bF} onChange={setBF} />
        <Slider label="True houses effect" min={0} max={2} step={0.1} value={bH} onChange={setBH} />
        <Slider label="Noise level" min={0.2} max={2} step={0.1} value={noise} onChange={setNoise} />
        <div>
          <Checkbox label="Model slow drift (cosine regressors)" checked={drift} onChange={setDrift} />
          <button type="button" className="demo-button" onClick={() => setSeed(seed + 1)}>
            New noise sample
          </button>
        </div>
      </div>
      <div className="demo-readout">
        <span>
          faces β <b>{fmt(fit.beta[0], 2)}</b> (SE {fmt(cF.se, 2)}), t <b>{fmt(cF.t, 3)}</b>
        </span>
        <span>
          houses β <b>{fmt(fit.beta[1], 2)}</b> (SE {fmt(cH.se, 2)}), t <b>{fmt(cH.t, 3)}</b>
        </span>
        <span>
          faces − houses t <b>{fmt(cD.t, 3)}</b> (one-sided p {pval(cD.t) < 0.001 ? '< 0.001' : fmt(pval(cD.t), 2)})
        </span>
        <span>
          residual SD <b>{fmt(Math.sqrt(fit.sigma2), 2)}</b>
        </span>
        <span>
          R² <b>{fmt(r2, 2)}</b>
        </span>
        <span>
          df <b>{fit.df}</b>
        </span>
      </div>
      <p className="demo-note">
        A simulated 400-s run (TR 2 s) with {design.nEv} jittered 4-s events of two kinds, a slow drift, and autocorrelated noise. Each event
        regressor is the event train convolved with the canonical HRF; a beta is the amplitude that scales its regressor; the data have a
        baseline of 100. The fit is ordinary least squares, so t values ignore the noise autocorrelation (see{' '}
        <a href="../autocorrelation/">prewhitening</a>).
      </p>
    </div>
  );
}
