/**
 * Seed-based correlation on real data: click a voxel of one axial slice of a ds000228 run (or pick a preset)
 * and the correlation of every voxel with the seed's mean series is recomputed for the chosen confound model.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented } from '../ui';
import { REST_RUN_OPTIONS, RestLoading, RestSliceMap, mniToGrid, useRestRun, fixed } from './RestParts';
import { cleanSlice, seedMap, seedVoxels, unitSeries, voxelsNear, type SliceModel } from '../../../lib/fmri/conn-rest';
import { corr } from '../../../lib/fmri/glm';
import type { RunId } from '../../../lib/fmri/realruns';

interface Seed {
  x: number;
  y: number;
  label: string;
  /** Where to read the correlation off: the mirror position by default. */
  target?: { x: number; y: number; label: string };
}
const PRESETS: Record<string, Seed> = {
  aud: { x: -52, y: -20, label: 'L superior temporal' },
  pcc: {
    x: -4,
    y: -52,
    label: 'Posterior midline',
    target: { x: -4, y: 52, label: 'medial prefrontal' },
  },
  mpfc: {
    x: -4,
    y: 52,
    label: 'Medial prefrontal',
    target: { x: -4, y: -52, label: 'posterior midline' },
  },
  caud: { x: -14, y: 12, label: 'L caudate' },
  ins: { x: -38, y: 4, label: 'L insula' },
};
type PresetId = keyof typeof PRESETS | 'custom';
const MODELS: { value: SliceModel; label: string }[] = [
  { value: 'none', label: 'As preprocessed' },
  { value: 'drift', label: 'Drift only' },
  { value: '24P+2P', label: '24P + WM/CSF' },
  { value: '24P+2P+GSR', label: '+ GSR' },
];
const RADIUS = 6;
const zs = (a: ArrayLike<number>) => {
  const n = a.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += a[i] / n;
  let v = 0;
  for (let i = 0; i < n; i++) v += (a[i] - m) ** 2 / n;
  const sd = Math.sqrt(v) || 1;
  return Array.from(a, (x) => (x - m) / sd);
};

function targetOf(seed: Seed): Seed['target'] | undefined {
  if (seed.target) return seed.target;
  if (Math.abs(seed.x) < 12) return undefined;
  return { x: -seed.x, y: seed.y, label: 'mirror position' };
}

export default function RestSeedMapDemo() {
  const [id, setId] = useState<RunId>('adult-low');
  const [model, setModel] = useState<SliceModel>('24P+2P');
  const [preset, setPreset] = useState<PresetId>('aud');
  const [custom, setCustom] = useState<Seed>({
    x: -52,
    y: -20,
    label: 'Clicked voxel',
  });
  const { run, error } = useRestRun(id);
  const seed = preset === 'custom' ? custom : PRESETS[preset];
  const target = targetOf(seed);

  const unit = useMemo(() => (run ? unitSeries(cleanSlice(run, model)) : null), [run, model]);
  const res = useMemo(() => {
    if (!run || !unit) return null;
    const sv = seedVoxels(run, seed.x, seed.y, RADIUS);
    if (!sv.length) return null;
    const { r, seedSeries } = seedMap(unit, sv);
    const gm = sv.every((v) => run.tissue[v] === 1);
    let tv = target ? voxelsNear(run, target.x, target.y, RADIUS, 1) : [];
    if (target && tv.length < 3) tv = voxelsNear(run, target.x, target.y, RADIUS);
    let tSeries: Float64Array | null = null;
    if (tv.length) {
      tSeries = new Float64Array(seedSeries.length);
      for (const v of tv) for (let t = 0; t < tSeries.length; t++) tSeries[t] += unit[v][t];
    }
    const pos = r.filter((v) => v > 0.3).length / r.length;
    const neg = r.filter((v) => v < -0.2).length / r.length;
    return { r, seedSeries, sv, gm, tSeries, tv, pos, neg };
  }, [run, unit, seed.x, seed.y, target?.x, target?.y]);

  const pick = (x: number, y: number) => {
    if (!run || !voxelsNear(run, x, y, RADIUS).length) return;
    setCustom({ x, y, label: 'Clicked voxel' });
    setPreset('custom');
  };

  const marker = (x: number, y: number, dashed: boolean) => {
    if (!run) return null;
    const { c, r } = mniToGrid(run, x, y);
    return (
      <circle
        cx={c}
        cy={r}
        r={RADIUS / run.voxelMm}
        fill="none"
        stroke={dashed ? '#fff' : '#ffd400'}
        strokeWidth={0.3}
        strokeDasharray={dashed ? '0.6 0.4' : undefined}
      />
    );
  };

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Seed"
          options={[
            ...Object.entries(PRESETS).map(([value, p]) => ({
              value: value as PresetId,
              label: p.label,
            })),
            { value: 'custom' as PresetId, label: 'Clicked voxel' },
          ]}
          value={preset}
          onChange={setPreset}
        />
      </div>
      <div className="demo-controls">
        <Segmented label="Participant" options={REST_RUN_OPTIONS} value={id} onChange={setId} />
        <Segmented label="Signal" options={MODELS} value={model} onChange={setModel} />
      </div>
      {!run || !res ? (
        <RestLoading error={error} />
      ) : (
        <>
          <div className="demo-row">
            <RestSliceMap
              run={run}
              values={res.r}
              colormap="rdbu"
              vmin={-0.8}
              vmax={0.8}
              title="Correlation with the seed (click to move it)"
              colorbarLabel="r"
              note={`seed at x = ${seed.x}, y = ${seed.y} mm · left = participant's left`}
              onPick={pick}
              overlay={
                <g>
                  {marker(seed.x, seed.y, false)}
                  {target && marker(target.x, target.y, true)}
                </g>
              }
            />
            <LinePlot
              x={Array.from({ length: run.nVol }, (_, k) => k * run.tr)}
              series={[
                { y: zs(res.seedSeries), color: '#d4a000' },
                ...(res.tSeries
                  ? [
                      {
                        y: zs(res.tSeries).map((v) => v - 5),
                        color: 'var(--c-math)',
                      },
                    ]
                  : []),
              ]}
              yDomain={[-9, 4]}
              width={400}
              height={300}
              xLabel="Time (s)"
              yLabel="Signal (z, offset)"
              title={res.tSeries && target ? `Seed and ${target.label}: r = ${fixed(corr(res.seedSeries, res.tSeries), 2)}` : 'Seed series'}
            />
          </div>
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: '#d4a000' }}>seed ({seed.label}, solid circle)</span>
            {target && <span style={{ ['--sw' as string]: 'var(--c-math)' }}>{target.label} (dashed circle)</span>}
          </div>
          <div className="demo-readout">
            <span>
              seed: <b>{res.sv.length}</b> {res.gm ? 'grey-matter' : 'brain'} voxels within {RADIUS} mm
            </span>
            {target && res.tSeries && (
              <span>
                r with the {target.label} <b>{fixed(corr(res.seedSeries, res.tSeries), 2)}</b>
              </span>
            )}
            <span>
              voxels with r &gt; 0.3 <b>{Math.round(100 * res.pos)} %</b>, r &lt; −0.2 <b>{Math.round(100 * res.neg)} %</b>
            </span>
          </div>
        </>
      )}
      <p className="demo-note">
        Real data: one axial slice (z = +11.5 mm, 4-mm voxels) of fMRIPrep-preprocessed runs from OpenNeuro ds000228, 168 volumes at TR = 2
        s. The seed is the mean of the grey-matter voxels within {RADIUS} mm of the chosen point (all brain voxels if fewer than three are
        grey matter), and the map is each voxel&apos;s Pearson correlation with it, after regressing out the chosen confounds. A single
        slice cannot show the parts of a network above or below it. The participants watched a short film, so regions that both respond to
        it, such as left and right auditory cortex, correlate partly because of the film.
      </p>
    </div>
  );
}
