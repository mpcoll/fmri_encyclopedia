/** ROI analysis: anatomical, circular, independent-localizer and leave-one-participant-out ROIs, over many simulated studies. */
import { useMemo, useState } from 'react';
import { Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import ArenaBar from '../preproc/ArenaBar';
import { roiSimulation } from '../../../lib/fmri/analysis-hrf';

const W = 20;
const H = 10;
const N_ACTIVE = 40;
const CARDS = [
  { id: 'anatomical', label: 'Anatomical ROI', desc: 'All 200 voxels of the region.', color: 'var(--c-decide)' },
  { id: 'circular', label: 'Circular ROI', desc: 'Voxels with the highest group t, selected and measured in the same data.', color: 'var(--c-pitfall)' },
  { id: 'localizer', label: 'Independent localizer', desc: 'Selected in a separate localizer run, measured in the main run.', color: 'var(--c-choose)' },
  { id: 'loso', label: 'Leave one participant out', desc: 'Selected from the other participants, measured in the one left out.', color: 'var(--c-math)' },
] as const;

export default function RoiDemo() {
  const [effect, setEffect] = useState(0.3);
  const [topN, setTopN] = useState(20);
  const sim = useMemo(() => roiSimulation({ effect, topN }), [effect, topN]);
  // Map: voxels in row-major order on a 20 × 10 grid; the first 40 (two rows) are active.
  const outline = (
    <g>
      <rect x={0} y={0} width={W} height={N_ACTIVE / W} fill="none" stroke="#fff" strokeWidth={0.12} strokeDasharray="0.4 0.25" />
      {Array.from(sim.lastSelected).map((s, v) => (s ? <rect key={v} x={(v % W) + 0.15} y={Math.floor(v / W) + 0.15} width={0.7} height={0.7} fill="none" stroke="var(--c-pitfall)" strokeWidth={0.12} /> : null))}
    </g>
  );
  const maxE = Math.max(1, ...sim.results.map((r) => r.estimate));
  return (
    <div>
      <div className="demo-row">
        <ImageView
          data={sim.lastMap}
          w={W}
          h={H}
          colormap="rdbu"
          vmin={-6}
          vmax={6}
          colorbarLabel="group t"
          title="Group t map of one simulated study"
          note="dashed: truly active voxels; red squares: circular ROI"
          overlay={outline}
          pixelated
        />
        <div className="arena-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          {CARDS.map((c) => {
            const r = sim.results.find((x) => x.method === c.id)!;
            return (
              <div className="arena-card" key={c.id}>
                <h5 style={{ color: c.color }}>{c.label}</h5>
                <p className="demo-note" style={{ marginTop: 0 }}>{c.desc}</p>
                <div>
                  mean estimate <b>{fmt(r.estimate, 2)}</b>
                </div>
                <ArenaBar value={Math.max(0, r.estimate)} max={maxE} color={c.color} />
                <div>
                  studies significant <b>{Math.round(100 * r.significant)} %</b>
                </div>
                <ArenaBar value={r.significant} max={1} color={c.color} />
              </div>
            );
          })}
        </div>
      </div>
      <div className="demo-controls">
        <Slider label="True effect in the active voxels" min={0} max={1} step={0.1} value={effect} onChange={setEffect} />
        <Slider label="Functional ROI size (voxels with the highest t)" min={20} max={80} step={10} value={topN} onChange={setTopN} />
      </div>
      <div className="demo-readout">
        <span>
          true effect in active voxels <b>{fmt(effect, 2)}</b>
        </span>
        <span>
          true mean over the whole region <b>{fmt((effect * N_ACTIVE) / (W * H), 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        200 simulated studies of 16 participants. A region of 200 voxels, 40 of which carry the effect (in units of the voxel noise SD;
        participants also differ by a shared offset). Each ROI&apos;s effect is the mean over its voxels, tested across participants with a
        one-sided t test at p &lt; 0.05. With no true effect, an unbiased method is significant in about 5 % of studies.
      </p>
    </div>
  );
}
