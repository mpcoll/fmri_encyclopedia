/**
 * Psychophysiological interaction on simulated data: a seed and a target region whose coupling increases in
 * condition A. Shows the deconvolved seed signal, the target–seed relation by condition and the interaction
 * test of four PPI variants, with a tally over 200 simulated participants.
 */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider } from '../ui';
import {
  DESIGN_LABELS,
  makeDeconvolver,
  ppiTest,
  scenarioDesign,
  simulateCoupling,
  taskRegressors,
  type DesignKind,
  type PpiMethod,
} from '../../../lib/fmri/conn-task';
import { COND_COLORS, GroupScatter, ProgressBar, conditionSpans, fitLine, pct, trAverage, useChunked, zs, Wide } from './TaskConnParts';
import { constant, corr, cosineDrift, ols, type Column } from '../../../lib/fmri/glm';

const N_SIM = 200;
const MODEL_LABELS: Record<PpiMethod, string> = {
  gppi: 'Generalized PPI',
  ppi: 'Standard PPI',
  ppiNoDeconv: 'No deconvolution',
  ppiNoTask: 'No task regressor',
};
const WINDOW = 160;

function residualize(y: ArrayLike<number>, X: Column[]): number[] {
  const f = ols(X, Float64Array.from(y));
  return Array.from(y, (v, i) => v - X.reduce((s, x, j) => s + f.beta[j] * x[i], 0));
}

export default function PpiDemo() {
  const [kind, setKind] = useState<DesignKind>('blocks');
  const [dc, setDc] = useState(0.6);
  const [method, setMethod] = useState<PpiMethod>('gppi');
  const [taskDiff, setTaskDiff] = useState(false);
  const [subj, setSubj] = useState(1);

  const d = scenarioDesign(kind);
  const dec = useMemo(() => makeDeconvolver(d.nScans, d.tr, d.sub), [d]);
  const targetEvoked: [number, number] = taskDiff ? [1, 0] : [0.6, 0.3];
  const run = useMemo(() => simulateCoupling(d, { dc, targetEvoked, seed: 5000 + subj }), [d, dc, taskDiff, subj]);
  const res = useMemo(() => ppiTest(run, method, dec), [run, method, dec]);

  const view = useMemo(() => {
    const nT = Math.round(WINDOW / d.tr);
    const t = Array.from({ length: nT }, (_, i) => i * d.tr);
    const est = trAverage(dec(run.seed), d.sub, d.nScans);
    const truth = trAverage(run.seedNeural, d.sub, d.nScans);
    const bold = zs(run.seed);
    const ze = zs(est);
    const zt = zs(truth);
    const rEst = corr(est, truth);
    // Target vs seed by condition, after removing task responses and drifts from both.
    const { a, b } = taskRegressors(d);
    const X: Column[] = [constant(d.nScans), ...cosineDrift(d.nScans, d.tr), a, b];
    const rs = residualize(run.seed, X);
    const rt = residualize(run.target, X);
    const mA = Math.max(...a);
    const mB = Math.max(...b);
    const gA = { x: [] as number[], y: [] as number[] };
    const gB = { x: [] as number[], y: [] as number[] };
    for (let i = 0; i < d.nScans; i++) {
      if (a[i] > 0.5 * mA && a[i] > b[i]) {
        gA.x.push(rs[i]);
        gA.y.push(rt[i]);
      } else if (b[i] > 0.5 * mB && b[i] > a[i]) {
        gB.x.push(rs[i]);
        gB.y.push(rt[i]);
      }
    }
    return {
      t,
      bold: bold.slice(0, nT),
      est: ze.slice(0, nT),
      truth: zt.slice(0, nT),
      rEst,
      gA,
      gB,
      slopeA: fitLine(gA.x, gA.y).slope,
      slopeB: fitLine(gB.x, gB.y).slope,
    };
  }, [run, dec, d]);

  const key = `${kind}|${dc}|${method}|${taskDiff}`;
  const tally = useChunked(key, N_SIM, (i) => ppiTest(simulateCoupling(d, { dc, targetEvoked, seed: 5000 + i + 1 }), method, dec), 5);
  const sig = tally.items.filter((r) => r.p < 0.05);
  const pos = sig.filter((r) => r.t > 0).length;

  return (
    <div>
      <div className="demo-pair">
        <div>
          <LinePlot
            x={view.t}
            series={[
              { y: view.bold, label: 'seed BOLD', color: 'var(--text-muted)' },
              {
                y: view.est,
                label: 'deconvolved estimate',
                color: 'var(--accent)',
              },
              {
                y: view.truth,
                label: 'true neural signal',
                color: 'var(--c-math)',
                dashed: true,
              },
            ]}
            spans={conditionSpans(d, WINDOW)}
            xLabel="time (s)"
            yLabel="z"
            title="Seed: BOLD and estimated neural signal"
            width={400}
            height={260}
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>seed BOLD</span>
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>deconvolved</span>
            <span style={{ ['--sw' as string]: 'var(--c-math)' }}>true neural (dashed)</span>
            <span style={{ ['--sw' as string]: COND_COLORS[0] }}>shading: A</span>
            <span style={{ ['--sw' as string]: COND_COLORS[1] }}>shading: B</span>
          </div>
        </div>
        <div>
          <GroupScatter
            groups={[
              { ...view.gA, label: 'A', color: COND_COLORS[0] },
              { ...view.gB, label: 'B', color: COND_COLORS[1] },
            ]}
            xLabel="seed (task responses removed)"
            yLabel="target"
            title="Target against seed, by condition"
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: COND_COLORS[0] }}>volumes in A</span>
            <span style={{ ['--sw' as string]: COND_COLORS[1] }}>volumes in B</span>
          </div>
        </div>
      </div>
      <div className="demo-readout">
        <span>
          deconvolved vs true neural r <b>{view.rEst.toFixed(2)}</b>
        </span>
        <span>
          slope in A <b>{view.slopeA.toFixed(2)}</b>
        </span>
        <span>
          slope in B <b>{view.slopeB.toFixed(2)}</b>
        </span>
        <span>
          interaction t <b>{res.t.toFixed(2)}</b>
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
            options={(['blocks', 'slow', 'fast'] as DesignKind[]).map((k) => ({
              value: k,
              label: DESIGN_LABELS[k],
            }))}
            value={kind}
            onChange={setKind}
          />
        </Wide>
        <Wide>
          <Segmented
            label="Model"
            options={(['gppi', 'ppi', 'ppiNoDeconv', 'ppiNoTask'] as PpiMethod[]).map((m) => ({ value: m, label: MODEL_LABELS[m] }))}
            value={method}
            onChange={setMethod}
          />
        </Wide>
        <Slider label="Extra coupling in A" min={0} max={1.5} step={0.1} value={dc} onChange={setDc} format={(v) => v.toFixed(1)} />
        <Slider label="Simulated participant" min={1} max={20} step={1} value={subj} onChange={setSubj} />
        <Checkbox label="Target responds to A only (task main effect)" checked={taskDiff} onChange={setTaskDiff} />
      </div>
      <p className="demo-note">
        Simulation: 300 volumes, TR 2 s. The seed responds to every trial (amplitude varying from trial to trial) and fluctuates
        spontaneously; the target receives 0.3 × the seed's neural signal plus the extra coupling during A trials, its own responses to A
        and B, fluctuations and noise. PPI models are prewhitened (AR(3)); the deconvolution uses a canonical HRF and a ridge penalty. The
        scatter shows volumes dominated by each condition after removing task responses and drifts from both regions.
      </p>
    </div>
  );
}
