/**
 * Motion and connectivity on real data: the 155 ds000228 participants are split at the median of mean
 * framewise displacement, and the two halves' connectivity is compared edge by edge, against edge length.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented } from '../ui';
import { GroupLoading, useRealGroup } from '../preproc/RealGroupParts';
import { fixed, useGroupCleaning } from './RestParts';
import { binMeans, motionSplit } from '../../../lib/fmri/conn-rest';
import type { RealModel, RealSubject } from '../../../lib/fmri/realgroup';

type Comparison = 'all' | 'children' | 'childrenAge' | 'adults';
const COMPARISONS: { value: Comparison; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'children', label: 'Children only' },
  { value: 'childrenAge', label: 'Children, FD adjusted for age' },
  { value: 'adults', label: 'Adults only' },
];
const FILTER: Record<Comparison, ((s: RealSubject) => boolean) | undefined> = {
  all: undefined,
  children: (s) => s.group === 'child',
  childrenAge: (s) => s.group === 'child',
  adults: (s) => s.group === 'adult',
};
const MODELS: { value: RealModel; label: string }[] = [
  { value: 'drift', label: 'Drift only' },
  { value: '24P+2P', label: '24P + WM/CSF' },
  { value: '36P', label: '36P' },
  { value: '24P+2P+GSR', label: '24P + WM/CSF + GSR' },
];
const BIN_EDGES = [0, 25, 50, 75, 100, 125, 150, 175];
const HIGH = 'var(--c-pitfall)';
const LOW = 'var(--accent)';

export default function RestMotionFcDemo() {
  const { group, error } = useRealGroup();
  const [model, setModel] = useState<RealModel>('drift');
  const [cmp, setCmp] = useState<Comparison>('all');
  const cleaned = useGroupCleaning(group, [model]);
  const res = useMemo(
    () => (group && cleaned >= 1 ? motionSplit(group, model, FILTER[cmp], cmp === 'childrenAge') : null),
    [group, cleaned, model, cmp],
  );
  if (!group) return <GroupLoading error={error} />;
  const dist = group.edges.map((e) => e.dist);
  const binned = res ? binMeans(dist, res.delta, BIN_EDGES) : [];
  const centres = BIN_EDGES.slice(0, -1).map((b, k) => (b + BIN_EDGES[k + 1]) / 2);
  const half = (i: number) => (!res ? 'none' : res.high.includes(i) ? 'high' : res.low.includes(i) ? 'low' : 'none');
  const fdMax = Math.max(...group.subjects.map((s) => s.meanFd));

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Compare" options={COMPARISONS} value={cmp} onChange={setCmp} />
        <Segmented label="Confound model" options={MODELS} value={model} onChange={setModel} />
      </div>
      {!res ? (
        <p className="demo-note" style={{ minHeight: '18rem' }}>
          Computing: regressing confounds for 155 participants ({Math.round(100 * cleaned)} %)…
        </p>
      ) : (
        <>
          <div className="demo-row">
            <LinePlot
              x={centres}
              series={[{ y: binned, color: 'var(--text)' }]}
              dots={res.delta.map((d, e) => ({
                x: dist[e],
                y: d,
                color: 'var(--c-math)',
                r: 1.3,
              }))}
              xDomain={[0, 175]}
              yDomain={[-0.3, 0.5]}
              width={400}
              height={260}
              xLabel="Distance between regions (mm)"
              yLabel="Δ connectivity (z)"
              title="High- minus low-motion half, per connection"
            />
            <LinePlot
              x={[0, 40]}
              series={[]}
              dots={group.subjects.map((s, i) => {
                const h = half(i);
                return {
                  x: s.age,
                  y: s.meanFd,
                  color: h === 'high' ? HIGH : h === 'low' ? LOW : 'var(--text-muted)',
                  r: h === 'none' ? 1.6 : 2.6,
                };
              })}
              xDomain={[0, 40]}
              yDomain={[0, Math.ceil(fdMax * 10) / 10]}
              width={400}
              height={260}
              xLabel="Age (years)"
              yLabel="Mean FD (mm)"
              title="Who is in each half"
            />
          </div>
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--c-math)' }}>one connection (780)</span>
            <span style={{ ['--sw' as string]: 'var(--text)' }}>mean in 25-mm bins</span>
            <span style={{ ['--sw' as string]: HIGH }}>high-motion half</span>
            <span style={{ ['--sw' as string]: LOW }}>low-motion half</span>
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>not in this comparison</span>
          </div>
          <div className="demo-readout">
            <span>
              high vs low half: n <b>{res.nHigh}</b> / <b>{res.nLow}</b>, mean FD <b>{fixed(res.fdHigh, 2)}</b> vs{' '}
              <b>{fixed(res.fdLow, 2)} mm</b>, mean age <b>{fixed(res.ageHigh, 1)}</b> vs <b>{fixed(res.ageLow, 1)} y</b>
            </span>
            <span>
              Δ connectivity vs distance r <b>{fixed(res.distanceR, 2)}</b>
            </span>
            <span>
              mean Δ: connections &lt; 50 mm <b>{fixed(res.short, 3)}</b>, &gt; 100 mm <b>{fixed(res.long, 3)}</b>
            </span>
          </div>
        </>
      )}
      <p className="demo-note">
        Real data from OpenNeuro ds000228: 122 children aged 3 to 12 and 33 adults watching a short film (fMRIPrep, 40 regions; see the
        nuisance regression page). Each participant&apos;s correlations are Fisher-transformed; Δ is the mean of the high-motion half minus
        the mean of the low-motion half. &quot;Adjusted for age&quot; splits the children at the median of their mean FD after regressing it
        on age, so that the two halves have the same mean age. No volumes are censored here.
      </p>
    </div>
  );
}
