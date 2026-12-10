/** Trials per participant vs number of participants: power of a group analysis with trial and subject variability. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider } from '../ui';
import { tTestPower } from '../../../lib/fmri/stats';

const TRIALS = [5, 10, 15, 20, 30, 40, 50, 60, 80, 100, 120, 150, 200];
const SUBJECTS = [8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100];

export default function ScanTimeDemo() {
  const [effect, setEffect] = useState(0.5);
  const [ratio, setRatio] = useState(5);
  const [n, setN] = useState(30);
  const [trials, setTrials] = useState(40);
  const [soa, setSoa] = useState(5);
  const [alpha, setAlpha] = useState<'0.05' | '0.001'>('0.05');
  const a = Number(alpha);

  // In units of the between-subject SD: subject estimates vary with variance 1 + ratio² / trials.
  const power = (nSub: number, nTr: number) => tTestPower(effect / Math.sqrt((1 + (ratio * ratio) / nTr) / nSub), nSub - 1, a);
  const dEff = effect / Math.sqrt(1 + (ratio * ratio) / trials);

  const curves = useMemo(
    () => ({
      byTrials: TRIALS.map((t) => power(n, t)),
      byTrialsInf: TRIALS.map(() => tTestPower(effect * Math.sqrt(n), n - 1, a)),
      bySubjects: SUBJECTS.map((s) => power(s, trials)),
    }),
    [effect, ratio, n, trials, alpha],
  );
  const minutes = (trials * 2 * soa) / 60;
  const p = power(n, trials);

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          title={`Power vs trials per condition (${n} participants)`}
          x={TRIALS}
          series={[
            { y: curves.byTrialsInf, color: 'var(--text-muted)', dashed: true },
            { y: curves.byTrials, color: 'var(--accent)' },
          ]}
          dots={[{ x: trials, y: p, color: 'var(--accent)' }]}
          xLabel="Trials per condition"
          yLabel="Power"
          yDomain={[0, 1]}
          width={400}
          height={230}
        />
        <LinePlot
          title={`Power vs participants (${trials} trials per condition)`}
          x={SUBJECTS}
          series={[{ y: curves.bySubjects, color: 'var(--c-classic)' }]}
          dots={[{ x: n, y: p, color: 'var(--c-classic)' }]}
          xLabel="Participants"
          yLabel="Power"
          yDomain={[0, 1]}
          width={400}
          height={230}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>ceiling with infinitely many trials (set by between-subject variability)</span>
      </div>
      <div className="demo-controls">
        <Slider label="Participants" min={8} max={100} step={1} value={n} onChange={setN} />
        <Slider label="Trials per condition" min={5} max={200} step={5} value={trials} onChange={setTrials} />
        <Slider label="True effect (in between-subject SDs)" min={0.2} max={1.5} step={0.05} value={effect} onChange={setEffect} />
        <Slider label="Trial-to-trial SD (relative to between-subject SD)" min={1} max={20} step={0.5} value={ratio} onChange={setRatio} />
        <Slider label="Time per trial (SOA)" unit="s" min={2} max={16} step={0.5} value={soa} onChange={setSoa} />
        <Segmented label="Threshold (two-sided)" options={[{ value: '0.05', label: 'p < 0.05 (one ROI)' }, { value: '0.001', label: 'p < 0.001' }]} value={alpha} onChange={setAlpha} />
      </div>
      <div className="demo-readout">
        <span>
          power <b>{Math.round(100 * p)} %</b>
        </span>
        <span>
          observed effect size (Cohen's d) <b>{dEff.toFixed(2)}</b>
        </span>
        <span>
          task time per participant (2 conditions) <b>{minutes.toFixed(0)} min</b>
        </span>
        <span>
          total <b>{((minutes * n) / 60).toFixed(1)} h</b>
        </span>
      </div>
      <p className="demo-note">
        A one-sample group test of a condition difference: each participant's estimate is their true effect plus trial noise averaged
        over their trials, so its variance is σ²<sub>between</sub> + σ²<sub>trial</sub> / trials, where σ<sub>trial</sub> is the trial-to-trial SD of the condition difference. Power uses an approximation to the
        noncentral t distribution. The values are illustrative: estimate the two variances from pilot or published data for a real
        study.
      </p>
    </div>
  );
}
