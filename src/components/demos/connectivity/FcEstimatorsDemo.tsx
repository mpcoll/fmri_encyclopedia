/**
 * Connectivity estimators on a simulated network with known direct connections: Pearson correlation, sample
 * partial correlation, Ledoit–Wolf partial correlation and the graphical lasso, as the scan length and the
 * measurement noise change. Scores are averaged over ten simulated scans.
 */
import { useMemo, useState } from 'react';
import { Slider, fmt } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import { MatrixView, useSteps, type Steps } from './NetParts';
import {
  estimate,
  precisionToPartial,
  scoreAgainstTruth,
  simNetwork,
  simSeries,
  type EstimatorId,
  type TruthScore,
} from '../../../lib/fmri/conn-net';

const NET = simNetwork();
const TRUTH = precisionToPartial(NET.precision);
export const T_STEPS = [15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 500, 1000];
const IDS: EstimatorId[] = ['pearson', 'partial', 'lw', 'glasso'];
const SHORT: Record<EstimatorId, string> = {
  pearson: 'Pearson r',
  partial: 'Partial (sample)',
  lw: 'Partial (Ledoit–Wolf)',
  glasso: 'Graphical lasso',
};
const COLORS: Record<EstimatorId, string> = {
  pearson: 'var(--c-math)',
  partial: 'var(--c-pitfall)',
  lw: 'var(--accent)',
  glasso: 'var(--c-decide)',
};
const N_SEEDS = 10;

export type Scores = Record<EstimatorId, { mean: TruthScore; nUndefined: number }>;

/** Scores of the four estimators averaged over simulated scans (sample partial correlation is skipped when undefined). */
export function* simScoreSteps(T: number, noise: number, lambda: number, nSeeds = N_SEEDS): Steps<Scores> {
  const acc = Object.fromEntries(IDS.map((id) => [id, { s: { auc: 0, aucIndirect: 0, leakage: 0 }, n: 0, nLeak: 0, bad: 0 }])) as Record<
    EstimatorId,
    { s: TruthScore; n: number; nLeak: number; bad: number }
  >;
  for (let seed = 1; seed <= nSeeds; seed++) {
    const X = simSeries(NET, T, noise, 100 + seed);
    for (const id of IDS) {
      const M = estimate(X, id, lambda);
      if (!M) {
        acc[id].bad++;
        continue;
      }
      const s = scoreAgainstTruth(NET, M);
      acc[id].s.auc += s.auc;
      acc[id].s.aucIndirect += s.aucIndirect;
      // An estimate shrunk all the way to a diagonal matrix has no direct strength to compare with.
      if (Number.isFinite(s.leakage)) {
        acc[id].s.leakage += s.leakage;
        acc[id].nLeak++;
      }
      acc[id].n++;
    }
    yield seed / nSeeds;
  }
  return Object.fromEntries(
    IDS.map((id) => {
      const a = acc[id];
      const k = Math.max(1, a.n);
      return [
        id,
        {
          mean: a.n
            ? {
                auc: a.s.auc / k,
                aucIndirect: a.s.aucIndirect / k,
                leakage: a.nLeak ? a.s.leakage / a.nLeak : NaN,
              }
            : { auc: NaN, aucIndirect: NaN, leakage: NaN },
          nUndefined: a.bad,
        },
      ];
    }),
  ) as Scores;
}

export default function FcEstimatorsDemo() {
  const [ti, setTi] = useState(T_STEPS.indexOf(150));
  const [noise, setNoise] = useState(0.5);
  const [lambda, setLambda] = useState(0.1);
  const T = T_STEPS[ti];
  const X = useMemo(() => simSeries(NET, T, noise, 101), [T, noise]);
  const mats = useMemo(
    () => Object.fromEntries(IDS.map((id) => [id, estimate(X, id, lambda)])) as Record<EstimatorId, number[][] | null>,
    [X, lambda],
  );
  const { value: scores, progress } = useSteps(`fcsim|${T}|${noise}|${lambda}`, () => simScoreSteps(T, noise, lambda));
  const nz = mats.glasso ? mats.glasso.flatMap((r, i) => r.filter((v, j) => j > i && Math.abs(v) > 1e-3)).length : 0;

  return (
    <div>
      <div className="demo-controls">
        <Slider label="Scan length" value={ti} min={0} max={T_STEPS.length - 1} format={(i) => `${T_STEPS[i]} volumes`} onChange={setTi} />
        <Slider
          label="Measurement noise (SD, relative to signal)"
          value={noise}
          min={0}
          max={1.5}
          step={0.1}
          format={(v) => fmt(v, 1)}
          onChange={setNoise}
        />
        <Slider
          label="Graphical lasso penalty λ"
          value={lambda}
          min={0.02}
          max={0.4}
          step={0.02}
          format={(v) => v.toFixed(2)}
          onChange={setLambda}
        />
      </div>
      <div className="demo-row three">
        <MatrixView M={TRUTH} title="Truth: direct connections" note="partial r = 0.3 for each of 23 links" vmax={0.6} label="partial r" />
        <MatrixView M={mats.pearson!} title={SHORT.pearson} note="every pair that shares a path is correlated" vmax={0.6} label="r" />
        {mats.partial ? (
          <MatrixView M={mats.partial} title={SHORT.partial} note="inverse of the sample covariance" vmax={0.6} label="partial r" />
        ) : (
          <div className="demo-note" style={{ alignSelf: 'center', textAlign: 'center' }}>
            <b>{SHORT.partial}</b>
            <br />
            undefined: {T} volumes for 20 regions makes the sample covariance singular
          </div>
        )}
      </div>
      <div className="demo-row">
        <MatrixView M={mats.lw!} title={SHORT.lw} note="inverse of the shrunk covariance" vmax={0.6} label="partial r" />
        <MatrixView
          M={mats.glasso!}
          title={`${SHORT.glasso} (λ = ${lambda.toFixed(2)})`}
          note={`${nz} of 190 pairs non-zero`}
          vmax={0.6}
          label="partial r"
        />
      </div>
      <p className="demo-note">
        One simulated scan of 20 regions in four modules ({T} volumes, slow AR(1) fluctuations). Scores below are averaged over {N_SEEDS}{' '}
        simulated scans
        {scores ? '' : ` (computing ${Math.round(100 * progress)} %)`}.
      </p>
      <div className="arena-grid">
        {IDS.map((id) => {
          const s = scores?.[id];
          return (
            <div className="arena-card" key={id}>
              <h5>{SHORT[id]}</h5>
              {!s ? (
                <div style={{ color: 'var(--text-muted)' }}>computing…</div>
              ) : !Number.isFinite(s.mean.auc) ? (
                <div className="demo-readout" style={{ display: 'block' }}>
                  undefined in all {N_SEEDS} scans (fewer volumes than regions)
                </div>
              ) : (
                <div className="demo-readout" style={{ display: 'block' }}>
                  <div>
                    finds direct links (AUC) <b>{fmt(s.mean.auc, 2)}</b>
                  </div>
                  <ArenaBar value={Math.max(0, s.mean.auc - 0.5)} max={0.5} color={COLORS[id]} />
                  <div>
                    indirect ÷ direct strength <b>{fmt(s.mean.leakage, 2)}</b>
                  </div>
                  <ArenaBar value={s.mean.leakage} max={0.8} color="var(--c-pitfall)" />
                  {s.nUndefined > 0 && <div>undefined in {s.nUndefined} scans</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
