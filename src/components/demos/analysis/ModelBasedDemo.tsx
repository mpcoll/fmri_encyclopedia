/** Model-based fMRI: a Rescorla-Wagner learner's prediction errors as a parametric regressor, the learning rate, and what the regressor can and cannot distinguish. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { canonical, centre, kernelRegressor, learningTask, rescorlaWagner } from '../../../lib/fmri/analysis-hrf';
import { corr, gram, invert, ols, type Column } from '../../../lib/fmri/glm';

type Code = 'pe' | 'reward' | 'value';
const AMP = 1.05;
const ALPHAS = Array.from({ length: 39 }, (_, i) => 0.05 + i * 0.025);

/** Expected t (noise SD 1) of column j of X for noise-free data y. */
function expectedT(X: Column[], y: ArrayLike<number>, j: number): number {
  const inv = invert(gram(X));
  if (!inv) return NaN;
  const f = ols(X, y, inv);
  return f.beta[j] / Math.sqrt(inv[j][j]);
}

export default function ModelBasedDemo() {
  const [code, setCode] = useState<Code>('pe');
  const [alphaTrue, setAlphaTrue] = useState(0.3);
  const [alphaModel, setAlphaModel] = useState(0.3);
  const task = useMemo(() => learningTask(), []);
  const ev = (onsets: number[], amps?: number[]) => onsets.map((o, i) => ({ onset: o, duration: 1, amplitude: amps ? amps[i] : 1 }));
  const base = useMemo(() => {
    const reg = (onsets: number[], amps?: number[]) => kernelRegressor(ev(onsets, amps), task.tr, task.nScans, canonical);
    return { reg, cue: reg(task.cue), out: reg(task.outcome), one: new Float64Array(task.nScans).fill(1) };
  }, [task]);

  const y = useMemo(() => {
    const t = rescorlaWagner(task.reward, alphaTrue);
    const sig = code === 'pe' ? base.reg(task.outcome, t.pe) : code === 'reward' ? base.reg(task.outcome, task.reward) : base.reg(task.cue, t.V);
    // Every voxel also responds to the cue and the outcome themselves.
    return sig.map((v, i) => AMP * v + 0.3 * base.cue[i] + 0.3 * base.out[i]);
  }, [code, alphaTrue, task, base]);

  const tCurve = useMemo(
    () =>
      ALPHAS.map((a) => {
        const pe = centre(rescorlaWagner(task.reward, a).pe);
        return expectedT([base.cue, base.out, base.reg(task.outcome, pe), base.one], y, 2);
      }),
    [y, task, base],
  );
  const model = useMemo(() => rescorlaWagner(task.reward, alphaModel), [task, alphaModel]);
  const tPE = useMemo(() => expectedT([base.cue, base.out, base.reg(task.outcome, centre(model.pe)), base.one], y, 2), [model, y, task, base]);
  const tReward = useMemo(() => expectedT([base.cue, base.out, base.reg(task.outcome, centre(task.reward)), base.one], y, 2), [y, task, base]);
  const decomp = useMemo(() => {
    const X = [base.cue, base.out, base.reg(task.outcome, centre(task.reward)), base.reg(task.outcome, centre(model.V)), base.one];
    return { r: expectedT(X, y, 2), v: expectedT(X, y, 3) };
  }, [model, y, task, base]);
  const best = ALPHAS[tCurve.reduce((k, v, i) => (v > tCurve[k] ? i : k), 0)];
  const trials = task.reward.map((_, i) => i + 1);

  return (
    <div>
      <div>
        <LinePlot
          x={trials}
          xLabel="Trial"
          yLabel="Model variable"
          height={190}
          yDomain={[-1, 1]}
          series={[
            { y: model.V, color: 'var(--c-decide)' },
            { y: model.pe, color: 'var(--accent)' },
          ]}
          dots={task.reward.map((r, i) => ({ x: i + 1, y: r ? 1 : -1, color: r ? 'var(--c-choose)' : 'var(--text-muted)' }))}
          vlines={[{ x: 40.5, label: 'reversal' }]}
          title={`Rescorla–Wagner learner, learning rate ${fmt(alphaModel, 2)}`}
        />
        <LinePlot
          x={ALPHAS}
          xLabel="Learning rate used in the model"
          yLabel="Expected t of the PE regressor"
          height={190}
          series={[{ y: tCurve, color: 'var(--accent)' }]}
          vlines={[
            { x: alphaModel, label: 'model' },
            ...(code !== 'reward' ? [{ x: alphaTrue, label: 'true', color: 'var(--c-pitfall)' }] : []),
          ]}
          title="Fit of the prediction-error regressor"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>expected value V</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>prediction error δ = r − V</span>
        <span style={{ ['--sw' as string]: 'var(--c-choose)' }}>reward (dots at +1) or none (−1)</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="The voxel encodes"
          options={[
            { value: 'pe', label: 'Prediction error' },
            { value: 'reward', label: 'Reward only' },
            { value: 'value', label: 'Expected value at the cue' },
          ]}
          value={code}
          onChange={setCode}
        />
        <Slider label="True learning rate" min={0.05} max={1} step={0.05} value={alphaTrue} onChange={setAlphaTrue} />
        <Slider label="Learning rate in the analysis model" min={0.05} max={1} step={0.025} value={alphaModel} onChange={setAlphaModel} />
      </div>
      <div className="demo-readout">
        <span>
          t of the PE regressor <b>{fmt(tPE, 2)}</b>
        </span>
        <span>
          best-fitting learning rate <b>{fmt(best, 2)}</b>
        </span>
        <span>
          t of a reward-only regressor <b>{fmt(tReward, 2)}</b>
        </span>
        <span>
          correlation of PE and reward regressors <b>{fmt(corr(centre(model.pe), centre(task.reward)), 2)}</b>
        </span>
        <span>
          PE split into reward and value: t(reward) <b>{fmt(decomp.r, 2)}</b>, t(value) <b>{fmt(decomp.v, 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        80 conditioning trials: a cue, then 3–6 s later a reward (probability 0.8, reversing to 0.2 after trial 40). The analysis model has
        cue and outcome regressors plus the outcome regressor modulated by the mean-centred prediction error. t values are expected values
        for unit noise (the noise-free fit divided by the standard error), so they change smoothly; amplitudes are illustrative.
      </p>
    </div>
  );
}
