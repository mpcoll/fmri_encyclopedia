/** Global signal regression on real data: ds000228 connectivity before and after adding fMRIPrep's global signal to the confound model. */
import { useState } from 'react';
import { LinePlot, Segmented, fmt } from '../ui';
import RealFcMatrix, { GroupLoading, RealNetworkLegend, SAMPLE_FILTER, sampleOptions, useBenchmarks, useRealGroup, type SampleId } from './RealGroupParts';
import { corr } from '../../../lib/fmri/glm';
import { mean } from '../../../lib/fmri/preproc';
import type { RealBenchmarks } from '../../../lib/fmri/realgroup';

const BINS = Array.from({ length: 29 }, (_, i) => -0.6 + i * 0.05);
function histogram(v: number[]): number[] {
  const h = BINS.map(() => 0);
  for (const x of v) {
    const k = Math.round((x - BINS[0]) / 0.05);
    if (k >= 0 && k < h.length) h[k]++;
  }
  return h.map((c) => (100 * c) / v.length);
}
const zs = (a: ArrayLike<number>) => {
  const m = mean(a);
  const sd = Math.sqrt(mean(Array.from(a, (v) => (v - m) ** 2))) || 1;
  return Array.from(a, (v) => (v - m) / sd);
};
const WHO = {
  low: { id: 'sub-pixar129', label: 'Adult, little motion' },
  moderate: { id: 'sub-pixar047', label: 'Child, moderate' },
  high: { id: 'sub-pixar012', label: 'Child, a lot' },
} as const;

export default function RealGlobalSignalDemo() {
  const { group, error } = useRealGroup();
  const [sample, setSample] = useState<SampleId>('all');
  const [who, setWho] = useState<keyof typeof WHO>('high');
  const opts = { include: SAMPLE_FILTER[sample] };
  const res = useBenchmarks(group, [
    { key: `24P+2P|${sample}`, model: '24P+2P', opts },
    { key: `24P+2P+GSR|${sample}`, model: '24P+2P+GSR', opts },
  ]);
  if (!group) return <GroupLoading error={error} />;
  const before = res[`24P+2P|${sample}`];
  const after = res[`24P+2P+GSR|${sample}`];
  const dmnDan = group.edges.flatMap((e, k) => {
    const a = group.rois[e.i].net;
    const b = group.rois[e.j].net;
    return (a === 'DefaultMode' && b === 'DorsalAttention') || (a === 'DorsalAttention' && b === 'DefaultMode') ? [k] : [];
  });
  const dd = (b: RealBenchmarks) => mean(dmnDan.map((k) => b.meanFc[k]));
  const s = group.subjects.find((x) => x.id === WHO[who].id)!;
  const gs = zs(s.conf.global_signal);
  const t = Array.from({ length: s.nVol }, (_, i) => i * group.tr);
  const fdMax = Math.max(1, ...s.fd);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Participants" options={sampleOptions(group)} value={sample} onChange={setSample} />
      </div>
      {before && after ? (
        <>
          <div className="demo-row">
            <RealFcMatrix group={group} edges={before.meanFc} title="Before GSR (24P + WM/CSF)" note={`mean r ${fmt(before.meanR, 2)}`} />
            <RealFcMatrix group={group} edges={after.meanFc} title="After GSR" note={`mean r ${fmt(after.meanR, 2)}`} />
          </div>
          <RealNetworkLegend group={group} />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--c-math)' }}>before GSR</span>
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>after GSR</span>
          </div>
          <div className="demo-readout">
            <span>
              default–dorsal attention r <b>{fmt(dd(before), 2)}</b> → <b>{fmt(dd(after), 2)}</b>
            </span>
            <span>
              negative edges <b>{Math.round(100 * before.pctNegative)} %</b> → <b>{Math.round(100 * after.pctNegative)} %</b>
            </span>
            <span>
              within − between network r <b>{fmt(before.separation, 2)}</b> → <b>{fmt(after.separation, 2)}</b>
            </span>
            <span>
              edges with significant QC-FC <b>{Math.round(100 * before.pctSig)} %</b> → <b>{Math.round(100 * after.pctSig)} %</b>
            </span>
            <span>
              QC-FC vs distance r <b>{fmt(before.distanceDependence, 2)}</b> → <b>{fmt(after.distanceDependence, 2)}</b>
            </span>
          </div>
        </>
      ) : (
        <p className="demo-note" style={{ minHeight: '20rem' }}>
          Computing connectivity before and after GSR…
        </p>
      )}
      <div className="demo-controls">
        <Segmented label="Global signal of" options={Object.entries(WHO).map(([value, w]) => ({ value: value as keyof typeof WHO, label: w.label }))} value={who} onChange={setWho} />
      </div>
      <div className="demo-row">
        {before && after ? (
          <LinePlot
            x={BINS}
            series={[
              { y: histogram(before.meanFc), color: 'var(--c-math)' },
              { y: histogram(after.meanFc), color: 'var(--accent)' },
            ]}
            vlines={[{ x: 0 }]}
            width={400}
            height={200}
            xLabel="Group-mean correlation"
            yLabel="% of edges"
            title="Distribution of edge correlations"
          />
        ) : (
          <div />
        )}
        <LinePlot
          x={t}
          series={[
            { y: gs, color: 'var(--text)' },
            { y: s.fd.map((v) => (4 * v) / fdMax - 4), color: 'var(--c-pitfall)' },
          ]}
          yDomain={[-4, 4]}
          width={400}
          height={220}
          xLabel="Time (s)"
          yLabel="Global signal (z)"
          title={`Global signal and FD (r = ${fmt(corr(gs, s.fd), 2)})`}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text)' }}>global signal</span>
        <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>
          FD (bottom band, scaled to its maximum of {fmt(fdMax, 2)} mm; mean {fmt(s.meanFd, 2)} mm)
        </span>
      </div>
      <p className="demo-note">
        Real data from OpenNeuro ds000228 (fMRIPrep 21.0.2; see the nuisance regression page). The global signal is
        fMRIPrep&apos;s mean over the brain mask. Values after an arrow are after adding it to a model with the 24 motion
        parameters, the mean WM and CSF signals and the cosine drift terms. The participants watched a film, so part of what all
        regions share is driven by the film itself.
      </p>
    </div>
  );
}
