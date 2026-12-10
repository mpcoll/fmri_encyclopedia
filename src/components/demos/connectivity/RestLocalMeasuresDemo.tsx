/**
 * ALFF, fALFF and ReHo computed in the browser on one axial slice of three real ds000228 runs, as
 * preprocessed or after confound regression, with tissue means and a comparison across the three participants.
 */
import { useMemo, useState } from 'react';
import { Segmented } from '../ui';
import { REST_RUN_OPTIONS, RestLoading, RestSliceMap, useRestRuns, fixed } from './RestParts';
import { localMeasure, tissueMean, type LocalMeasure, type SliceModel } from '../../../lib/fmri/conn-rest';
import { RUN_IDS, type RunId } from '../../../lib/fmri/realruns';
import type { ColormapName } from '../../../lib/dsp/colormaps';

const MEASURES: {
  value: LocalMeasure;
  label: string;
  long: string;
  cmap: ColormapName;
  range: [number, number];
  unit: string;
}[] = [
  {
    value: 'alff',
    label: 'ALFF',
    long: 'ALFF (mean 0.01–0.08 Hz amplitude, % of mean signal)',
    cmap: 'hot',
    range: [0, 0.8],
    unit: '%',
  },
  {
    value: 'falff',
    label: 'fALFF',
    long: 'fALFF (share of the amplitude in 0.01–0.08 Hz)',
    cmap: 'viridis',
    range: [0.2, 0.5],
    unit: '',
  },
  {
    value: 'reho',
    label: 'ReHo',
    long: "ReHo (Kendall's W of each 3 × 3 neighbourhood)",
    cmap: 'viridis',
    range: [0.1, 0.8],
    unit: 'W',
  },
];
const MODELS: { value: SliceModel; label: string }[] = [
  { value: 'none', label: 'As preprocessed' },
  { value: '24P+2P', label: '24P + WM/CSF' },
  { value: '24P+2P+GSR', label: '24P + WM/CSF + GSR' },
];
const TISSUE = ['GM', 'WM', 'CSF'];

export default function RestLocalMeasuresDemo() {
  const runs = useRestRuns();
  const [id, setId] = useState<RunId>('adult-low');
  const [measure, setMeasure] = useState<LocalMeasure>('alff');
  const [model, setModel] = useState<SliceModel>('none');
  const run = runs[id];
  const m = MEASURES.find((x) => x.value === measure)!;
  const values = useMemo(() => (run ? localMeasure(run, measure, model) : null), [run, measure, model]);
  const all = RUN_IDS.map(({ value, label }) => {
    const r = runs[value];
    return {
      value,
      label,
      gm: r ? tissueMean(r, localMeasure(r, measure, model), 1) : NaN,
    };
  });
  const allLoaded = all.every((a) => Number.isFinite(a.gm));

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Measure" options={MEASURES.map(({ value, label }) => ({ value, label }))} value={measure} onChange={setMeasure} />
        <Segmented label="Participant" options={REST_RUN_OPTIONS} value={id} onChange={setId} />
      </div>
      <div className="demo-controls">
        <Segmented label="Signal" options={MODELS} value={model} onChange={setModel} />
      </div>
      {!run || !values ? (
        <RestLoading what="Loading the three real scans (about 1.8 MB)…" />
      ) : (
        <div className="demo-row">
          <RestSliceMap
            run={run}
            values={values}
            colormap={m.cmap}
            vmin={m.range[0]}
            vmax={m.range[1]}
            title={m.long}
            colorbarLabel={m.label}
            note="left = participant's left · top = anterior"
          />
          <div>
            <div className="demo-readout" style={{ display: 'block' }}>
              <div>
                <b>{run.label}</b>, tissue means of {m.label}:
              </div>
              {[1, 2, 3].map((t) => (
                <div key={t}>
                  {TISSUE[t - 1]} <b>{fixed(tissueMean(run, values, t), 3)}</b>
                  {m.unit ? ` ${m.unit}` : ''}
                </div>
              ))}
              <div style={{ marginTop: '0.6rem' }}>Grey-matter mean in each participant (same measure and signal):</div>
              {all.map((a) => (
                <div key={a.value}>
                  {a.label}: <b>{Number.isFinite(a.gm) ? fixed(a.gm, 3) : '…'}</b>
                </div>
              ))}
              {!allLoaded && <div style={{ color: 'var(--text-muted)' }}>loading the other runs…</div>}
            </div>
          </div>
        </div>
      )}
      <p className="demo-note">
        Real data: one axial slice (z = +11.5 mm, 4-mm voxels) of fMRIPrep-preprocessed runs from OpenNeuro ds000228, 168 volumes at TR = 2
        s; the participants watched a short film. The usual ReHo uses the 27 voxels of a 3D neighbourhood; with a single slice this one uses
        the 9 in-plane voxels, and voxels with fewer than 7 brain neighbours are left black. The slice was block-averaged from the original
        voxels to 4 mm, which already averages neighbouring signals, but was not otherwise smoothed. No maps are standardized (z-scored or
        divided by the brain mean), so the participants can be compared in raw units.
      </p>
    </div>
  );
}
