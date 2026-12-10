/** Censoring: FD and DVARS thresholds on one participant's carpet plot, and the group-level trade-off between residual motion artifact and data lost. */
import { useMemo, useState } from 'react';
import { Checkbox, Segmented, Slider, fmt } from '../ui';
import CarpetPlot from './CarpetPlot';
import { benchmark, cachedGroup, censorMask, confounds, relativeDvars, subjectCarpet } from '../../../lib/fmri/connectivity';
import { constant } from '../../../lib/fmri/glm';
import { makeResidualizer } from '../../../lib/fmri/preproc';

const BASE = '24P+WM/CSF' as const;
const MIN_VOLS = 150; // 5 minutes at TR 2 s
const WHO = { low: 8, moderate: 27, high: 37 } as const;

export default function CensoringDemo() {
  const [who, setWho] = useState<keyof typeof WHO>('moderate');
  const [fdThr, setFdThr] = useState(0.5);
  const [useDv, setUseDv] = useState(false);
  const [dvThr, setDvThr] = useState(1.5);
  const [expand, setExpand] = useState(true);
  const [minSeg, setMinSeg] = useState(false);

  const group = useMemo(() => cachedGroup(), []);
  const dvarsAll = useMemo(() => group.map((s) => relativeDvars(s.gm)), [group]);
  const s = group[WHO[who]];
  const dv = dvarsAll[WHO[who]];
  const opts = { fdThr, dvThr: useDv ? dvThr : null, before: expand ? 1 : 0, after: expand ? 2 : 0, minSegment: minSeg ? 5 : 0 };
  const keep = censorMask(s.fd, dv, opts);
  const nCens = keep.filter((k) => !k).length;

  const carpet = useMemo(() => {
    const res = makeResidualizer([constant(s.nVol), ...confounds(s, BASE)]);
    return subjectCarpet(s, res);
  }, [s]);

  const base = useMemo(() => benchmark(group, BASE), [group]);
  const cens = useMemo(
    () => benchmark(group, BASE, { ...opts, minVolumes: MIN_VOLS }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [group, fdThr, useDv, dvThr, expand, minSeg],
  );
  const excluded = group.length - cens.nIncluded;

  return (
    <div>
      <CarpetPlot
        traces={[
          { y: s.fd, label: 'FD', unit: 'mm', threshold: fdThr, domain: [0, 1.5], color: 'var(--c-pitfall)' },
          { y: dv, label: 'DVARS', unit: '× median', threshold: useDv ? dvThr : undefined, domain: [0, 4], color: 'var(--accent)' },
        ]}
        carpet={carpet.data}
        rows={carpet.rows}
        cols={carpet.cols}
        groups={carpet.groups}
        tr={s.tr}
        marked={keep.map((k) => !k)}
      />
      <div className="demo-controls">
        <Segmented
          label="Participant"
          options={[
            { value: 'low', label: 'Low motion' },
            { value: 'moderate', label: 'Moderate' },
            { value: 'high', label: 'High motion' },
          ]}
          value={who}
          onChange={setWho}
        />
        <Slider label="FD threshold" unit="mm" min={0.1} max={1} step={0.05} value={fdThr} onChange={setFdThr} format={(v) => fmt(v, 2)} />
        <Checkbox label="Also censor on DVARS" checked={useDv} onChange={setUseDv} />
        {useDv && <Slider label="DVARS threshold" unit="× median" min={1.1} max={3} step={0.1} value={dvThr} onChange={setDvThr} format={(v) => fmt(v, 1)} />}
        <Checkbox label="Censor 1 volume before and 2 after" checked={expand} onChange={setExpand} />
        <Checkbox label="Drop segments shorter than 5 volumes" checked={minSeg} onChange={setMinSeg} />
      </div>
      <div className="demo-readout">
        <span>
          this participant: mean FD <b>{fmt(s.meanFd, 2)} mm</b>, censored <b>{nCens}</b> of {s.nVol} volumes, left{' '}
          <b>{fmt(((s.nVol - nCens) * s.tr) / 60, 1)} min</b>
          {s.nVol - nCens < MIN_VOLS ? ' (excluded)' : ''}
        </span>
      </div>
      <div className="arena-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="arena-card">
          <h5>Regression only ({BASE})</h5>
          <div>
            edges with significant QC-FC <b>{Math.round(100 * base.pctSig)} %</b>
          </div>
          <div>
            median |QC-FC| <b>{fmt(base.medianAbsQcfc, 2)}</b>
          </div>
          <div>
            QC-FC vs distance r <b>{fmt(base.distanceDependence, 2)}</b>
          </div>
          <div>
            participants analysed <b>{base.nIncluded}</b> of {group.length}
          </div>
          <div>
            mean degrees of freedom lost <b>{fmt(base.dofLost, 0)}</b>
          </div>
        </div>
        <div className="arena-card" style={{ outline: '2px solid var(--accent)' }}>
          <h5>Regression + censoring</h5>
          <div>
            edges with significant QC-FC <b>{Math.round(100 * cens.pctSig)} %</b>
          </div>
          <div>
            median |QC-FC| <b>{fmt(cens.medianAbsQcfc, 2)}</b>
          </div>
          <div>
            QC-FC vs distance r <b>{fmt(cens.distanceDependence, 2)}</b>
          </div>
          <div>
            participants analysed <b>{cens.nIncluded}</b> of {group.length}
            {excluded ? ` (${excluded} with < 5 min left)` : ''}
          </div>
          <div>
            mean degrees of freedom lost <b>{fmt(cens.dofLost, 0)}</b>
          </div>
        </div>
      </div>
      <p className="demo-note">
        The same simulated group as on the nuisance regression page (40 participants, 10-minute runs). The carpet shows one participant
        after regressing out the 24 motion parameters and mean WM and CSF signals; red bands are censored volumes. DVARS is expressed
        relative to the participant&apos;s median. Censored volumes are left out of the regression and of the correlations, which is
        equivalent to adding one spike regressor per volume. Participants with less than 5 minutes of data left are excluded.
      </p>
    </div>
  );
}
