/** Mixed block/event-related design: can sustained and transient responses be told apart? */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import type { Ev } from '../../../lib/fmri/designs';
import { ar1Noise, constant, corr, cosineDrift, gram, invert, ols, regressor, rng, type Column } from '../../../lib/fmri/glm';

const TR = 2;
const DUR = 600; // two 5-minute runs' worth, concatenated
const N = DUR / TR;
const N_SIM = 300;
type Timing = 'fixed2' | 'fixed4' | 'jitter';

function design(timing: Timing, seed: number) {
  const { rand } = rng(seed);
  const blocks: Ev[] = [];
  const events: Ev[] = [];
  for (let t = 10; t < DUR - 40; t += 50) {
    blocks.push({ onset: t, duration: 30, cond: 0 });
    let u = t;
    while (u < t + 29) {
      events.push({ onset: u, duration: 1, cond: 0 });
      u += timing === 'fixed2' ? 2 : timing === 'fixed4' ? 4 : Math.min(10, 2 - 2 * Math.log(1 - rand()));
    }
  }
  return { blocks, events };
}

export default function MixedDesignDemo() {
  const [timing, setTiming] = useState<Timing>('jitter');
  const [sus, setSus] = useState(0.5);
  const [trans, setTrans] = useState(0.5);
  const [noise, setNoise] = useState(0.5);

  const model = useMemo(() => {
    const { blocks, events } = design(timing, 7);
    const xs = regressor(blocks, TR, N);
    const xt = regressor(events, TR, N);
    // The transient regressor is scaled ×5 in the simulation so that both effects have comparable sizes.
    const X: Column[] = [xs, xt, ...cosineDrift(N, TR), constant(N)];
    const inv = invert(gram(X));
    return { blocks, events, xs, xt, X, inv, r: corr(xs, xt) };
  }, [timing]);

  const sims = useMemo(() => {
    if (!model.inv) return null;
    const { randn } = rng(11);
    const bs: number[] = [];
    const bt: number[] = [];
    let example: number[] = [];
    for (let k = 0; k < N_SIM; k++) {
      const e = ar1Noise(N, 0.3, noise, randn);
      const y = Array.from(model.xs, (v, i) => sus * v + trans * 5 * model.xt[i] + e[i]);
      const f = ols(model.X, y, model.inv);
      bs.push(f.beta[0]);
      bt.push(f.beta[1] / 5);
      if (k === 0) example = y;
    }
    const stats = (a: number[]) => {
      const m = a.reduce((s, v) => s + v, 0) / a.length;
      const sd = Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
      return { m, sd };
    };
    return { s: stats(bs), t: stats(bt), example };
  }, [model, sus, trans, noise]);

  const show = 160 / TR;
  const t = Array.from({ length: show }, (_, i) => i * TR);
  const vif = 1 / (1 - model.r ** 2);
  return (
    <div>
      <LinePlot
        title="Sustained and transient regressors, and one simulated voxel"
        x={t}
        series={[
          ...(sims ? [{ y: sims.example.slice(0, show), color: 'var(--text-muted)' }] : []),
          { y: Array.from(model.xs.subarray(0, show)), color: 'var(--c-classic)', dashed: true },
          { y: Array.from(model.xt.subarray(0, show), (v) => 5 * v), color: 'var(--accent)' },
        ]}
        spans={model.events.filter((e) => e.onset < 160).map((e) => ({ x0: e.onset, x1: e.onset + 1, color: 'var(--c-math)' }))}
        xLabel="Time (s)"
        yLabel="Signal (a.u.)"
        height={230}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>sustained (block) regressor</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>transient (trial) regressor</span>
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>simulated data</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="Trial timing within blocks"
          options={[
            { value: 'fixed2', label: 'Every 2 s' },
            { value: 'fixed4', label: 'Every 4 s' },
            { value: 'jitter', label: 'Jittered (2–10 s)' },
          ]}
          value={timing}
          onChange={setTiming}
        />
        <Slider label="True sustained amplitude" min={0} max={1} step={0.05} value={sus} onChange={setSus} />
        <Slider label="True transient amplitude" min={0} max={1} step={0.05} value={trans} onChange={setTrans} />
        <Slider label="Noise SD" min={0.1} max={1.5} step={0.05} value={noise} onChange={setNoise} />
      </div>
      <div className="demo-readout">
        <span>
          correlation between regressors <b>{fmt(model.r, 2)}</b>
        </span>
        <span>
          variance inflation <b>×{fmt(vif, 2)}</b>
        </span>
      </div>
      {sims ? (
        <div className="demo-readout">
          <span>
            sustained estimate <b>{sims.s.m.toFixed(2)} ± {sims.s.sd.toFixed(2)}</b> (true {sus.toFixed(2)})
          </span>
          <span>
            transient estimate <b>{sims.t.m.toFixed(2)} ± {sims.t.sd.toFixed(2)}</b> (true {trans.toFixed(2)})
          </span>
        </div>
      ) : (
        <div className="demo-readout"><span>The two regressors cannot be separated with this timing.</span></div>
      )}
      <p className="demo-note">
        Ten 30-s task blocks separated by 20 s of rest (TR 2 s), AR(1) noise, {N_SIM} simulated voxels; estimates are mean ± SD. Both
        effects stay unbiased, but the more the regressors overlap, the more each estimate varies.
      </p>
    </div>
  );
}
