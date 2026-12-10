/**
 * How much data connectivity needs, on real data: each of 155 ds000228 participants' connectivity from the
 * first n volumes is compared with their connectivity from the last 80 volumes of the same run.
 */
import { useEffect, useState } from 'react';
import { LinePlot, Segmented } from '../ui';
import { GroupLoading, SAMPLE_FILTER, sampleOptions, useRealGroup, type SampleId } from '../preproc/RealGroupParts';
import { fixed, useGroupCleaning } from './RestParts';
import { scanLengthPoint, scanLengthReference, type ScanLengthPoint } from '../../../lib/fmri/conn-rest';
import type { RealModel } from '../../../lib/fmri/realgroup';

const LENGTHS = [10, 15, 20, 30, 40, 50, 60, 70, 84];
const REF = 80;
const MODELS: { value: RealModel; label: string }[] = [
  { value: 'drift', label: 'Drift terms only' },
  { value: '24P+2P', label: '24P + WM/CSF' },
];
const cache = new Map<string, ScanLengthPoint[]>();

export default function RestScanLengthDemo() {
  const { group, error } = useRealGroup();
  const [model, setModel] = useState<RealModel>('24P+2P');
  const [sample, setSample] = useState<SampleId>('all');
  const cleaned = useGroupCleaning(group, [model]);
  const key = `${model}|${sample}`;
  const [, setTick] = useState(0);

  // One length per tick (about 50 ms each), so the page stays responsive.
  useEffect(() => {
    if (!group || cleaned < 1 || (cache.get(key)?.length ?? 0) >= LENGTHS.length) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const ref = scanLengthReference(group, model, REF, SAMPLE_FILTER[sample]);
    const pts = cache.get(key) ?? [];
    if (!cache.has(key)) cache.set(key, pts);
    const step = () => {
      if (!live || pts.length >= LENGTHS.length) return;
      pts.push(scanLengthPoint(group, model, LENGTHS[pts.length], ref));
      setTick((t) => t + 1);
      timer = setTimeout(step, 0);
    };
    timer = setTimeout(step, 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [group, cleaned, model, sample, key]);

  if (!group) return <GroupLoading error={error} />;
  const pts = cache.get(key) ?? [];
  const done = pts.length === LENGTHS.length;
  const last = pts[pts.length - 1];
  const first = pts[0];
  const minutes = LENGTHS.map((n) => (n * group.tr) / 60);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Confound model" options={MODELS} value={model} onChange={setModel} />
        <Segmented label="Participants" options={sampleOptions(group)} value={sample} onChange={setSample} />
      </div>
      {!done ? (
        <p className="demo-note" style={{ minHeight: '16rem' }}>
          {cleaned < 1
            ? `Computing: regressing confounds (${Math.round(100 * cleaned)} %)…`
            : `Computing: ${pts.length} of ${LENGTHS.length} scan lengths…`}
        </p>
      ) : (
        <>
          <LinePlot
            x={minutes}
            series={[
              { y: pts.map((p) => p.individual), color: 'var(--accent)' },
              { y: pts.map((p) => p.group), color: 'var(--c-math)' },
            ]}
            dots={pts.flatMap((p) => [
              { x: p.minutes, y: p.individual, color: 'var(--accent)', r: 3 },
              { x: p.minutes, y: p.group, color: 'var(--c-math)', r: 3 },
            ])}
            xDomain={[0, 3]}
            yDomain={[0, 1]}
            height={260}
            xLabel="Data used for the first estimate (minutes)"
            yLabel="Similarity (r between edge sets)"
            title="Connectivity from the first minutes vs the last 2.7 minutes of the run"
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>individual: each participant with themself (mean over participants)</span>
            <span style={{ ['--sw' as string]: 'var(--c-math)' }}>group: group-mean matrix with group-mean matrix</span>
          </div>
          <div className="demo-readout">
            <span>
              individual <b>{fixed(first.individual, 2)}</b> with {fixed(first.minutes * 60, 0)} s → <b>{fixed(last.individual, 2)}</b> with{' '}
              {fixed(last.minutes, 1)} min
            </span>
            <span>
              group <b>{fixed(first.group, 2)}</b> → <b>{fixed(last.group, 2)}</b>
            </span>
            <span>
              participants <b>{group.subjects.filter((s) => !SAMPLE_FILTER[sample] || SAMPLE_FILTER[sample]!(s)).length}</b>
            </span>
          </div>
        </>
      )}
      <p className="demo-note">
        Real data from OpenNeuro ds000228 (40 regions, 780 connections per participant; see the nuisance regression page). The reference is
        the last {REF} volumes ({fixed((REF * group.tr) / 60, 1)} min) of each run; first segments stop at {LENGTHS[LENGTHS.length - 1]}{' '}
        volumes so that the two never overlap. Both halves come from the same session, while the film kept changing, so these numbers
        describe within-session stability, not test–retest reliability across days. A stable artifact (such as a participant&apos;s habitual
        motion) also makes the two halves agree.
      </p>
    </div>
  );
}
