/**
 * Beta-series correlation on simulated data: single-trial estimates (LSS or LSA) of a seed and a target, and
 * their correlation across the trials of each condition, with a tally over 40 simulated participants.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider } from '../ui';
import {
  DESIGN_LABELS,
  betaSeriesTest,
  scenarioDesign,
  simulateCoupling,
  type DesignKind,
  type TrialMethod,
} from '../../../lib/fmri/conn-task';
import { corr } from '../../../lib/fmri/glm';
import { COND_COLORS, GroupScatter, ProgressBar, pct, useChunked, Wide } from './TaskConnParts';

const N_SIM = 40;

export default function BetaSeriesDemo() {
  const [kind, setKind] = useState<DesignKind>('slow');
  const [method, setMethod] = useState<TrialMethod>('lss');
  const [dc, setDc] = useState(0.6);
  const [subj, setSubj] = useState(1);

  const d = scenarioDesign(kind);
  const run = useMemo(() => simulateCoupling(d, { dc, seed: 5000 + subj }), [d, dc, subj]);
  const res = useMemo(() => betaSeriesTest(run, method), [run, method]);
  const groups = useMemo(() => {
    const g = [0, 1].map(() => ({ x: [] as number[], y: [] as number[] }));
    d.events.forEach((e, i) => {
      g[e.cond].x.push(res.seedBetas[i]);
      g[e.cond].y.push(res.targetBetas[i]);
    });
    return g;
  }, [res, d]);
  const rTrue = corr(res.seedBetas, run.trialAmp);
  const nTr = d.events.length;

  const tally = useChunked(
    `${kind}|${method}|${dc}`,
    N_SIM,
    (i) => betaSeriesTest(simulateCoupling(d, { dc, seed: 5000 + i + 1 }), method),
    8,
  );
  const sig = tally.items.filter((r) => r.p < 0.05);
  const pos = sig.filter((r) => r.z > 0).length;

  return (
    <div>
      <div className="demo-pair">
        <div>
          <GroupScatter
            groups={[
              { ...groups[0], label: 'A', color: COND_COLORS[0] },
              { ...groups[1], label: 'B', color: COND_COLORS[1] },
            ]}
            xLabel="seed beta"
            yLabel="target beta"
            title="One point per trial"
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: COND_COLORS[0] }}>A trials</span>
            <span style={{ ['--sw' as string]: COND_COLORS[1] }}>B trials</span>
          </div>
        </div>
        <div>
          <LinePlot
            x={d.events.map((_, i) => i + 1)}
            series={[
              {
                y: zsArr(res.seedBetas),
                label: 'estimated',
                color: 'var(--accent)',
              },
              {
                y: zsArr(run.trialAmp),
                label: 'true',
                color: 'var(--c-math)',
                dashed: true,
              },
            ]}
            xLabel="trial"
            yLabel="z"
            title="Seed: estimated and true trial amplitudes"
            width={400}
            height={260}
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>seed betas</span>
            <span style={{ ['--sw' as string]: 'var(--c-math)' }}>true evoked amplitude (dashed)</span>
          </div>
        </div>
      </div>
      <div className="demo-readout">
        <span>
          trials <b>{nTr}</b>
        </span>
        <span>
          seed betas vs true amplitudes r <b>{rTrue.toFixed(2)}</b>
        </span>
        <span>
          r in A <b>{res.rA.toFixed(2)}</b>
        </span>
        <span>
          r in B <b>{res.rB.toFixed(2)}</b>
        </span>
        <span>
          z (A − B) <b>{res.z.toFixed(2)}</b>
        </span>
        <span>
          p <b>{res.p < 0.001 ? '< 0.001' : res.p.toFixed(3)}</b>
        </span>
      </div>
      <div className="demo-readout">
        {tally.done ? (
          <span>
            {dc > 0 ? 'detected (p < 0.05, A > B)' : 'false alarms (p < 0.05, either sign)'} in {N_SIM} simulated participants{' '}
            <b>{dc > 0 ? pct(pos, N_SIM) : pct(sig.length, N_SIM)} %</b>
          </span>
        ) : (
          <ProgressBar value={tally.items.length / N_SIM} label={`Simulating ${N_SIM} participants…`} />
        )}
      </div>
      <div className="demo-controls">
        <Wide>
          <Segmented
            label="Design"
            options={(['slow', 'fast', 'blocks'] as DesignKind[]).map((k) => ({
              value: k,
              label: DESIGN_LABELS[k],
            }))}
            value={kind}
            onChange={setKind}
          />
        </Wide>
        <Segmented
          label="Single-trial estimator"
          options={[
            { value: 'lss', label: 'LSS' },
            { value: 'lsa', label: 'LSA' },
          ]}
          value={method}
          onChange={setMethod}
        />
        <Slider label="Extra coupling in A" min={0} max={1.5} step={0.1} value={dc} onChange={setDc} format={(v) => v.toFixed(1)} />
        <Slider label="Simulated participant" min={1} max={20} step={1} value={subj} onChange={setSubj} />
      </div>
      <p className="demo-note">
        The same simulation as the PPI demo (300 volumes, TR 2 s, the target coupled to the seed at 0.3 plus the extra coupling during A).
        Each 20-s block counts as one "trial" in the blocked design. The test compares the Fisher-transformed correlations of A and B
        trials, treating trials as independent.
      </p>
    </div>
  );
}

function zsArr(x: number[]): number[] {
  const m = x.reduce((s, v) => s + v, 0) / x.length;
  const sd = Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / x.length) || 1;
  return x.map((v) => (v - m) / sd);
}
