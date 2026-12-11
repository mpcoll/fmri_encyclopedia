/**
 * What each correction promises, in a simulation where the truth is known: 1000 independent tests, a chosen
 * share of them with a real effect; uncorrected, Bonferroni and Benjamini–Hochberg decisions, with the realized
 * false discovery rate, family-wise error rate and power over many replications.
 */
import { useMemo, useState } from 'react';
import { Segmented, Slider } from '../ui';
import { pct } from './McParts';
import { rng } from '../../../lib/fmri/glm';
import { fdrThreshold } from '../../../lib/fmri/groupstats';
import { simulateErrorRates } from '../../../lib/fmri/group-mc';

const M = 1000;
const REPS = 300;

export default function McFdrSimDemo() {
  const [pi1, setPi1] = useState('0.1');
  const [d, setD] = useState(3);
  const rows = useMemo(() => {
    const methods: { label: string; decide: (p: Float64Array) => Uint8Array }[] = [
      { label: 'Uncorrected p < .05', decide: (p) => Uint8Array.from(p, (x) => (x < 0.05 ? 1 : 0)) },
      { label: 'Bonferroni (FWE 5 %)', decide: (p) => Uint8Array.from(p, (x) => (x < 0.05 / M ? 1 : 0)) },
      {
        label: 'Benjamini–Hochberg (q = .05)',
        decide: (p) => {
          const thr = fdrThreshold(p, 0.05);
          return Uint8Array.from(p, (x) => (thr > 0 && x <= thr ? 1 : 0));
        },
      },
    ];
    return methods.map((m, i) => ({ label: m.label, r: simulateErrorRates(M, Number(pi1), d, REPS, rng(60 + i).randn, m.decide) }));
  }, [pi1, d]);
  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Share of tests with a real effect"
          value={pi1}
          onChange={setPi1}
          options={[
            { value: '0', label: 'none' },
            { value: '0.02', label: '2 %' },
            { value: '0.1', label: '10 %' },
            { value: '0.3', label: '30 %' },
          ]}
        />
        <Slider
          label="Effect size of the real effects"
          value={d}
          min={1}
          max={5}
          step={0.5}
          unit="z"
          format={(v) => v.toFixed(1)}
          onChange={setD}
        />
      </div>
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <table className="demo-table">
          <thead>
            <tr>
              <th>Decision rule</th>
              <th>Detections</th>
              <th>False discovery rate</th>
              <th>Family-wise error rate</th>
              <th>Power</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, r }) => (
              <tr key={label}>
                <td>{label}</td>
                <td>{r.detections.toFixed(1)}</td>
                <td>{pct(r.fdr, 1)}</td>
                <td>{pct(r.fwer, 0)}</td>
                <td>{pi1 === '0' ? '–' : pct(r.power, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="demo-note">
        {M} independent tests, {REPS} replications. False discovery rate: the average share of false positives among the detections (0 when
        there are none); family-wise error rate: the share of replications with at least one false positive; power: the average share of
        real effects detected.
      </p>
    </div>
  );
}
