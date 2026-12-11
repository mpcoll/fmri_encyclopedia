/** Arena: four single-trial estimators on the same simulated rapid event-related data. */
import { useMemo, useState } from 'react';
import { Slider, fmt } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import { scoreTrials, simulateTrials, type TrialEstimator } from '../../../lib/fmri/analysis-mvpa';

const CARDS: { id: TrialEstimator; title: string; desc: string; color: string }[] = [
  { id: 'lsa', title: 'LSA', desc: 'Least squares all: one regressor per trial in a single model.', color: 'var(--c-pitfall)' },
  { id: 'lss', title: 'LSS', desc: 'Least squares separate: one model per trial, with that trial and all other trials.', color: 'var(--accent)' },
  { id: 'lss2', title: 'LSS by condition', desc: 'As LSS, but the other trials are split into one regressor per condition.', color: 'var(--c-math)' },
  { id: 'ridge', title: 'LSA + ridge', desc: 'LSA with a ridge penalty chosen by generalized cross-validation, as in GLMsingle.', color: 'var(--c-decide)' },
];
const SEEDS = [11, 12, 13];

export default function SingleTrialArenaDemo() {
  const [soa, setSoa] = useState(3);
  const [trialVar, setTrialVar] = useState(0.5);
  const [noise, setNoise] = useState(0.8);

  const rows = useMemo(() => {
    const sims = SEEDS.map((seed) => simulateTrials({ soa, jitter: soa / 2, trialVar, noise, pattern: 0.5, seed }));
    return CARDS.map((c) => {
      const s = sims.map((sim) => scoreTrials(sim, c.id));
      const m = (f: (x: (typeof s)[number]) => number) => s.reduce((a, x) => a + f(x), 0) / s.length;
      return { ...c, r: m((x) => x.r), rmse: m((x) => x.rmse), nb: m((x) => x.neighbour), dec: m((x) => x.decoding) };
    });
  }, [soa, trialVar, noise]);
  const best = (k: 'r' | 'dec') => Math.max(...rows.map((r) => r[k]));
  const maxRmse = Math.max(...rows.map((r) => r.rmse));

  return (
    <div>
      <div className="arena-grid">
        {rows.map((r) => (
          <div key={r.id} className="arena-card">
            <h4>{r.title}</h4>
            <p className="demo-note" style={{ marginTop: 0 }}>{r.desc}</p>
            <div className="demo-readout" style={{ display: 'block' }}>
              <div>
                r with true trial responses <b>{fmt(r.r, 2)}</b> {r.r === best('r') ? '★' : ''}
              </div>
              <ArenaBar value={r.r} max={1} color={r.color} />
              <div>
                estimation error (RMSE) <b>{fmt(r.rmse, 2)}</b>
              </div>
              <ArenaBar value={r.rmse} max={maxRmse} color={r.color} />
              <div>
                error correlation, neighbouring trials <b>{fmt(r.nb, 2)}</b>
              </div>
              <ArenaBar value={Math.abs(r.nb)} max={1} color={r.color} />
              <div>
                decoding accuracy <b>{Math.round(100 * r.dec)} %</b> {r.dec === best('dec') ? '★' : ''}
              </div>
              <ArenaBar value={r.dec - 0.5} max={0.5} color={r.color} />
            </div>
          </div>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Mean time between trials (SOA)" unit="s" min={2} max={10} step={1} value={soa} onChange={setSoa} />
        <Slider label="Trial-to-trial variability" min={0} max={3} step={0.25} value={trialVar} onChange={setTrialVar} format={(x) => x.toFixed(2)} />
        <Slider label="Scan noise" min={0.2} max={2} step={0.1} value={noise} onChange={setNoise} format={(x) => x.toFixed(1)} />
      </div>
      <div className="demo-readout">
        <span>
          variability-to-noise ratio <b>{fmt(trialVar / noise, 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        Same simulation as on the single-trial page (four runs of 24 trials, two conditions, 40 voxels, TR 1 s), averaged over three data
        sets. The error-correlation bar shows its magnitude: negative for LSA and ridge (estimates of neighbouring trials trade off),
        positive for LSS (neighbouring estimates share the same data). Decoding uses a correlation classifier, leaving one run out (chance
        50 %). ★ marks the best estimator on that criterion.
      </p>
    </div>
  );
}
