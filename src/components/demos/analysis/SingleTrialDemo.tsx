/** Single-trial estimates in a rapid event-related design: LSA, LSS and ridge-regularized LSA against the true trial responses. */
import { useMemo, useState } from 'react';
import { LinePlot, Slider, fmt } from '../ui';
import { scoreTrials, simulateTrials, type TrialEstimator, type TrialScores } from '../../../lib/fmri/analysis-mvpa';

const METHODS: { id: TrialEstimator; label: string; color: string }[] = [
  { id: 'lsa', label: 'LSA (one regressor per trial)', color: 'var(--c-pitfall)' },
  { id: 'lss', label: 'LSS (trial + all others)', color: 'var(--accent)' },
  { id: 'ridge', label: 'LSA with ridge (GLMsingle-style)', color: 'var(--c-decide)' },
];
const SEEDS = [3, 4, 5];

export default function SingleTrialDemo() {
  const [soa, setSoa] = useState(3);
  const [trialVar, setTrialVar] = useState(0.5);
  const [noise, setNoise] = useState(0.8);

  const res = useMemo(() => {
    const sims = SEEDS.map((seed) => simulateTrials({ soa, jitter: soa / 2, trialVar, noise, pattern: 0.5, seed }));
    const scores = METHODS.map((m) => sims.map((s) => scoreTrials(s, m.id)));
    const avg = (k: keyof Omit<TrialScores, 'est'>, j: number) => scores[j].reduce((a, s) => a + s[k], 0) / SEEDS.length;
    return {
      sim: sims[0],
      est: scores.map((s) => s[0].est),
      coll: sims.reduce((a, s) => a + s.neighbourCollinearity, 0) / SEEDS.length,
      table: METHODS.map((_, j) => ({ r: avg('r', j), nb: avg('neighbour', j), dec: avg('decoding', j), rmse: avg('rmse', j) })),
    };
  }, [soa, trialVar, noise]);

  const run = res.sim.runs[0];
  const v = 0;
  const tMax = Math.min(run.nScans, 110);
  const time = Array.from({ length: tMax }, (_, i) => i * res.sim.tr);
  const signal = time.map((_, i) => run.regs.reduce((s, g, k) => s + run.truth[k][v] * g[i], 0));
  const data = time.map((_, i) => run.y[v][i]);
  const trials = run.truth.map((_, k) => k + 1);
  const yAll = [...run.truth.map((t) => t[v]), ...res.est.flatMap((e) => e[0].map((r) => r[v]))].filter(Number.isFinite);
  const lo = Math.max(-6, Math.min(...yAll));
  const hi = Math.min(8, Math.max(...yAll));

  return (
    <div>
      <LinePlot
        x={time}
        series={[
          { y: data, color: 'var(--text-muted)' },
          { y: signal, color: 'var(--text)' },
        ]}
        vlines={run.onsets.filter((o) => o < tMax * res.sim.tr).map((o, k) => ({ x: o, color: run.cond[k] ? 'var(--c-math)' : 'var(--c-choose)' }))}
        xLabel="Time (s)"
        yLabel="Signal"
        height={190}
        title="One voxel, first run: data (grey) and true response (black); dashed lines are trial onsets"
      />
      <LinePlot
        x={trials}
        series={[{ y: run.truth.map((t) => t[v]), color: 'var(--text)', dashed: true }, ...METHODS.map((m, j) => ({ y: res.est[j][0].map((r) => r[v]), color: m.color }))]}
        dots={run.truth.map((t, k) => ({ x: k + 1, y: t[v], color: 'var(--text)' }))}
        yDomain={[lo, hi]}
        xLabel="Trial"
        yLabel="Response amplitude"
        height={220}
        title="True trial responses (black) and their estimates, same voxel and run"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text)' }}>true response</span>
        {METHODS.map((m) => (
          <span key={m.id} style={{ ['--sw' as string]: m.color }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Mean time between trials (SOA)" unit="s" min={2} max={10} step={1} value={soa} onChange={setSoa} />
        <Slider label="Trial-to-trial variability" min={0} max={3} step={0.25} value={trialVar} onChange={setTrialVar} format={(x) => x.toFixed(2)} />
        <Slider label="Scan noise" min={0.2} max={2} step={0.1} value={noise} onChange={setNoise} format={(x) => x.toFixed(1)} />
      </div>
      <div className="demo-readout">
        <span>
          correlation between neighbouring trial regressors <b>{fmt(res.coll, 2)}</b>
        </span>
      </div>
      {METHODS.map((m, j) => (
        <div className="demo-readout" key={m.id}>
          <span style={{ color: m.color, fontWeight: 600 }}>{m.id === 'ridge' ? 'ridge' : m.id.toUpperCase()}</span>
          <span>
            r with true responses <b>{fmt(res.table[j].r, 2)}</b>
          </span>
          <span>
            error correlation, neighbouring trials <b>{fmt(res.table[j].nb, 2)}</b>
          </span>
          <span>
            decoding accuracy <b>{Math.round(100 * res.table[j].dec)} %</b>
          </span>
        </div>
      ))}
      <p className="demo-note">
        Four runs of 24 one-second trials of two conditions in random order, jittered by ±25 % of the SOA, TR 1 s, 40 voxels. Each
        voxel&apos;s true response to a trial is its condition&apos;s response (1 ± a pattern) plus trial-to-trial variability; scan noise
        is autocorrelated. Response units are the peak of a single-trial response. The correlation with the true responses is computed
        within voxels across trials; decoding classifies the condition from the estimated trial patterns, leaving one run out. Readouts
        average three simulated data sets.
      </p>
    </div>
  );
}
