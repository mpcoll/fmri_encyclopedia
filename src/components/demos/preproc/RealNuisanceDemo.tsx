/** Nuisance regression on real data: confound models applied to 155 fMRIPrep runs of OpenNeuro ds000228, scored with QC-FC. */
import { useState } from 'react';
import { LinePlot, Segmented, fmt } from '../ui';
import ArenaBar from './ArenaBar';
import RealFcMatrix, { GroupLoading, RealNetworkLegend, SAMPLE_FILTER, sampleOptions, useBenchmarks, useRealGroup, type SampleId } from './RealGroupParts';
import { REAL_MODEL_LABELS, qcfcCritical, type RealModel } from '../../../lib/fmri/realgroup';

const MODELS: RealModel[] = ['drift', '6P', '24P', '24P+2P', 'aCompCor', '36P'];

export default function RealNuisanceDemo() {
  const { group, error } = useRealGroup();
  const [model, setModel] = useState<RealModel>('24P');
  const [sample, setSample] = useState<SampleId>('all');
  const key = (m: RealModel) => `${m}|${sample}`;
  const jobs = [model, ...MODELS.filter((m) => m !== model)].map((m) => ({ key: key(m), model: m, opts: { include: SAMPLE_FILTER[sample] } }));
  const res = useBenchmarks(group, jobs);
  if (!group) return <GroupLoading error={error} />;
  const b = res[key(model)];
  const nTotal = group.subjects.filter((s) => !SAMPLE_FILTER[sample] || SAMPLE_FILTER[sample]!(s)).length;
  const rc = qcfcCritical(nTotal);
  const dists = group.edges.map((e) => e.dist);
  const xMax = Math.ceil(Math.max(...dists) / 20) * 20;

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Confound model" options={MODELS.map((m) => ({ value: m, label: REAL_MODEL_LABELS[m] }))} value={model} onChange={setModel} />
        <Segmented label="Participants" options={sampleOptions(group)} value={sample} onChange={setSample} />
      </div>
      {!b ? (
        <p className="demo-note" style={{ minHeight: '20rem' }}>
          Computing connectivity for {nTotal} participants…
        </p>
      ) : (
        <>
          <div className="demo-row">
            <div>
              <RealFcMatrix group={group} edges={b.meanFc} title="Group-mean connectivity" note={`mean r over all edges ${fmt(b.meanR, 2)}`} />
              <RealNetworkLegend group={group} />
            </div>
            <LinePlot
              x={[0, xMax]}
              series={[
                { y: [0, 0], color: 'var(--text-muted)' },
                { y: [rc, rc], color: 'var(--c-pitfall)', dashed: true },
                { y: [-rc, -rc], color: 'var(--c-pitfall)', dashed: true },
              ]}
              dots={b.qcfc.map((q, k) => ({ x: dists[k], y: q, r: 2.2, color: group.edges[k].within ? 'var(--c-decide)' : 'var(--c-math)' }))}
              xDomain={[0, xMax]}
              yDomain={[-0.6, 0.6]}
              width={400}
              height={330}
              xLabel="Distance between regions (mm)"
              yLabel="QC-FC (partial r with mean FD)"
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
              negative edges <b>{Math.round(100 * b.pctNegative)} %</b>
            </span>
            <span>
              regressors <b>{Math.round(b.meanRegressors)}</b> of about 168 volumes
            </span>
          </div>
        </>
      )}
      <div className="arena-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {MODELS.map((m) => {
          const r = res[key(m)];
          return (
            <div key={m} className="arena-card" style={m === model ? { outline: '2px solid var(--accent)' } : undefined}>
              <h5>{REAL_MODEL_LABELS[m]}</h5>
              {r ? (
                <>
                  <div>
                    QC-FC significant <b>{Math.round(100 * r.pctSig)} %</b>
                  </div>
                  <ArenaBar value={Math.round(1000 * r.pctSig) / 1000} max={0.6} color="var(--c-pitfall)" />
                  <div>
                    mean r <b>{fmt(r.meanR, 2)}</b>
                  </div>
                  <div>
                    regressors <b>{Math.round(r.meanRegressors)}</b>
                  </div>
                  <ArenaBar value={Math.round(r.meanRegressors)} max={45} color="var(--c-decide)" />
                </>
              ) : (
                <div style={{ color: 'var(--text-muted)' }}>computing…</div>
              )}
            </div>
          );
        })}
      </div>
      <p className="demo-note">
        Real data: OpenNeuro ds000228 (Richardson et al., 2018; public domain, PDDL), 122 children aged 3 to 12 and 33 adults
        watching a 5.6-minute animated film (168 volumes, TR 2 s), preprocessed with fMRIPrep 21.0.2 by the OpenNeuro team. Each
        series is the mean of the fsaverage5 surface vertices within 8 mm of one of 40 regions of the Seitzman et al. (2020)
        atlas, 8 in each of five networks. The regressors are fMRIPrep&apos;s confounds: every model also includes its 4 cosine
        drift terms (period ≥ 128 s). QC-FC is the partial correlation, across participants, between each edge&apos;s strength and
        mean framewise displacement, controlling for age and sex. 6P: realignment parameters; 24P: plus derivatives and squares;
        WM/CSF: mean white-matter and CSF signals; aCompCor: 6P plus 5 principal components each from white matter and CSF;
        36P: 24P plus WM, CSF and global signals with their derivatives and squares.
      </p>
    </div>
  );
}
