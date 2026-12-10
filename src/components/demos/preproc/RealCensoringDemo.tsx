/** Censoring on real data: FD and DVARS thresholds on one ds000228 participant, and the group-level trade-off between residual motion artifact and participants lost. */
import { useMemo, useState } from 'react';
import { Checkbox, Segmented, Slider, fmt } from '../ui';
import CarpetPlot from './CarpetPlot';
import { BenchCard, GroupLoading, useBenchmarks, useRealGroup } from './RealGroupParts';
import { NET_COLORS, NET_LABELS, realCensorMask, realClean } from '../../../lib/fmri/realgroup';
import { mean } from '../../../lib/fmri/preproc';

const BASE = '24P+2P' as const;
const MIN_VOLS = 120; // 4 minutes at TR 2 s
const WHO = {
  low: { id: 'sub-pixar129', label: 'Adult, little motion' },
  moderate: { id: 'sub-pixar047', label: 'Child, moderate' },
  high: { id: 'sub-pixar012', label: 'Child, a lot' },
} as const;

export default function RealCensoringDemo() {
  const { group, error } = useRealGroup();
  const [who, setWho] = useState<keyof typeof WHO>('high');
  const [fdThr, setFdThr] = useState(0.5);
  const [useDv, setUseDv] = useState(false);
  const [dvThr, setDvThr] = useState(1.5);
  const [expand, setExpand] = useState(true);
  const [minSeg, setMinSeg] = useState(true);
  const opts = { fdThr, dvThr: useDv ? dvThr : null, before: expand ? 1 : 0, after: expand ? 2 : 0, minSegment: minSeg ? 5 : 0 };
  const cKey = `${BASE}|cens|${fdThr}|${useDv ? dvThr : '-'}|${expand}|${minSeg}`;
  const res = useBenchmarks(group, [
    { key: cKey, model: BASE, opts: { censor: opts, minVolumes: MIN_VOLS } },
    { key: `${BASE}|all`, model: BASE },
  ]);
  const cens = res[cKey];
  const same = useBenchmarks(group, cens ? [{ key: `${cKey}|same`, model: BASE, opts: { include: (s) => cens.includedIds.has(s.id) } }] : [])[`${cKey}|same`];

  const s = group?.subjects.find((x) => x.id === WHO[who].id);
  const carpet = useMemo(() => {
    if (!group || !s) return null;
    // Region series after the base model, ordered by network, each scaled to unit variance.
    const clean = realClean(s, BASE);
    const data = new Float64Array(clean.length * s.nVol);
    clean.forEach((y, r) => {
      const m = mean(y);
      const sd = Math.sqrt(mean(Array.from(y, (v) => (v - m) ** 2))) || 1;
      for (let t = 0; t < s.nVol; t++) data[r * s.nVol + t] = (y[t] - m) / sd;
    });
    const groups = group.nets.map((n) => ({ label: NET_LABELS[n] ?? n, rows: group.rois.filter((r) => r.net === n).length, color: NET_COLORS[n] ?? 'gray' }));
    return { data, rows: clean.length, cols: s.nVol, groups };
  }, [group, s]);

  if (!group || !s || !carpet) return <GroupLoading error={error} />;
  const keep = realCensorMask(s, opts);
  const nKeep = keep.filter(Boolean).length;
  const n = group.subjects.length;

  return (
    <div>
      <CarpetPlot
        traces={[
          { y: s.fd, label: 'FD', unit: 'mm', threshold: fdThr, domain: [0, 1.5], color: 'var(--c-pitfall)' },
          { y: s.dvars, label: 'DVARS', unit: 'standardized', threshold: useDv ? dvThr : undefined, domain: [0, 4], color: 'var(--accent)' },
        ]}
        carpet={carpet.data}
        rows={carpet.rows}
        cols={carpet.cols}
        groups={carpet.groups}
        tr={group.tr}
        marked={keep.map((k) => !k)}
      />
      <div className="demo-controls">
        <Segmented label="Participant" options={Object.entries(WHO).map(([value, w]) => ({ value: value as keyof typeof WHO, label: w.label }))} value={who} onChange={setWho} />
        <Slider label="FD threshold" unit="mm" min={0.1} max={1} step={0.05} value={fdThr} onChange={setFdThr} format={(v) => fmt(v, 2)} />
        <Checkbox label="Also censor on DVARS" checked={useDv} onChange={setUseDv} />
        {useDv && <Slider label="DVARS threshold" unit="standardized" min={1.2} max={4} step={0.1} value={dvThr} onChange={setDvThr} format={(v) => fmt(v, 1)} />}
        <Checkbox label="Censor 1 volume before and 2 after" checked={expand} onChange={setExpand} />
        <Checkbox label="Drop segments shorter than 5 volumes" checked={minSeg} onChange={setMinSeg} />
      </div>
      <div className="demo-readout">
        <span>
          this participant: mean FD <b>{fmt(s.meanFd, 2)} mm</b>, censored <b>{s.nVol - nKeep}</b> of {s.nVol} volumes, left{' '}
          <b>{fmt((nKeep * group.tr) / 60, 2)} min</b>
          {nKeep < MIN_VOLS ? ' (excluded: less than 4 min)' : ''}
        </span>
      </div>
      <div className="arena-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <BenchCard title="Regression only (24P + WM/CSF)" b={res[`${BASE}|all`]} nTotal={n} />
        <BenchCard title="Regression + censoring" b={cens} nTotal={n} highlight />
        <BenchCard title="Regression only, same participants as with censoring" b={same} nTotal={n} />
      </div>
      <p className="demo-note">
        Real data from OpenNeuro ds000228 (fMRIPrep 21.0.2; see the nuisance regression page). The carpet shows the 40 region
        series of one participant after regressing out the 24 motion parameters, the mean WM and CSF signals and the cosine drift
        terms, grouped by network; shaded volumes are censored. DVARS is fMRIPrep&apos;s standardized DVARS, scaled so that it
        would be about 1 if the noise were temporally independent; in these data the median volume of the median participant
        is at 1.46. Censored volumes are left out of the regression and of the correlations, which is equivalent to adding one spike
        regressor per volume. Participants with less than 4 minutes (120 volumes) left are excluded (Parkes et al., 2018). The
        third card applies regression alone to the participants who survive censoring, to separate the effect of removing volumes
        from the effect of removing people.
      </p>
    </div>
  );
}
