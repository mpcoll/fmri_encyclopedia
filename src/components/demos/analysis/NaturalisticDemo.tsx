/** Inter-subject correlation: a story intact or scrambled at different time scales, regions with different temporal receptive windows. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, fmt } from '../ui';
import { ISC_CONDITIONS, ISC_REGIONS, iscData, iscNull, looIsc, pairwiseIsc } from '../../../lib/fmri/analysis-rep';

type Measure = 'loo' | 'pairwise';
const SHORT = ['Auditory', 'Sup. temporal', 'TPJ', 'Precuneus', 'Motor'];
const STORY = ['Words scrambled', 'Sentences scrambled', 'Paragraphs scrambled', 'Intact'];
const TR = 1.5;

export default function NaturalisticDemo() {
  const [level, setLevel] = useState('3');
  const [region, setRegion] = useState('3');
  const [measure, setMeasure] = useState<Measure>('loo');
  const lv = Number(level);
  const rg = Number(region);
  const all = useMemo(() => ISC_CONDITIONS.map((_, l) => iscData({ level: l })), []);
  const isc = useMemo(() => all.map((cond) => cond.map((reg) => (measure === 'loo' ? looIsc(reg) : pairwiseIsc(reg)))), [all, measure]);
  const data = all[lv][rg];
  const nul = useMemo(() => iscNull(data, 200), [data]);
  const obs = looIsc(data);
  const sorted = [...nul].sort((a, b) => a - b);
  const null95 = sorted[Math.floor(0.95 * sorted.length)];
  const p = (nul.filter((v) => v >= obs).length + 1) / (nul.length + 1);
  const nShow = 160;
  const t = Array.from({ length: nShow }, (_, i) => i * TR);
  const others = Array.from({ length: nShow }, (_, i) => data.slice(1).reduce((s, d) => s + d[i], 0) / (data.length - 1));
  // Each region against its own circular-shift null.
  const nSig = useMemo(
    () =>
      all[lv].filter((reg, r) => {
        const nr = iscNull(reg, 200, 90 + r).sort((a, b) => a - b);
        return looIsc(reg) > nr[Math.floor(0.95 * nr.length)];
      }).length,
    [all, lv],
  );

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          x={[0, 1, 2, 3]}
          xLabel="Words · Sentences · Paragraphs · Intact"
          yLabel={measure === 'loo' ? 'Leave-one-out ISC' : 'Mean pairwise ISC'}
          yDomain={[-0.1, 0.8]}
          height={230}
          series={ISC_REGIONS.map((r, k) => ({ y: isc.map((c) => c[k]), color: r.color }))}
          vlines={[{ x: lv }]}
          title="ISC by scrambling level and region"
        />
        <LinePlot
          x={t}
          xLabel="Time (s)"
          yLabel="Signal (z)"
          height={230}
          series={[
            { y: Array.from(data[1].slice(0, nShow)), color: 'var(--border)' },
            { y: Array.from(data[2].slice(0, nShow)), color: 'var(--border)' },
            { y: others, color: 'var(--text)', dashed: true },
            { y: Array.from(data[0].slice(0, nShow)), color: 'var(--accent)' },
          ]}
          title={`${ISC_REGIONS[rg].name}: one participant vs the others`}
        />
      </div>
      <div className="demo-legend">
        {ISC_REGIONS.map((r) => (
          <span key={r.name} style={{ ['--sw' as string]: r.color }}>{r.name}</span>
        ))}
      </div>
      <div className="demo-controls">
        <Segmented label="Story" options={STORY.map((c, i) => ({ value: String(i), label: c }))} value={level} onChange={setLevel} />
      </div>
      <div className="demo-controls">
        <Segmented label="Region (time courses, null test)" options={SHORT.map((s, i) => ({ value: String(i), label: s }))} value={region} onChange={setRegion} />
      </div>
      <div className="demo-controls">
        <Segmented
          label="ISC"
          options={[
            { value: 'loo', label: 'Leave-one-out' },
            { value: 'pairwise', label: 'Pairwise' },
          ]}
          value={measure}
          onChange={setMeasure}
        />
      </div>
      <div className="demo-readout">
        <span>
          leave-one-out ISC <b>{fmt(obs, 2)}</b>
        </span>
        <span>
          pairwise ISC <b>{fmt(pairwiseIsc(data), 2)}</b>
        </span>
        <span>
          null 95th percentile (circular shifts) <b>{fmt(null95, 2)}</b>
        </span>
        <span>
          p <b>{p < 0.01 ? '< 0.01' : fmt(p, 2)}</b>
        </span>
        <span>
          regions above the null <b>{nSig} of {ISC_REGIONS.length}</b>
        </span>
      </div>
      <p className="demo-note">
        Sixteen simulated listeners, 300 volumes (TR {TR} s) per condition. In each region, every listener&apos;s signal is a shared,
        stimulus-locked component plus their own idiosyncratic activity. The shared component is strong only when the story is coherent
        over at least the region&apos;s temporal receptive window (auditory cortex: words; superior temporal: sentences; TPJ: paragraphs;
        precuneus: the whole narrative), a simplification of the hierarchy reported by Lerner et al. (2011). The motor region has no
        stimulus-locked response. Right: the selected participant, two others (light grey) and the mean of the other fifteen (dashed). The
        null distribution shifts each participant&apos;s series by a random amount, which keeps its autocorrelation but breaks the
        alignment to the story.
      </p>
    </div>
  );
}
