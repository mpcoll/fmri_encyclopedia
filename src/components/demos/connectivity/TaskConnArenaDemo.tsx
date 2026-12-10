/**
 * Arena: six task-connectivity methods on the same simulated participants, with and without a coupling
 * increase in condition A. Runs in chunks with a progress bar.
 */
import { useState } from 'react';
import { Segmented, Slider } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import {
  DESIGN_LABELS,
  TASK_CONN_METHODS,
  arenaRun,
  makeDeconvolver,
  methodTest,
  scenarioDesign,
  type ArenaScenario,
  type DesignKind,
  type TaskConnMethod,
} from '../../../lib/fmri/conn-task';
import { ProgressBar, pct, useChunked, Wide } from './TaskConnParts';

const N = 50;
const COLORS: Record<TaskConnMethod, string> = {
  ppi: 'var(--c-math)',
  gppi: 'var(--accent)',
  ppiNoDeconv: 'var(--c-pitfall)',
  bsLss: 'var(--c-choose)',
  bsLsa: 'var(--c-decide)',
  resid: 'var(--text-muted)',
};

type Row = Record<TaskConnMethod, { hit: boolean; fa: boolean }>;

export default function TaskConnArenaDemo() {
  const [kind, setKind] = useState<DesignKind>('fast');
  const [dc, setDc] = useState(0.6);
  const [shiftTarget, setShiftTarget] = useState(0);
  const [shared, setShared] = useState(0);

  const s: ArenaScenario = { kind, dc, shiftTarget, shared };
  const key = `${kind}|${dc}|${shiftTarget}|${shared}`;
  const { items, done } = useChunked<Row>(
    key,
    N,
    (i) => {
      const d = scenarioDesign(kind);
      makeDeconvolver(d.nScans, d.tr, d.sub); // built once and cached
      const withC = arenaRun(s, i, true);
      const without = arenaRun(s, i, false);
      const row = {} as Row;
      for (const m of TASK_CONN_METHODS) {
        const a = methodTest(withC, m.id);
        const b = methodTest(without, m.id);
        row[m.id] = { hit: a.p < 0.05 && a.stat > 0, fa: b.p < 0.05 };
      }
      return row;
    },
    2,
  );
  const n = items.length;
  const cards = TASK_CONN_METHODS.map((m) => ({
    ...m,
    hits: items.filter((r) => r[m.id].hit).length,
    fas: items.filter((r) => r[m.id].fa).length,
  }));
  const bestHit = Math.max(...cards.map((c) => c.hits));

  return (
    <div>
      <div style={{ minHeight: '2.2rem' }}>
        {done ? (
          <p className="demo-note" style={{ margin: 0 }}>
            {N} simulated participants with the coupling increase and {N} without, the same data for every method.
          </p>
        ) : (
          <ProgressBar value={n / N} label={`Simulating participant ${n} of ${N}…`} />
        )}
      </div>
      <div className="arena-grid">
        {cards.map((c) => (
          <div key={c.id} className="arena-card">
            <h5>{c.label}</h5>
            <p className="demo-note" style={{ marginTop: 0 }}>
              {c.detail}
            </p>
            <div className="demo-readout" style={{ display: 'block' }}>
              <div>
                detected (power) <b>{pct(c.hits, n)} %</b> {done && c.hits === bestHit ? '★' : ''}
              </div>
              <ArenaBar value={c.hits} max={n || 1} color={COLORS[c.id]} />
              <div>
                false alarms <b>{pct(c.fas, n)} %</b> {done && c.fas / n > 0.1 ? '⚠' : ''}
              </div>
              <ArenaBar value={c.fas} max={(n || 1) * 0.3} color="var(--c-pitfall)" />
            </div>
          </div>
        ))}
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
        <Slider
          label="Extra coupling in A (when present)"
          min={0.2}
          max={1.5}
          step={0.1}
          value={dc}
          onChange={setDc}
          format={(v) => v.toFixed(1)}
        />
        <Slider
          label="Target HRF delay vs canonical"
          unit="s"
          min={-1}
          max={2}
          step={0.5}
          value={shiftTarget}
          onChange={setShiftTarget}
          format={(v) => (v > 0 ? `+${v}` : `${v}`)}
        />
        <Slider
          label="Fluctuations shared by both regions"
          min={0}
          max={1}
          step={0.25}
          value={shared}
          onChange={setShared}
          format={(v) => v.toFixed(2)}
        />
      </div>
      <p className="demo-note">
        Power is the share of participants with a significant (p &lt; 0.05) coupling increase in A; false alarms are significant results in
        either direction when coupling is the same in both conditions (5 % expected). The false-alarm bar is scaled to 30 %; ⚠ marks rates
        above 10 %, ★ the most powerful method. Every model assumes the canonical HRF; shared fluctuations are condition-independent signals
        present in both regions (for example arousal or physiological noise).
      </p>
    </div>
  );
}
