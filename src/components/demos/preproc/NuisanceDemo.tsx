/** Nuisance regression: confound models applied to a simulated resting-state group, with the QC-FC benchmarks of Ciric et al. (2017). */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, fmt } from '../ui';
import FcMatrix, { NetworkLegend } from './FcMatrix';
import ArenaBar from './ArenaBar';
import { EDGES, MODEL_LABELS, benchmark, cachedGroup, criticalR, type ConfoundModel } from '../../../lib/fmri/connectivity';

const MODELS: ConfoundModel[] = ['none', '6P', '24P', '24P+WM/CSF', 'aCompCor', '36P'];

export default function NuisanceDemo() {
  const [model, setModel] = useState<ConfoundModel>('24P');
  const group = useMemo(() => cachedGroup(), []);
  const all = useMemo(() => Object.fromEntries(MODELS.map((m) => [m, benchmark(group, m)])) as Record<ConfoundModel, ReturnType<typeof benchmark>>, [group]);
  const b = all[model];
  const rc = criticalR(group.length);
  const dists = EDGES.map((e) => e.dist);
  const xMax = Math.ceil(Math.max(...dists) / 20) * 20;

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Confound model" options={MODELS.map((m) => ({ value: m, label: MODEL_LABELS[m] }))} value={model} onChange={setModel} />
      </div>
      <div className="demo-row">
        <div>
          <FcMatrix edges={b.meanFc} title="Group-mean connectivity" note={`mean r over all edges ${fmt(b.meanR, 2)}`} />
          <NetworkLegend />
        </div>
        <LinePlot
          x={[0, xMax]}
          series={[
            { y: [0, 0], color: 'var(--text-muted)' },
            { y: [rc, rc], color: 'var(--c-pitfall)', dashed: true },
            { y: [-rc, -rc], color: 'var(--c-pitfall)', dashed: true },
          ]}
          dots={b.qcfc.map((q, k) => ({ x: dists[k], y: q, color: EDGES[k].within ? 'var(--c-decide)' : 'var(--c-math)' }))}
          xDomain={[0, xMax]}
          yDomain={[-0.8, 0.8]}
          width={400}
          height={330}
          xLabel="Distance between regions (mm)"
          yLabel="QC-FC (r with mean FD)"
          title="Motion–connectivity relationship per edge"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>within-network edge</span>
        <span style={{ ['--sw' as string]: 'var(--c-math)' }}>between-network edge</span>
        <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>p = 0.05 (uncorrected)</span>
      </div>
      <div className="demo-readout">
        <span>
          edges with significant QC-FC <b>{Math.round(100 * b.pctSig)} %</b>
        </span>
        <span>
          median |QC-FC| <b>{fmt(b.medianAbsQcfc, 2)}</b>
        </span>
        <span>
          QC-FC vs distance r <b>{fmt(b.distanceDependence, 2)}</b>
        </span>
        <span>
          within − between network r <b>{fmt(b.separation, 2)}</b>
        </span>
        <span>
          regressors (degrees of freedom lost) <b>{b.dofLost}</b> of {group[0].nVol}
        </span>
      </div>
      <div className="arena-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        {MODELS.map((m) => (
          <div key={m} className="arena-card" style={m === model ? { outline: '2px solid var(--accent)' } : undefined}>
            <h5>{MODEL_LABELS[m]}</h5>
            <div>
              QC-FC significant <b>{Math.round(100 * all[m].pctSig)} %</b>
            </div>
            <ArenaBar value={all[m].pctSig} max={1} color="var(--c-pitfall)" />
            <div>
              regressors <b>{all[m].dofLost}</b>
            </div>
            <ArenaBar value={all[m].dofLost} max={40} color="var(--c-decide)" />
          </div>
        ))}
      </div>
      <p className="demo-note">
        Forty simulated participants, ten minutes of rest each (300 volumes, TR 2 s), with mean framewise displacement from about 0.03 to
        0.55 mm. Sixteen regions in four networks; motion produces signal changes that follow the realignment parameters and their squares,
        plus a widespread signal drop after each abrupt movement, and deep breaths lower the grey-matter signal. Motion is unrelated to
        the true connectivity, so any QC-FC correlation is artifact; without artifacts only a few percent of edges reach significance by chance.
        6P: realignment parameters; 24P: plus derivatives and squares; WM/CSF: mean white-matter and CSF signals; aCompCor: five principal
        components each from white matter and CSF; 36P: 24P plus WM, CSF and global signals with their derivatives and squares.
      </p>
    </div>
  );
}
