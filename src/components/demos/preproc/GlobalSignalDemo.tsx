/** Global signal regression: connectivity before and after GSR when the global signal carries artifact, neural signal or both. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, fmt } from '../ui';
import FcMatrix, { NetworkLegend } from './FcMatrix';
import { EDGES, ROIS, benchmark, cachedGroup } from '../../../lib/fmri/connectivity';
import { corr } from '../../../lib/fmri/glm';
import { mean } from '../../../lib/fmri/preproc';

const NG = { none: 0, moderate: 0.35, strong: 0.8 } as const;
const BINS = Array.from({ length: 33 }, (_, i) => -0.8 + i * 0.05);

function histogram(v: number[]): number[] {
  const h = BINS.map(() => 0);
  for (const x of v) {
    const k = Math.round((x - BINS[0]) / 0.05);
    if (k >= 0 && k < h.length) h[k]++;
  }
  return h.map((c) => (100 * c) / v.length);
}

const dmnDan = EDGES.map((e, k) => ({ e, k })).filter(({ e }) => (ROIS[e.i].net === 0 && ROIS[e.j].net === 1) || (ROIS[e.i].net === 1 && ROIS[e.j].net === 0));

export default function GlobalSignalDemo() {
  const [ng, setNg] = useState<keyof typeof NG>('moderate');
  const [anti, setAnti] = useState(false);
  const [artifacts, setArtifacts] = useState(true);
  const group = useMemo(() => cachedGroup({ neuralGlobal: NG[ng], anticorrelated: anti, artifacts: artifacts ? 1 : 0 }), [ng, anti, artifacts]);
  const before = useMemo(() => benchmark(group, '24P+WM/CSF'), [group]);
  const after = useMemo(() => benchmark(group, '24P+WM/CSF+GSR'), [group]);
  const dd = (b: typeof before) => mean(dmnDan.map(({ k }) => b.meanFc[k]));
  // One high-motion participant: global signal and FD.
  const s = group[37];
  const gsZ = useMemo(() => {
    const m = mean(s.global);
    const sd = Math.sqrt(mean(Array.from(s.global, (v) => (v - m) ** 2))) || 1;
    return Array.from(s.global, (v) => (v - m) / sd);
  }, [s]);
  const t = Array.from({ length: s.nVol }, (_, i) => i * s.tr);
  const rGsFd = corr(gsZ, s.fd);

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Neural fluctuation shared by all grey matter"
          options={[
            { value: 'none', label: 'None' },
            { value: 'moderate', label: 'Moderate' },
            { value: 'strong', label: 'Strong' },
          ]}
          value={ng}
          onChange={setNg}
        />
        <Checkbox label="Motion and breathing artifacts" checked={artifacts} onChange={setArtifacts} />
        <Checkbox label="Default and attention networks truly anticorrelated" checked={anti} onChange={setAnti} />
      </div>
      <div className="demo-row">
        <FcMatrix edges={before.meanFc} title="Before GSR (24P + WM/CSF)" note={`mean r ${fmt(before.meanR, 2)}`} />
        <FcMatrix edges={after.meanFc} title="After GSR" note={`mean r ${fmt(after.meanR, 2)}`} />
      </div>
      <NetworkLegend />
      <div className="demo-row">
        <LinePlot
          x={BINS}
          series={[
            { y: histogram(before.meanFc), color: 'var(--c-math)' },
            { y: histogram(after.meanFc), color: 'var(--accent)' },
          ]}
          vlines={[{ x: 0 }]}
          width={400}
          height={220}
          xLabel="Group-mean correlation"
          yLabel="% of edges"
          title="Distribution of edge correlations"
        />
        <LinePlot
          x={t}
          series={[{ y: gsZ, color: 'var(--text)' }]}
          vlines={s.breaths.map((b) => ({ x: b * s.tr, color: 'var(--c-decide)' }))}
          dots={s.bursts.map((b) => ({ x: b * s.tr, y: 3.2, color: 'var(--c-pitfall)' }))}
          yDomain={[-4, 4]}
          width={400}
          height={220}
          xLabel="Time (s)"
          yLabel="Global signal (z)"
          title="Global signal of a high-motion participant"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-math)' }}>before GSR</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>after GSR</span>
        <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>abrupt movement</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>deep breath</span>
      </div>
      <div className="demo-readout">
        <span>
          default–attention r <b>{fmt(dd(before), 2)}</b> → <b>{fmt(dd(after), 2)}</b>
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
      <p className="demo-note">
        The simulated group of the nuisance regression page (40 participants). The global signal is the mean over all brain voxels; it
        contains the neural fluctuation shared by grey matter (if any), physiological noise, and, if artifacts are on, the signal drops
        after movements and deep breaths. The right plot shows it for one participant who moves a lot (correlation with FD{' '}
        {fmt(rGsFd, 2)}). Values after an arrow are after adding the global signal to the confound model.
      </p>
    </div>
  );
}
