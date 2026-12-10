/** Cross-validation and leakage: six ways to estimate decoding accuracy, run on many simulated data sets with and without a true effect. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { binomialThreshold, crossValidate, foldsFor, simulatePatterns, tunedAccuracy, type PatternData } from '../../../lib/fmri/analysis-mvpa';

type Scheme = 'loro' | 'kfold' | 'selAll' | 'selTrain' | 'tuneTest' | 'nested';
const SCHEMES: { value: Scheme; label: string; leaky: boolean; note: string }[] = [
  { value: 'loro', label: 'Leave a run out', leaky: false, note: 'Train on seven runs, test on the eighth, rotate.' },
  { value: 'kfold', label: 'k-fold on trials', leaky: true, note: 'Eight stratified folds that ignore runs: neighbouring trials of the same run end up in training and test sets.' },
  { value: 'selAll', label: 'Select on all data', leaky: true, note: 'The 25 voxels with the largest t between conditions are chosen using all trials, then leave-one-run-out.' },
  { value: 'selTrain', label: 'Select in folds', leaky: false, note: 'The same selection repeated inside each training set, never seeing the test run.' },
  { value: 'tuneTest', label: 'Tune on test', leaky: true, note: 'Try 10, 25, 50, 100 and 200 voxels and report the best leave-one-run-out accuracy.' },
  { value: 'nested', label: 'Nested', leaky: false, note: 'Choose the number of voxels by an inner leave-one-run-out loop on the training runs only.' },
];
const N_DATASETS = 30;
const KS = [10, 25, 50, 100, 200];
const BINS = Array.from({ length: 29 }, (_, i) => 0.25 + i * 0.025);

function accuracyFor(d: PatternData, s: Scheme): number {
  if (s === 'loro') return crossValidate(d, 'correlation', 'run').accuracy;
  if (s === 'kfold') return crossValidate(d, 'correlation', 'kfold').accuracy;
  if (s === 'selAll') return crossValidate(d, 'correlation', 'run', { select: { k: 25, where: 'all' } }).accuracy;
  if (s === 'selTrain') return crossValidate(d, 'correlation', 'run', { select: { k: 25, where: 'train' } }).accuracy;
  return tunedAccuracy(d, KS, s === 'tuneTest' ? 'test' : 'nested').accuracy;
}

function histogram(v: number[]): number[] {
  const h = BINS.map(() => 0);
  for (const a of v) {
    const i = Math.min(BINS.length - 1, Math.max(0, Math.round((a - BINS[0]) / 0.025)));
    h[i] += 100 / v.length;
  }
  return h;
}

function FoldDiagram(props: { data: PatternData; scheme: Scheme }) {
  const { data, scheme } = props;
  const folds = scheme === 'kfold' ? foldsFor(data, 'kfold') : data.run;
  const nF = 8;
  const n = data.y.length;
  const W = 640;
  const cw = (W - 70) / n;
  const rowH = 9;
  const all = scheme === 'selAll' || scheme === 'tuneTest';
  const rows = nF + (all ? 1 : 0);
  const H = 22 + rows * (rowH + 2) + 4;
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cross-validation folds">
      <text x={0} y={12} className="tick">
        condition
      </text>
      {data.y.map((c, i) => (
        <rect key={`c${i}`} x={70 + i * cw} y={4} width={cw - 0.6} height={rowH} fill={c ? 'var(--c-math)' : 'var(--c-choose)'} />
      ))}
      {Array.from({ length: nF }, (_, f) => (
        <g key={f}>
          <text x={0} y={22 + f * (rowH + 2) + rowH - 1} className="tick">
            fold {f + 1}
          </text>
          {folds.map((g, i) => (
            <rect key={i} x={70 + i * cw} y={20 + f * (rowH + 2)} width={cw - 0.6} height={rowH} fill={g === f ? 'var(--c-pitfall)' : 'var(--border)'} />
          ))}
        </g>
      ))}
      {all && (
        <g>
          <text x={0} y={22 + nF * (rowH + 2) + rowH - 1} className="tick">
            {scheme === 'selAll' ? 'selection' : 'tuning'}
          </text>
          <rect x={70} y={20 + nF * (rowH + 2)} width={n * cw - 0.6} height={rowH} fill="var(--c-decide)" />
        </g>
      )}
      {Array.from({ length: 7 }, (_, r) => (
        <line key={`r${r}`} x1={70 + (r + 1) * 10 * cw - 0.3} x2={70 + (r + 1) * 10 * cw - 0.3} y1={2} y2={H - 2} stroke="var(--text)" strokeWidth={0.8} />
      ))}
    </svg>
  );
}

export default function CrossValidationDemo() {
  const [scheme, setScheme] = useState<Scheme>('selAll');
  const [effect, setEffect] = useState(0);
  const [blocked, setBlocked] = useState<'random' | 'blocked'>('random');

  const sets = useMemo(
    () =>
      Array.from({ length: N_DATASETS }, (_, i) =>
        simulatePatterns({ nRuns: 8, trialsPerRun: 10, nVox: 200, signal: effect ? 'distributed' : 'none', strength: effect, order: blocked, trialAutocorr: 0.5, seed: 100 + i }),
      ),
    [effect, blocked],
  );
  const ref = useMemo(() => sets.map((d) => accuracyFor(d, 'loro')), [sets]);
  const acc = useMemo(() => (scheme === 'loro' ? ref : sets.map((d) => accuracyFor(d, scheme))), [sets, scheme, ref]);
  const n = 80;
  const thr = binomialThreshold(n) / n;
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const sig = (v: number[]) => (100 * v.filter((a) => a >= thr).length) / v.length;
  const sorted = [...acc].sort((a, b) => a - b);
  const info = SCHEMES.find((s) => s.value === scheme)!;

  return (
    <div>
      <Segmented label="How accuracy is estimated" options={SCHEMES.map((s) => ({ value: s.value, label: s.label }))} value={scheme} onChange={setScheme} />
      <p className="demo-note" style={{ marginTop: 4 }}>
        {info.leaky ? '⚠ ' : '✓ '}
        {info.note}
      </p>
      <FoldDiagram data={sets[0]} scheme={scheme} />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>test trials in each fold</span>
        <span style={{ ['--sw' as string]: 'var(--border)' }}>training trials</span>
        <span style={{ ['--sw' as string]: 'var(--c-choose)' }}>condition A</span>
        <span style={{ ['--sw' as string]: 'var(--c-math)' }}>condition B</span>
        {(scheme === 'selAll' || scheme === 'tuneTest') && <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>trials used to choose voxels</span>}
      </div>
      <LinePlot
        x={BINS.map((b) => 100 * b)}
        series={[
          { y: histogram(ref), color: 'var(--text-muted)', dashed: true },
          { y: histogram(acc), color: info.leaky ? 'var(--c-pitfall)' : 'var(--accent)' },
        ]}
        vlines={[
          { x: 50, label: 'chance' },
          { x: 100 * thr, label: 'p < .05', color: 'var(--c-pitfall)' },
        ]}
        xLabel="Cross-validated accuracy (%)"
        yLabel="% of data sets"
        height={220}
        title={`Accuracy in ${N_DATASETS} simulated data sets (dashed: leave one run out)`}
      />
      <div className="demo-controls">
        <Slider label="True effect (pattern strength)" min={0} max={0.3} step={0.05} value={effect} onChange={setEffect} format={(x) => (x ? x.toFixed(2) : 'none')} />
        <Segmented
          label="Trial order within runs"
          options={[
            { value: 'random', label: 'Random' },
            { value: 'blocked', label: 'Blocked (A…A B…B)' },
          ]}
          value={blocked}
          onChange={setBlocked}
        />
      </div>
      <div className="demo-readout">
        <span>
          mean accuracy <b>{fmt(100 * mean(acc), 3)} %</b>
        </span>
        <span>
          data sets &quot;significant&quot; <b>{Math.round(sig(acc))} %</b>
        </span>
        <span>
          middle 95 % of accuracies <b>{Math.round(100 * sorted[Math.floor(0.025 * sorted.length)])}–{Math.round(100 * sorted[Math.ceil(0.975 * sorted.length) - 1])} %</b>
        </span>
        <span>
          leave one run out: mean <b>{fmt(100 * mean(ref), 3)} %</b>, significant <b>{Math.round(sig(ref))} %</b>
        </span>
      </div>
      <p className="demo-note">
        Each data set has 8 runs of 10 trials (two conditions) and 200 voxels with unit noise; the noise of consecutive trials within a run
        is correlated (r = 0.5), as it is for closely spaced trials in fMRI. With an effect, each voxel&apos;s difference between conditions
        has the chosen SD. The classifier is the correlation classifier. &quot;Significant&quot; means at or above {Math.round(100 * thr)} %
        correct, the one-sided binomial threshold for p &lt; .05 with 80 trials. Without an effect about 5 % of data sets should pass it if trials
        were independent; they are not, which is why permutation tests are preferred.
      </p>
    </div>
  );
}
