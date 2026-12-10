/**
 * Pearson, sample partial and Ledoit–Wolf partial correlation on real ds000228 runs (40 regions, 168 volumes):
 * one participant at a time, or the mean of all 155, with the split-half agreement of each estimator.
 */
import { useMemo, useState } from 'react';
import { Segmented, fmt } from '../ui';
import { GroupLoading, RealNetworkLegend, useRealGroup } from '../preproc/RealGroupParts';
import { MatrixView, Progress, Wide, useSteps } from './NetParts';
import { realEstimatorSteps } from './estimatorSteps';
import {
  correlation,
  covariance,
  ledoitWolf,
  partialFromCov,
  pearson,
  standardizeSeries,
  upper,
  type Mat,
} from '../../../lib/fmri/conn-net';
import { realClean } from '../../../lib/fmri/realgroup';

const WHO = {
  low: { id: 'sub-pixar129', label: 'Adult, little motion' },
  moderate: { id: 'sub-pixar047', label: 'Child, moderate motion' },
  high: { id: 'sub-pixar012', label: 'Child, a lot of motion' },
  group: { id: '', label: 'Mean of 155' },
} as const;
type Who = keyof typeof WHO;

function estimators(x: Float64Array[]): {
  r: Mat;
  p: Mat | null;
  lw: Mat | null;
  shrink: number;
} {
  const lw = ledoitWolf(x);
  return {
    r: correlation(x),
    p: partialFromCov(covariance(x)),
    lw: partialFromCov(lw.cov),
    shrink: lw.shrinkage,
  };
}

export default function RealEstimatorsDemo() {
  const { group, error } = useRealGroup();
  const [who, setWho] = useState<Who>('moderate');
  const single = useMemo(() => {
    if (!group || who === 'group') return null;
    const s = group.subjects.find((x) => x.id === WHO[who].id)!;
    const x = standardizeSeries(realClean(s, '24P+2P'));
    const cut = Math.floor(x[0].length / 2);
    const full = estimators(x);
    const a = estimators(x.map((v) => v.slice(0, cut)));
    const b = estimators(x.map((v) => v.slice(cut)));
    const half = (k: 'r' | 'p' | 'lw') => (a[k] && b[k] ? pearson(upper(a[k]!), upper(b[k]!)) : NaN);
    return {
      s,
      full,
      rel: { r: half('r'), p: half('p'), lw: half('lw') },
      cut,
    };
  }, [group, who]);
  const { value: all, progress } = useSteps(group && who === 'group' ? 'realEstimators' : null, () => realEstimatorSteps(group!));
  if (!group) return <GroupLoading error={error} />;

  const opts = (Object.keys(WHO) as Who[]).map((value) => ({
    value,
    label: WHO[value].label,
  }));
  let body;
  if (single) {
    const { full, rel, s, cut } = single;
    body = (
      <>
        <div className="demo-row three">
          <MatrixView M={full.r} group={group} title="Pearson correlation" note={`split-half r ${fmt(rel.r, 2)}`} vmax={0.8} label="r" />
          <MatrixView
            M={full.p!}
            group={group}
            title="Partial correlation (sample)"
            note={`split-half r ${fmt(rel.p, 2)}`}
            vmax={0.4}
            label="partial r"
          />
          <MatrixView
            M={full.lw!}
            group={group}
            title="Partial correlation (Ledoit–Wolf)"
            note={`split-half r ${fmt(rel.lw, 2)}`}
            vmax={0.4}
            label="partial r"
          />
        </div>
        <div className="demo-readout">
          <span>
            {s.id}, {s.group === 'adult' ? 'adult' : `child aged ${fmt(s.age, 2)}`}, mean FD <b>{fmt(s.meanFd, 2)} mm</b>
          </span>
          <span>
            Ledoit–Wolf shrinkage <b>{fmt(full.shrink, 2)}</b> (whole run); halves of {cut} volumes each
          </span>
        </div>
      </>
    );
  } else if (all) {
    const r = all.results;
    const sh = [...all.shrinkage].sort((a, b) => a - b);
    body = (
      <>
        <div className="demo-row three">
          <MatrixView
            M={r.pearson.mean}
            group={group}
            title="Pearson correlation"
            note={`split-half r ${fmt(r.pearson.reliability, 2)}`}
            vmax={0.6}
            label="r"
          />
          <MatrixView
            M={r.partial.mean}
            group={group}
            title="Partial correlation (sample)"
            note={`split-half r ${fmt(r.partial.reliability, 2)}`}
            vmax={0.25}
            label="partial r"
          />
          <MatrixView
            M={r.lw.mean}
            group={group}
            title="Partial correlation (Ledoit–Wolf)"
            note={`split-half r ${fmt(r.lw.reliability, 2)}`}
            vmax={0.25}
            label="partial r"
          />
        </div>
        <div className="demo-readout">
          <span>
            Ledoit–Wolf shrinkage: median <b>{fmt(sh[Math.floor(sh.length / 2)], 2)}</b> (range {fmt(sh[0], 2)}–{fmt(sh[sh.length - 1], 2)})
            on the whole run
          </span>
          <span>split-half r is the mean over participants; halves of {all.nVolHalf} volumes</span>
        </div>
      </>
    );
  } else
    body = <Progress progress={progress} what="Cleaning and estimating 155 participants (three estimators, whole run and both halves)…" />;

  return (
    <div>
      <div className="demo-controls">
        <Wide>
          <Segmented label="Participant" options={opts} value={who} onChange={setWho} />
        </Wide>
      </div>
      {body}
      <RealNetworkLegend group={group} />
      <p className="demo-note">
        Real data from OpenNeuro ds000228 (fMRIPrep; 40 regions of the Seitzman atlas, 8 per network) after regressing the 24 motion
        parameters, the mean white-matter and CSF signals and the cosine drift terms. The participants watched a short animated film, so
        these are not resting-state scans. Split-half r is the correlation between the edges estimated from the first and the second half of
        the same run. Note the colour scales: partial correlations are smaller than full ones.
      </p>
    </div>
  );
}
