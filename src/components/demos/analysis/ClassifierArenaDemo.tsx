/** Arena: six classifiers on the same simulated participants, with a choice of signal, voxels, noise correlation and cross-validation scheme. */
import { useMemo, useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import { CLASSIFIERS, binomialThreshold, crossValidate, simulatePatterns, type ClassifierName, type SignalKind } from '../../../lib/fmri/analysis-mvpa';

const COLORS: Record<ClassifierName, string> = {
  correlation: 'var(--accent)',
  gnb: 'var(--c-choose)',
  lda: 'var(--c-decide)',
  svm: 'var(--c-math)',
  rbf: 'var(--c-pitfall)',
  knn: 'var(--text-muted)',
};
const NOTES: Record<ClassifierName, string> = {
  correlation: 'Assigns each pattern to the class whose mean pattern it correlates with best.',
  gnb: 'Treats voxels as independent, each with its own class means and variances.',
  lda: 'Linear discriminant with a Ledoit–Wolf shrinkage estimate of the noise covariance.',
  svm: 'Maximum-margin linear boundary (C = 1, standardized voxels).',
  rbf: 'Support vector machine with a Gaussian kernel: a curved boundary.',
  knn: 'Votes among the five nearest training patterns.',
};
const N_SUBJ = 10;
const N_RUNS = 8;
const TRIALS = 8;

export default function ClassifierArenaDemo() {
  const [signal, setSignal] = useState<Exclude<SignalKind, 'none'>>('distributed');
  const [strength, setStrength] = useState(0.3);
  const [nVox, setNVox] = useState(100);
  const [noiseCorr, setNoiseCorr] = useState(0);
  const [scheme, setScheme] = useState<'run' | 'kfold'>('run');
  const [order, setOrder] = useState<'random' | 'blocked'>('random');

  const rows = useMemo(() => {
    const common = { nRuns: N_RUNS, trialsPerRun: TRIALS, nVox, noiseCorr, order, trialAutocorr: 0.5, nInformative: 5 };
    const sets = Array.from({ length: N_SUBJ }, (_, i) => simulatePatterns({ ...common, signal, strength: signal === 'sparse' ? 3 * strength : strength, seed: 200 + i }));
    const nulls = Array.from({ length: N_SUBJ }, (_, i) => simulatePatterns({ ...common, signal: 'none', seed: 400 + i }));
    const n = N_RUNS * TRIALS;
    const thr = binomialThreshold(n);
    return CLASSIFIERS.map((c) => {
      const acc = sets.map((d) => crossValidate(d, c.id, scheme));
      const nul = nulls.map((d) => crossValidate(d, c.id, scheme));
      const a = acc.map((x) => x.accuracy);
      const m = a.reduce((p, v) => p + v, 0) / a.length;
      const sd = Math.sqrt(a.reduce((p, v) => p + (v - m) ** 2, 0) / (a.length - 1));
      return {
        ...c,
        mean: m,
        sd,
        sig: acc.filter((x) => x.correct >= thr).length / N_SUBJ,
        nullMean: nul.reduce((p, x) => p + x.accuracy, 0) / N_SUBJ,
        nullSig: nul.filter((x) => x.correct >= thr).length / N_SUBJ,
      };
    });
  }, [signal, strength, nVox, noiseCorr, scheme, order]);
  const best = Math.max(...rows.map((r) => r.mean));

  return (
    <div>
      <div className="arena-grid">
        {rows.map((r) => (
          <div key={r.id} className="arena-card">
            <h4>{r.label}</h4>
            <p className="demo-note" style={{ marginTop: 0 }}>{NOTES[r.id]}</p>
            <div className="demo-readout" style={{ display: 'block' }}>
              <div>
                mean accuracy <b>{Math.round(100 * r.mean)} %</b> {r.mean === best ? '★' : ''}
              </div>
              <ArenaBar value={r.mean - 0.5} max={0.5} color={COLORS[r.id]} />
              <div>
                SD across participants <b>{fmt(100 * r.sd, 2)} points</b>
              </div>
              <div>
                participants significant <b>{Math.round(100 * r.sig)} %</b>
              </div>
              <ArenaBar value={r.sig} max={1} color={COLORS[r.id]} />
              <div>
                no effect: mean <b>{Math.round(100 * r.nullMean)} %</b>, significant <b>{Math.round(100 * r.nullSig)} %</b>
              </div>
              <ArenaBar value={r.nullSig} max={1} color="var(--c-pitfall)" />
            </div>
          </div>
        ))}
      </div>
      <div className="demo-controls">
        <Segmented
          label="Where the information is"
          options={[
            { value: 'distributed', label: 'Weak, all voxels' },
            { value: 'sparse', label: 'Strong, 5 voxels' },
            { value: 'mean', label: 'Uniform shift' },
          ]}
          value={signal}
          onChange={setSignal}
        />
        <Segmented
          label="Cross-validation"
          options={[
            { value: 'run', label: 'Leave one run out' },
            { value: 'kfold', label: 'k-fold over trials' },
          ]}
          value={scheme}
          onChange={setScheme}
        />
        <Segmented
          label="Trial order within runs"
          options={[
            { value: 'random', label: 'Random' },
            { value: 'blocked', label: 'Blocked' },
          ]}
          value={order}
          onChange={setOrder}
        />
      </div>
      <div className="demo-controls">
        <Slider label="Effect strength" min={0} max={0.6} step={0.05} value={strength} onChange={setStrength} format={(x) => x.toFixed(2)} />
        <Slider label="Voxels" min={20} max={200} step={20} value={nVox} onChange={setNVox} />
        <Slider label="Noise correlation between voxels" min={0} max={0.8} step={0.1} value={noiseCorr} onChange={setNoiseCorr} format={(x) => x.toFixed(1)} />
      </div>
      <p className="demo-note">
        {N_SUBJ} simulated participants, each with {N_RUNS} runs of {TRIALS} trials (two conditions) and unit noise per voxel; the noise of
        consecutive trials within a run is correlated (r = 0.5), and the shared noise component loads positively on every voxel. Effect
        strength is the SD of each voxel&apos;s difference between conditions (weak, distributed), three times that in each of 5 voxels
        (sparse), or a uniform shift. &quot;Significant&quot; means above the one-sided binomial threshold (p &lt; .05) for {N_RUNS * TRIALS}{' '}
        trials; the last line repeats the analysis on {N_SUBJ} participants with no effect, where about 5 % should pass if trials were
        independent (with 10 participants, 0–20 % is within sampling variation).
      </p>
    </div>
  );
}
