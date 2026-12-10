/** Four design families on the same trials: timing, predicted BOLD and what each estimates well. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented } from '../ui';
import { makeEvents, scoreDesign, type DesignSpec, type Ev } from '../../../lib/fmri/designs';
import { regressor, rng } from '../../../lib/fmri/glm';

type Kind = 'block' | 'slow' | 'rapid' | 'mixed';
const SHOW = 120; // s shown
const TR_FINE = 0.5;

const SPECS: Record<Exclude<Kind, 'mixed'>, DesignSpec> = {
  block: { kind: 'block', blockLen: 16, restLen: 16, nCond: 1 },
  slow: { kind: 'event', meanSoa: 16, minSoa: 16, jitter: 'fixed', nullFrac: 0, nCond: 1 },
  rapid: { kind: 'event', meanSoa: 2, minSoa: 2, jitter: 'fixed', nullFrac: 0.5, nCond: 1 },
};

/** Mixed design: 30 s task blocks with jittered trials, separated by 20 s of rest. */
function mixedEvents(duration: number, rand: () => number): { events: Ev[]; blocks: Ev[] } {
  const events: Ev[] = [];
  const blocks: Ev[] = [];
  for (let t = 0; t < duration; t += 50) {
    blocks.push({ onset: t, duration: Math.min(30, duration - t), cond: 0 });
    let u = t;
    while (u < t + 29) {
      events.push({ onset: u, duration: 1, cond: 0 });
      u += 2 - 2 * Math.log(1 - rand()); // at least 2 s, mean 4 s
    }
  }
  return { events, blocks };
}

function eventsFor(kind: Kind, duration: number, seed: number) {
  const { rand } = rng(seed);
  if (kind === 'mixed') return mixedEvents(duration, rand);
  return { events: makeEvents(SPECS[kind], duration, rand), blocks: [] as Ev[] };
}

const TEXT: Record<Kind, { good: string; weak: string }> = {
  block: {
    good: 'Detecting an effect: trials of one condition are grouped, so the response builds up into a large, slow signal.',
    weak: 'Separating trial types within a block, estimating the response shape, and predictability (participants know what comes next).',
  },
  slow: {
    good: 'Seeing the full response to each trial without overlap; simple to analyse and to explain.',
    weak: 'Few trials per minute, so poor detection power; long gaps can bore participants.',
  },
  rapid: {
    good: 'Estimating the response shape and sorting trials after the fact (by response, error, memory); unpredictable order.',
    weak: 'Relies on responses adding up linearly; needs randomized timing or null events to work.',
  },
  mixed: {
    good: 'Separating sustained, task-level activity (blocks) from transient, trial-level activity (events).',
    weak: 'The two are partly collinear: needs jittered trials, enough rest and more scan time.',
  },
};

export default function DesignGalleryDemo() {
  const [kind, setKind] = useState<Kind>('block');

  const view = useMemo(() => {
    const { events, blocks } = eventsFor(kind, SHOW, 2);
    const n = Math.round(SHOW / TR_FINE);
    const t = Array.from({ length: n }, (_, i) => i * TR_FINE);
    const trans = Array.from(regressor(events, TR_FINE, n));
    const sus = blocks.length ? Array.from(regressor(blocks, TR_FINE, n)) : null;
    return { events, blocks, t, trans, sus };
  }, [kind]);

  // Efficiency of each family over an 8-minute run (TR 2 s), averaged over random sequences.
  const scores = useMemo(() => {
    const kinds: Kind[] = ['block', 'slow', 'rapid', 'mixed'];
    const raw = kinds.map((k) => {
      let d = 0;
      let e = 0;
      for (let s = 1; s <= 4; s++) {
        const r = scoreDesign(eventsFor(k, 480, s).events, 1, 'a', 2, 240, 10);
        d += r.detection / 4;
        e += r.estimation / 4;
      }
      return { d, e };
    });
    const md = Math.max(...raw.map((r) => r.d));
    const me = Math.max(...raw.map((r) => r.e));
    return Object.fromEntries(kinds.map((k, i) => [k, { d: raw[i].d / md, e: raw[i].e / me }])) as Record<Kind, { d: number; e: number }>;
  }, []);

  const yMax = Math.max(...view.trans, ...(view.sus ?? [0])) * 1.1;
  const sc = scores[kind];
  return (
    <div>
      <Segmented
        label="Design"
        options={[
          { value: 'block', label: 'Block' },
          { value: 'slow', label: 'Slow event-related' },
          { value: 'rapid', label: 'Rapid event-related' },
          { value: 'mixed', label: 'Mixed' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <LinePlot
        title="Trials (shaded) and the predicted BOLD response"
        x={view.t}
        series={[
          ...(view.sus ? [{ y: view.sus, color: 'var(--c-classic)', dashed: true }] : []),
          { y: view.trans, color: 'var(--accent)' },
        ]}
        spans={[
          ...view.blocks.map((b) => ({ x0: b.onset, x1: b.onset + b.duration, color: 'var(--c-classic)' })),
          ...view.events.map((e) => ({ x0: e.onset, x1: e.onset + e.duration, color: 'var(--c-math)' })),
        ]}
        xLabel="Time (s)"
        yLabel="Predicted response"
        yDomain={[-0.05 * yMax, yMax]}
        height={230}
      />
      {view.sus && (
        <div className="demo-legend">
          <span style={{ ['--sw' as string]: 'var(--accent)' }}>transient (trial) regressor</span>
          <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>sustained (block) regressor</span>
        </div>
      )}
      <div className="demo-readout">
        <span>
          detection power <b>{Math.round(100 * sc.d)} %</b>
        </span>
        <span>
          response-shape estimation <b>{Math.round(100 * sc.e)} %</b>
        </span>
        <span>(relative to the best of the four, same run length)</span>
      </div>
      <p className="demo-note">
        <b>Good for:</b> {TEXT[kind].good} <b>Weak at:</b> {TEXT[kind].weak}
      </p>
      <p className="demo-note">
        Efficiencies for an 8-minute run (TR 2 s, 128 s high-pass filter) of 1-s trials compared with rest, averaged over four random
        sequences. Shape estimation uses a 10-delay FIR model; it is zero when the timing is perfectly regular, because the delays
        cannot then be told apart.
      </p>
    </div>
  );
}
