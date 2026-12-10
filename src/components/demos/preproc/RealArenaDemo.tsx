/** Denoising arena on real data: six strategies applied to the same 155 ds000228 runs and scored on the Ciric/Parkes benchmarks. */
import { useState } from 'react';
import { Checkbox, Segmented, Slider, fmt } from '../ui';
import { BenchCard, GroupLoading, SAMPLE_FILTER, sampleOptions, useBenchmarks, useRealGroup, type Job, type SampleId } from './RealGroupParts';
import type { RealModel, RealSubject } from '../../../lib/fmri/realgroup';

const STRATS: { id: string; model: RealModel; label: string; detail: string; color: string; censor?: boolean }[] = [
  { id: 'p24', model: '24P', label: '24P', detail: 'Motion parameters, derivatives and squares.', color: 'var(--text-muted)' },
  { id: 'p24wc', model: '24P+2P', label: '24P + WM/CSF', detail: 'Adds the mean white-matter and CSF signals (2P).', color: 'var(--c-math)' },
  { id: 'acc', model: 'aCompCor', label: '6P + aCompCor', detail: 'Motion parameters and 5 principal components each of white matter and CSF.', color: 'var(--c-choose)' },
  { id: 'aroma', model: 'AROMA+2P', label: 'ICA-AROMA + WM/CSF', detail: 'Non-aggressive removal of the components ICA-AROMA classified as motion, then WM and CSF means.', color: 'var(--c-decide)' },
  { id: 'gsr', model: '24P+2P+GSR', label: '24P + WM/CSF + GSR', detail: 'Adds the global signal.', color: 'var(--accent)' },
  { id: 'cens', model: '24P+2P', label: '24P + WM/CSF + censoring', detail: 'Also censors high-motion volumes (1 before, 2 after, segments < 5 dropped).', color: 'var(--c-pitfall)', censor: true },
];
const EXCL = 0.25;

export default function RealArenaDemo() {
  const { group, error } = useRealGroup(true);
  const [sample, setSample] = useState<SampleId>('all');
  const [fdThr, setFdThr] = useState(0.5);
  const [exclude, setExclude] = useState(false);
  const f = SAMPLE_FILTER[sample];
  const include = (s: RealSubject) => (!f || f(s)) && (!exclude || s.meanFd <= EXCL);
  const tag = `${sample}|${exclude}`;
  const jobs: Job[] = STRATS.map((st) => ({
    key: `${st.model}|${tag}|${st.censor ? `cens${fdThr}` : ''}`,
    model: st.model,
    opts: { include, censor: st.censor ? { fdThr, before: 1, after: 2, minSegment: 5 } : null },
  }));
  const res = useBenchmarks(group, jobs);
  if (!group) return <GroupLoading error={error} />;
  const inSample = group.subjects.filter((s) => !f || f(s));
  const nHigh = inSample.filter((s) => s.meanFd > EXCL).length;
  const nTotal = inSample.length;

  return (
    <div>
      <div className="arena-grid">
        {STRATS.map((st, k) => (
          <BenchCard key={st.id} title={st.label} b={res[jobs[k].key]} nTotal={nTotal} color={st.color}>
            <p style={{ fontSize: '0.75rem', margin: '0 0 0.4rem', color: 'var(--text-muted)' }}>{st.detail}</p>
          </BenchCard>
        ))}
      </div>
      <div className="demo-controls">
        <Segmented label="Participants" options={sampleOptions(group)} value={sample} onChange={setSample} />
        <Slider label="Censoring threshold (FD)" unit="mm" min={0.2} max={0.9} step={0.1} value={fdThr} onChange={setFdThr} format={(v) => fmt(v, 1)} />
        <Checkbox label={`Exclude participants with mean FD > ${EXCL} mm (${nHigh} of ${nTotal})`} checked={exclude} onChange={setExclude} />
      </div>
      <p className="demo-note">
        Real data from OpenNeuro ds000228 (fMRIPrep 21.0.2; see the nuisance regression page): 40 regions, 780 connections. QC-FC
        is the share of connections whose strength correlates (p &lt; 0.05, uncorrected) with mean framewise displacement across
        participants, controlling for age and sex (5 % expected by chance); distance dependence is the correlation between those
        QC-FC values and the distance between regions. Every strategy also includes the cosine drift terms. ICA-AROMA uses
        fMRIPrep&apos;s MELODIC components and noise classification; its degrees of freedom lost count the removed components, and
        its WM and CSF signals are cleaned with the same components before being regressed out, as fMRIPrep&apos;s documentation
        recommends. Participants with less than
        4 minutes left after censoring are dropped.
      </p>
    </div>
  );
}
