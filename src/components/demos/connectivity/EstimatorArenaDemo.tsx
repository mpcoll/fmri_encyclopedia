/**
 * Arena of connectivity estimators: on a simulation with known direct links (detection and indirect leakage,
 * for a chosen scan length and noise) and on 155 real ds000228 runs (split-half reliability, fingerprinting,
 * and cross-validated prediction of group and age).
 */
import { useState } from 'react';
import { Slider, fmt } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import { useRealGroup } from '../preproc/RealGroupParts';
import { useSteps } from './NetParts';
import { T_STEPS, simScoreSteps } from './FcEstimatorsDemo';
import { realEstimatorSteps, type RealEstimatorId } from './estimatorSteps';
import type { EstimatorId } from '../../../lib/fmri/conn-net';

type CardId = EstimatorId | 'tangent';
const CARDS: {
  id: CardId;
  title: string;
  color: string;
  sim: boolean;
  real: boolean;
}[] = [
  {
    id: 'pearson',
    title: 'Pearson correlation',
    color: 'var(--c-math)',
    sim: true,
    real: true,
  },
  {
    id: 'partial',
    title: 'Partial correlation (sample)',
    color: 'var(--c-pitfall)',
    sim: true,
    real: true,
  },
  {
    id: 'lw',
    title: 'Partial correlation (Ledoit–Wolf)',
    color: 'var(--accent)',
    sim: true,
    real: true,
  },
  {
    id: 'glasso',
    title: 'Graphical lasso (λ = 0.1)',
    color: 'var(--c-decide)',
    sim: true,
    real: false,
  },
  {
    id: 'tangent',
    title: 'Tangent space (Ledoit–Wolf)',
    color: 'var(--c-choose)',
    sim: false,
    real: true,
  },
];

export default function EstimatorArenaDemo() {
  const [ti, setTi] = useState(T_STEPS.indexOf(150));
  const [noise, setNoise] = useState(0.5);
  const T = T_STEPS[ti];
  const { value: sim } = useSteps(`fcsim|${T}|${noise}|0.1`, () => simScoreSteps(T, noise, 0.1));
  const { group, error } = useRealGroup();
  const { value: real, progress } = useSteps(group ? 'realEstimators' : null, () => realEstimatorSteps(group!));
  const realNote = error ? 'could not load the real data' : `computing on 155 real runs… ${Math.round(100 * progress)} %`;

  return (
    <div>
      <div className="demo-controls">
        <Slider
          label="Simulated scan length"
          value={ti}
          min={0}
          max={T_STEPS.length - 1}
          format={(i) => `${T_STEPS[i]} volumes`}
          onChange={setTi}
        />
        <Slider
          label="Simulated measurement noise"
          value={noise}
          min={0}
          max={1.5}
          step={0.1}
          format={(v) => fmt(v, 1)}
          onChange={setNoise}
        />
      </div>
      <div className="arena-grid">
        {CARDS.map((c) => {
          const s = c.sim ? sim?.[c.id as EstimatorId] : undefined;
          const r = c.real ? real?.results[c.id as RealEstimatorId] : undefined;
          return (
            <div className="arena-card" key={c.id}>
              <h4>{c.title}</h4>
              <div className="demo-readout" style={{ display: 'block' }}>
                <div className="demo-sub">Simulation ({T} volumes, 10 scans)</div>
                {!c.sim ? (
                  <div style={{ color: 'var(--text-muted)' }}>– a group-level embedding: there is no single-scan truth to score</div>
                ) : !s ? (
                  <div style={{ color: 'var(--text-muted)' }}>computing…</div>
                ) : !Number.isFinite(s.mean.auc) ? (
                  <div>undefined (fewer volumes than regions)</div>
                ) : (
                  <>
                    <div>
                      finds direct links (AUC) <b>{fmt(s.mean.auc, 2)}</b>
                    </div>
                    <ArenaBar value={Math.max(0, s.mean.auc - 0.5)} max={0.5} color={c.color} />
                    <div>
                      indirect ÷ direct strength <b>{fmt(s.mean.leakage, 2)}</b>
                    </div>
                    <ArenaBar value={s.mean.leakage} max={0.8} color="var(--c-pitfall)" />
                    {s.nUndefined > 0 && <div>undefined in {s.nUndefined} of 10 scans</div>}
                  </>
                )}
                <div className="demo-sub" style={{ marginTop: 8 }}>
                  Real data (155 runs, 40 regions)
                </div>
                {!c.real ? (
                  <div style={{ color: 'var(--text-muted)' }}>– not run here: 465 graphical-lasso fits are too slow for a browser</div>
                ) : !r ? (
                  <div style={{ color: 'var(--text-muted)' }}>{realNote}</div>
                ) : (
                  <>
                    <div>
                      split-half reliability <b>{fmt(r.reliability, 2)}</b>
                    </div>
                    <ArenaBar value={r.reliability} max={1} color={c.color} />
                    <div>
                      fingerprint (self − others) <b>{fmt(100 * r.identifiability, 2)}</b>
                    </div>
                    <ArenaBar value={r.identifiability} max={0.6} color={c.color} />
                    <div>
                      child vs adult, balanced accuracy <b>{fmt(r.balancedAccuracy, 2)}</b>
                    </div>
                    <ArenaBar value={Math.max(0, r.balancedAccuracy - 0.5)} max={0.5} color={c.color} />
                    <div>
                      age of children 3–12, r <b>{fmt(r.childAgeR, 2)}</b>
                    </div>
                    <ArenaBar value={Math.max(0, r.childAgeR)} max={1} color={c.color} />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="demo-note">
        Simulation: 20 regions with 23 known direct links. AUC is how well |value| ranks direct links above all other pairs; indirect ÷
        direct is the mean |value| of pairs two links apart (no direct connection) relative to that of direct links. Real data: ds000228
        after 24 motion parameters, WM and CSF signals and drift terms; participants watched a film. Split-half reliability correlates each
        participant&apos;s edges from the two halves of the run (84 volumes each); fingerprint is the mean same-participant minus
        different-participant correlation (× 100). Prediction is 10-fold kernel ridge on all edges, mean of 5 repeats.
      </p>
    </div>
  );
}
