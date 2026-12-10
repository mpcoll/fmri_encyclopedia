/** Voxel-wise encoding models: ridge regression on 40 correlated features, λ chosen by cross-validation, tested on new stimuli and used for identification. */
import { useMemo, useState } from 'react';
import { LinePlot, Slider, fmt } from '../ui';
import { ENC_P, LAMBDAS, encodingSim, identification } from '../../../lib/fmri/analysis-rep';

const LOGL = LAMBDAS.map((l) => Math.log10(l));
const N_TEST = 60;

export default function EncodingDemo() {
  const [nTrain, setNTrain] = useState(60);
  const [noise, setNoise] = useState(1);
  const [li, setLi] = useState(8);
  const sim = useMemo(() => encodingSim({ nTrain, noise, nTest: N_TEST }), [nTrain, noise]);
  const idAcc = useMemo(() => identification(sim.Xte, sim.Yte, sim.weights[li]), [sim, li]);
  const idBest = useMemo(() => identification(sim.Xte, sim.Yte, sim.weights[sim.best]), [sim]);
  const vox = 3;
  const feat = Array.from({ length: ENC_P }, (_, p) => p + 1);

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          x={LOGL}
          xLabel="log₁₀ λ (ridge penalty)"
          yLabel="Median prediction r"
          yDomain={[0, 1]}
          height={230}
          series={[
            { y: sim.train, color: 'var(--text-muted)', label: 'training' },
            { y: sim.cv, color: 'var(--c-decide)', label: 'cross-validation' },
            { y: sim.test, color: 'var(--accent)', label: 'test' },
            { y: LOGL.map(() => sim.ceiling), color: 'var(--c-math)', dashed: true, label: 'noise ceiling' },
          ]}
          vlines={[
            { x: LOGL[li], label: 'λ shown' },
            { x: LOGL[sim.best], label: 'CV choice', color: 'var(--c-decide)' },
          ]}
          title="Prediction accuracy across the ridge penalty"
        />
        <LinePlot
          x={feat}
          xLabel="Feature"
          yLabel="Weight"
          height={230}
          series={[
            { y: sim.trueW[vox], color: 'var(--c-math)', dashed: true, label: 'true tuning' },
            { y: sim.weights[li][vox], color: 'var(--accent)', label: 'estimate' },
          ]}
          title="One voxel's tuning: true and estimated"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>training data</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>cross-validation within training</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>new test stimuli</span>
        <span style={{ ['--sw' as string]: 'var(--c-math)' }}>noise ceiling / true tuning</span>
      </div>
      <div className="demo-controls">
        <Slider label="Training stimuli" min={20} max={300} step={10} value={nTrain} onChange={setNTrain} />
        <Slider label="Noise (relative to signal)" min={0.5} max={3} step={0.25} value={noise} onChange={setNoise} />
        <Slider label="Ridge penalty λ" min={0} max={LAMBDAS.length - 1} step={1} value={li} onChange={setLi} format={(i) => (LAMBDAS[i] < 1 ? fmt(LAMBDAS[i], 2) : String(Math.round(LAMBDAS[i])))} />
      </div>
      <div className="demo-readout">
        <span>
          training r <b>{fmt(sim.train[li], 2)}</b>
        </span>
        <span>
          test r <b>{fmt(sim.test[li], 2)}</b>
        </span>
        <span>
          test r at the cross-validated λ <b>{fmt(sim.test[sim.best], 2)}</b>
        </span>
        <span>
          noise ceiling <b>{fmt(sim.ceiling, 2)}</b>
        </span>
        <span>
          identification of {N_TEST} new stimuli <b>{Math.round(100 * idAcc)} %</b> (cross-validated λ {Math.round(100 * idBest)} %, chance{' '}
          {fmt(100 / N_TEST, 1)} %)
        </span>
      </div>
      <p className="demo-note">
        Fifty voxels, each tuned smoothly to a range of 40 stimulus features that are themselves correlated (as features of natural images
        or words are). Weights are fitted by ridge regression on the training stimuli; the penalty is chosen by 5-fold cross-validation
        within the training set, then the model predicts responses to {N_TEST} new stimuli. The noise ceiling is how well the true model
        predicts the noisy test data. Identification picks, for each measured test pattern, the stimulus whose predicted pattern
        correlates best with it. One response per stimulus, as if trial estimates had already been obtained; real models also include
        hemodynamic delays.
      </p>
    </div>
  );
}
