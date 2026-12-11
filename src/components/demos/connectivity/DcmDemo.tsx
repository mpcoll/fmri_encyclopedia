/**
 * A DCM-style toy: two deterministic neural models (the task drives A and A drives B, or the task drives B and
 * B drives A), each passed through an HRF and fitted to simulated data; the two are compared with an approximate
 * log Bayes factor. Not SPM's DCM: no hemodynamic state equations, priors or variational inference.
 */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import {
  DESIGN_LABELS,
  compareDirections,
  dcmTally,
  simulateDcm,
  taskDesign,
  type DcmDirection,
  type DcmTally,
  type DesignKind,
} from '../../../lib/fmri/conn-task';
import { ProgressBar, conditionSpans, pct, useChunked, Wide } from './TaskConnParts';

const N_SIM = 30;
const CHUNK = 3;
const WINDOW = 150;
const designs = new Map<DesignKind, ReturnType<typeof taskDesign>>();
const designOf = (k: DesignKind) => {
  if (!designs.has(k)) designs.set(k, taskDesign(k, 11));
  return designs.get(k)!;
};

export default function DcmDemo() {
  const [kind, setKind] = useState<DesignKind>('slow');
  const [dir, setDir] = useState<DcmDirection>('f');
  const [shiftB, setShiftB] = useState(0);
  const [noise, setNoise] = useState(0.5);
  const [est, setEst] = useState(false);

  const d = designOf(kind);
  const o = { dir, shiftB, noise, seed: 2 };
  const key = `${kind}|${dir}|${shiftB}|${noise}|${est}`;
  const one = useMemo(() => {
    const y = simulateDcm(d, { ...o, seed: 777 });
    return { y, c: compareDirections(d, y, est) };
  }, [key]);
  const { items, done } = useChunked<DcmTally>(key, N_SIM / CHUNK, (k) => dcmTally(d, o, est, CHUNK, k * CHUNK), 1);
  const t = items.length
    ? items.reduce((a, b) => ({
        n: a.n + b.n,
        right: a.right + b.right,
        wrong: a.wrong + b.wrong,
        unsure: a.unsure + b.unsure,
        meanLogBF: (a.meanLogBF * a.n + b.meanLogBF * b.n) / (a.n + b.n),
      }))
    : null;

  const nT = Math.round(WINDOW / d.tr);
  const time = Array.from({ length: nT }, (_, i) => i * d.tr);
  const sl = (x: Float64Array) => Array.from(x.slice(0, nT));
  const lbfTrue = dir === 'f' ? one.c.logBF : -one.c.logBF;
  const spans = conditionSpans(d, WINDOW).map((s) => ({
    ...s,
    color: 'var(--text-muted)',
  }));

  return (
    <div>
      <div className="demo-pair">
        {(['a', 'b'] as const).map((r) => (
          <LinePlot
            key={r}
            x={time}
            series={[
              { y: sl(one.y[r]), label: 'data', color: 'var(--text-muted)' },
              {
                y: sl(r === 'a' ? one.c.forward.fitA : one.c.forward.fitB),
                label: 'A → B model',
                color: 'var(--accent)',
              },
              {
                y: sl(r === 'a' ? one.c.backward.fitA : one.c.backward.fitB),
                label: 'B → A model',
                color: 'var(--c-decide)',
                dashed: true,
              },
            ]}
            spans={spans}
            xLabel="time (s)"
            yLabel="BOLD (z)"
            title={`Region ${r.toUpperCase()}: data and the two fitted models`}
            width={400}
            height={240}
          />
        ))}
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>data (shading: trials)</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>task → A → B</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>task → B → A (dashed)</span>
      </div>
      <div className="demo-readout">
        <span>
          this run: log Bayes factor for the true model <b>{lbfTrue.toFixed(1)}</b>
        </span>
        {est && (
          <span>
            estimated HRF delays (A → B model): A <b>{one.c.forward.delayA} s</b>, B <b>{one.c.forward.delayB} s</b>
          </span>
        )}
      </div>
      <div className="arena-card" style={{ marginTop: '0.6rem' }}>
        <h4>Model comparison in {N_SIM} simulated runs</h4>
        {!done && <ProgressBar value={items.length / (N_SIM / CHUNK)} label="Fitting…" />}
        {t && (
          <div className="demo-readout" style={{ display: 'block' }}>
            <div>
              strong evidence for the true model (log BF &gt; 3) <b>{pct(t.right, t.n)} %</b>
            </div>
            <ArenaBar value={t.right} max={t.n} color="var(--accent)" />
            <div>
              strong evidence for the wrong model (log BF &lt; −3) <b>{pct(t.wrong, t.n)} %</b>
            </div>
            <ArenaBar value={t.wrong} max={t.n} color="var(--c-pitfall)" />
            <div>
              inconclusive <b>{pct(t.unsure, t.n)} %</b>; mean log BF for the true model <b>{t.meanLogBF.toFixed(1)}</b>
            </div>
            <ArenaBar value={t.unsure} max={t.n} color="var(--text-muted)" />
          </div>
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
          label="True architecture"
          options={[
            { value: 'f', label: 'task → A → B' },
            { value: 'b', label: 'task → B → A' },
          ]}
          value={dir}
          onChange={setDir}
        />
        <Slider
          label="B's true HRF shift"
          unit="s"
          min={-1}
          max={1}
          step={0.5}
          value={shiftB}
          onChange={setShiftB}
          format={(v) => (v > 0 ? `+${v}` : `${v}`)}
        />
        <Slider
          label="Noise (relative to signal)"
          min={0.25}
          max={1.5}
          step={0.25}
          value={noise}
          onChange={setNoise}
          format={(v) => v.toFixed(2)}
        />
        <Checkbox label="Estimate each region's HRF delay (±2 s)" checked={est} onChange={setEst} />
      </div>
      <p className="demo-note">
        Neural model: dx/dt = −x/τ + input, τ = 1 s, with the upstream region driven by every trial and the downstream region by the
        upstream one. Each model's neural signals are convolved with the canonical HRF (or one shifted by the estimated delay), and scale,
        offset and drifts are fitted for each region. Both models have the same number of parameters, so the BIC approximation of the log
        Bayes factor is (n/2)·ln(RSS₂/RSS₁) over all 600 observations; |log BF| &gt; 3 is conventionally called strong evidence.
      </p>
    </div>
  );
}
