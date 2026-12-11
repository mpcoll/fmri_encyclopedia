/** Contrasts on one voxel with three conditions: t contrasts as weighted sums of betas, and F tests as sets of contrasts. */
import { useMemo, useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import { BarsWithError } from './GlmViews';
import { assignConditions, constant, cosineDrift, eventOnsets, ols, regressor, rng } from '../../../lib/fmri/glm';
import { arPlusWhite, contrast, fContrast } from '../../../lib/fmri/analysis-glm';
import { tCdf } from '../../../lib/fmri/stats';

const TR = 2;
const N = 240;
const NAMES = ['faces', 'houses', 'scrambled'];

const CONTRASTS: Record<string, { label: string; c?: number[]; C?: number[][]; note: string }> = {
  fBase: { label: 'faces > baseline', c: [1, 0, 0], note: 'Is there any response to faces, relative to the implicit baseline (fixation)?' },
  fH: { label: 'faces > houses', c: [1, -1, 0], note: 'Is the response to faces larger than to houses? Says nothing about either versus baseline.' },
  fOthers: { label: 'faces > mean(others)', c: [1, -0.5, -0.5], note: 'Faces versus the average of the other two. Weights sum to zero, so the baseline cancels.' },
  fS: { label: 'faces > scrambled', c: [1, 0, -1], note: 'Faces versus their scrambled control: removes low-level visual features.' },
  Fany: { label: 'F: any difference', C: [[1, -1, 0], [0, 1, -1]], note: 'Do the three conditions differ in any way? Two rows span all differences; the F test is two-sided and says nothing about direction.' },
  Fall: { label: 'F: any response', C: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], note: 'Does any condition differ from baseline, in either direction?' },
};

export default function ContrastsDemo() {
  const [b, setB] = useState([1.0, 0.5, 0.4]);
  const [key, setKey] = useState('fOthers');
  const [noise, setNoise] = useState(0.5);

  const reg = useMemo(() => {
    const { rand } = rng(31);
    const on = eventOnsets({ duration: N * TR - 20, meanSoa: 7, minSoa: 4, jitter: 'uniform', start: 6, rand });
    const cond = assignConditions(on.length, 3, rand);
    return [0, 1, 2].map((c) => regressor(on.filter((_, i) => cond[i] === c).map((onset) => ({ onset, duration: 2 })), TR, N));
  }, []);
  const e = useMemo(() => {
    const { randn } = rng(83);
    return arPlusWhite(N, 0.5, 0.8, 0.6, randn);
  }, []);
  const X = useMemo(() => [...reg, ...cosineDrift(N, TR, 1 / 128), constant(N)], [reg]);
  const fit = useMemo(() => {
    const y = Float64Array.from({ length: N }, (_, i) => 100 + b[0] * reg[0][i] + b[1] * reg[1][i] + b[2] * reg[2][i] + noise * e[i]);
    return ols(X, y);
  }, [b, noise, reg, e, X]);
  const pad = (c: number[]) => [...c, ...Array(X.length - c.length).fill(0)];
  const spec = CONTRASTS[key];
  const se = [0, 1, 2].map((j) => contrast(fit, pad([0, 1, 2].map((k) => (k === j ? 1 : 0)))).se);
  const tRes = spec.c ? contrast(fit, pad(spec.c)) : null;
  const fRes = spec.C ? fContrast(fit, spec.C.map(pad)) : null;
  const pT = tRes ? 1 - tCdf(tRes.t, fit.df) : NaN;
  const setOne = (j: number) => (v: number) => setB(b.map((x, k) => (k === j ? v : x)));
  const fmtP = (p: number) => (p < 0.001 ? '< 0.001' : fmt(p, 2));
  const weights = spec.c ? spec.c : null;

  return (
    <div>
      <div className="demo-row">
        <BarsWithError
          title="Betas (±1 SE); circles = true values"
          yLabel="β"
          yDomain={[-1, 2.5]}
          bars={NAMES.map((n, j) => ({ label: n, value: fit.beta[j], err: se[j], truth: b[j], color: ['var(--accent)', 'var(--c-decide)', 'var(--c-math)'][j] }))}
        />
        <div>
          <p className="demo-panel-title">Contrast</p>
          <table className="demo-table">
            <thead>
              <tr>
                <th>
                  <span className="visually-hidden">Contrast</span>
                </th>
                {NAMES.map((n) => (
                  <th key={n}>{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(spec.C ?? [spec.c!]).map((row, r) => (
                <tr key={r}>
                  <td>{spec.C ? `row ${r + 1}` : 'c'}</td>
                  {row.map((w, j) => (
                    <td key={j} style={{ fontFamily: 'var(--font-mono)', textAlign: 'center' }}>
                      {w}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="demo-note" style={{ marginTop: '0.6rem' }}>{spec.note}</p>
          {weights && (
            <p className="demo-note">
              Estimate = {weights.map((w, j) => `${w} × ${fmt(fit.beta[j], 2)}`).join(' + ')} = <b>{fmt(tRes!.est, 2)}</b>
            </p>
          )}
        </div>
      </div>
      <div className="demo-controls">
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented label="Contrast" options={Object.entries(CONTRASTS).map(([value, s]) => ({ value, label: s.label }))} value={key} onChange={setKey} />
        </div>
      </div>
      <div className="demo-controls">
        {NAMES.map((n, j) => (
          <Slider key={n} label={`True ${n} effect`} min={-0.5} max={2} step={0.1} value={b[j]} onChange={setOne(j)} />
        ))}
        <Slider label="Noise level" min={0.2} max={2} step={0.1} value={noise} onChange={setNoise} />
      </div>
      <div className="demo-readout">
        {tRes && (
          <>
            <span>
              estimate <b>{fmt(tRes.est, 2)}</b>
            </span>
            <span>
              SE <b>{fmt(tRes.se, 2)}</b>
            </span>
            <span>
              t({fit.df}) <b>{fmt(tRes.t, 3)}</b>
            </span>
            <span>
              one-sided p <b>{fmtP(pT)}</b>
            </span>
          </>
        )}
        {fRes && (
          <>
            <span>
              F({fRes.df1}, {fRes.df2}) <b>{fmt(fRes.F, 3)}</b>
            </span>
            <span>
              p <b>{fmtP(fRes.p)}</b>
            </span>
          </>
        )}
      </div>
      <p className="demo-note">
        One simulated voxel, 8 minutes, three randomly intermixed event types (2 s each). The design also contains cosine drift regressors and a
        constant, whose contrast weights are zero. Standard errors and p values come from an ordinary least-squares fit.
      </p>
    </div>
  );
}
