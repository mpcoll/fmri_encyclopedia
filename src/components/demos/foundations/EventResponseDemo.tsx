/** Predicted BOLD responses to events: overlap, blocks, rapid sequences, and sampling at the TR. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider } from '../ui';
import { SPM_HRF, predictedResponse, type StimEvent } from '../../../lib/fmri/hrf';
import { seededRandom } from '../../../lib/fmri/image';

type Design = 'single' | 'pair' | 'block' | 'rapid';
const DT = 0.05;
const T = 60;

function makeEvents(design: Design, isi: number, block: number): StimEvent[] {
  if (design === 'single') return [{ onset: 5, duration: 1 }];
  if (design === 'pair') return [{ onset: 5, duration: 1 }, { onset: 5 + isi, duration: 1 }];
  if (design === 'block') return [{ onset: 5, duration: block }];
  const rand = seededRandom(7);
  const ev: StimEvent[] = [];
  for (let t = 5; t < 40; t += isi + rand() * isi) ev.push({ onset: t, duration: 1 });
  return ev;
}

export default function EventResponseDemo() {
  const [design, setDesign] = useState<Design>('pair');
  const [isi, setIsi] = useState(4);
  const [block, setBlock] = useState(16);
  const [tr, setTr] = useState(2);

  const sim = useMemo(() => {
    const n = Math.round(T / DT);
    const t = Array.from({ length: n }, (_, i) => i * DT);
    const events = makeEvents(design, isi, block);
    const total = predictedResponse(events, SPM_HRF, DT, n);
    const parts = design === 'pair' || (design === 'rapid' && events.length <= 12) ? events.map((e) => predictedResponse([e], SPM_HRF, DT, n)) : [];
    return { t, events, total: Array.from(total), parts: parts.map((p) => Array.from(p)) };
  }, [design, isi, block]);

  const samples = useMemo(() => {
    const dots: { x: number; y: number }[] = [];
    for (let s = 0; s < T; s += tr) dots.push({ x: s, y: sim.total[Math.round(s / DT)] ?? 0 });
    return dots;
  }, [sim, tr]);

  const peak = Math.max(...sim.total, 1);
  return (
    <div>
      <LinePlot
        x={sim.t}
        series={[
          ...sim.parts.map((y) => ({ y, color: 'var(--text-muted)', dashed: true })),
          { y: sim.total, color: 'var(--accent)' },
        ]}
        xLabel="Time (s)"
        yLabel="Predicted response (a.u.)"
        yDomain={[-0.15 * peak, peak * 1.15]}
        spans={sim.events.map((e) => ({ x0: e.onset, x1: e.onset + e.duration, color: 'var(--c-math)' }))}
        dots={samples.map((d) => ({ ...d, color: 'var(--c-classic)' }))}
        height={260}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-math)' }}>stimulus</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>predicted BOLD response</span>
        {sim.parts.length > 0 && <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>response to each event</span>}
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>one sample per TR</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="Design"
          options={[
            { value: 'single', label: 'One event' },
            { value: 'pair', label: 'Two events' },
            { value: 'block', label: 'Block' },
            { value: 'rapid', label: 'Rapid events' },
          ]}
          value={design}
          onChange={setDesign}
        />
        {(design === 'pair' || design === 'rapid') && (
          <Slider label={design === 'pair' ? 'Interval between events' : 'Minimum interval'} unit="s" min={1} max={20} step={0.5} value={isi} onChange={setIsi} />
        )}
        {design === 'block' && <Slider label="Block duration" unit="s" min={1} max={30} step={1} value={block} onChange={setBlock} />}
        <Slider label="Repetition time (TR)" unit="s" min={0.5} max={3} step={0.1} value={tr} onChange={setTr} format={(v) => v.toFixed(1)} />
      </div>
      <p className="demo-note">
        1-s events convolved with the SPM canonical HRF, assuming responses add linearly (see{' '}
        <a href="../linearity/">linearity and its limits</a>).
      </p>
    </div>
  );
}
