/** Denoising arena: six confound strategies applied to the same simulated resting-state cohort and scored on the Ciric/Parkes benchmarks. */
import { useMemo, useState } from 'react';
import { Checkbox, Segmented, Slider, fmt } from '../ui';
import ArenaBar from './ArenaBar';
import { STRATEGIES, denoiseCohort, simulateCohort } from '../../../lib/fmri/denoise';
import type { Benchmarks, Strategy } from '../../../lib/fmri/denoise';

const COLORS: Record<Strategy, string> = {
  p24: 'var(--text-muted)',
  p24wc: 'var(--c-math)',
  acompcor: 'var(--c-choose)',
  aroma: 'var(--c-decide)',
  gsr: 'var(--accent)',
  scrub: 'var(--c-pitfall)',
};

/** Rounded so that server and browser render identical widths. */
const r3 = (v: number) => Math.round(1000 * v) / 1000;

export default function DenoisingArenaDemo() {
  const [motion, setMotion] = useState<'low' | 'high'>('high');
  const [fdThr, setFdThr] = useState(0.5);
  const [exclude, setExclude] = useState(false);
  const cohort = useMemo(() => simulateCohort({ motion }), [motion]);
  const fixed = useMemo(() => {
    const out = {} as Record<Strategy, Benchmarks>;
    for (const s of STRATEGIES) if (s.id !== 'scrub') out[s.id] = denoiseCohort(cohort, s.id, { excludeMeanFD: exclude ? 0.25 : null });
    return out;
  }, [cohort, exclude]);
  const scrub = useMemo(() => denoiseCohort(cohort, 'scrub', { fdThr, excludeMeanFD: exclude ? 0.25 : null }), [cohort, fdThr, exclude]);
  const res: Record<Strategy, Benchmarks> = { ...fixed, scrub };
  const meanFDs = cohort.subjects.map((s) => s.meanFD);
  const nHigh = meanFDs.filter((v) => v > 0.25).length;
  const best = (key: 'qcfcSig' | 'dfLost' | 'identify', lower: boolean) => {
    const v = STRATEGIES.map((s) => res[s.id][key]);
    return lower ? Math.min(...v) : Math.max(...v);
  };
  const bestQ = best('qcfcSig', true);

  return (
    <div>
      <div className="arena-grid">
        {STRATEGIES.map((s) => {
          const b = res[s.id];
          return (
            <div key={s.id} className="arena-card">
              <h4>{s.label}</h4>
              <p style={{ fontSize: '0.75rem', margin: '0 0 0.4rem', color: 'var(--text-muted)' }}>{s.detail}</p>
              <div className="demo-readout" style={{ display: 'block' }}>
                <div>
                  edges related to motion (QC-FC) <b>{Math.round(100 * b.qcfcSig)} %</b>
                  {b.qcfcSig === bestQ ? ' ★' : ''}
                </div>
                <ArenaBar value={r3(b.qcfcSig)} max={1} color={COLORS[s.id]} />
                <div>
                  distance dependence <b>{b.distDep.toFixed(2)}</b>
                </div>
                <ArenaBar value={r3(Math.abs(b.distDep))} max={1} color={COLORS[s.id]} />
                <div>
                  degrees of freedom lost <b>{Math.round(b.dfLost)}</b> of {cohort.nVol}
                </div>
                <ArenaBar value={r3(b.dfLost)} max={100} color={COLORS[s.id]} />
                <div>
                  match to true networks <b>{b.identify.toFixed(2)}</b>
                </div>
                <div>
                  mean connectivity <b>{b.meanFC.toFixed(2)}</b>
                </div>
                <div>
                  participants analysed <b>{b.nIncluded}</b>
                  {b.nExcludedByCensoring ? ` (${b.nExcludedByCensoring} with too few volumes left)` : ''}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="demo-controls">
        <Segmented
          label="Sample"
          options={[
            { value: 'low', label: 'Low motion' },
            { value: 'high', label: 'Higher motion' },
          ]}
          value={motion}
          onChange={setMotion}
        />
        <Slider label="Censoring threshold (FD)" unit="mm" min={0.2} max={0.9} step={0.1} value={fdThr} onChange={setFdThr} format={(v) => fmt(v, 1)} />
        <Checkbox label={`Exclude participants with mean FD > 0.25 mm (${nHigh} of ${meanFDs.length})`} checked={exclude} onChange={setExclude} />
      </div>
      <p className="demo-note">
        {cohort.subjects.length} simulated 8-minute resting-state runs (TR 2 s), 30 nodes in five bilateral networks. Each run contains
        network signal, a weak global neural signal, physiological fluctuations, and motion artifacts: signals linear in the realignment
        parameters, a global signal drop after each movement that decays over a few seconds, and a smaller drop whose spatial pattern changes
        from movement to movement. QC-FC is the share of the 435 connections whose strength correlates (p &lt; 0.05) with mean framewise
        displacement across participants (5 % expected by chance); distance dependence is the correlation between those QC-FC values and the
        distance between nodes (negative when motion inflates short-range connections most). &quot;Match to true networks&quot; is the mean,
        over participants, of the correlation between their connectivity and the simulated neural connectivity. The ICA-based strategy is
        idealized: it removes exactly the motion components a perfect classification would find. Scrubbing censors volumes with FD above the
        threshold, one before and two after, then segments shorter than five volumes, and drops participants left with less than half their
        volumes. Amplitudes are illustrative.
      </p>
    </div>
  );
}
