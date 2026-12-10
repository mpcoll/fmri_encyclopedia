/** BOLD contrast: signal decay at rest and during activation, and why TE ≈ T2* maximizes sensitivity. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { GM_T2S, boldDifference } from '../../../lib/fmri/mr';

/** ΔR2* (1/s) during strong activation, assumed to scale linearly with field strength. */
const DR2S = { '1.5': 0.4, '3': 0.8, '7': 1.9 } as const;

export default function BoldTEDemo() {
  const [field, setField] = useState<'1.5' | '3' | '7'>('3');
  const [region, setRegion] = useState<'cortex' | 'ofc'>('cortex');
  const [te, setTe] = useState(30);
  const t2s = GM_T2S[field] * (region === 'ofc' ? 0.45 : 1);
  const dr = DR2S[field];
  const r2Rest = 1000 / t2s;

  const curves = useMemo(() => {
    const t = Array.from({ length: 151 }, (_, i) => i);
    const rest = t.map((x) => Math.exp((-x / 1000) * r2Rest));
    const act = t.map((x) => Math.exp((-x / 1000) * (r2Rest - dr)));
    const diff = t.map((x) => 100 * boldDifference(x, t2s, dr));
    return { t, rest, act, diff };
  }, [t2s, dr]);

  const sRest = Math.exp((-te / 1000) * r2Rest);
  const pct = 100 * (Math.exp((te / 1000) * dr) - 1);
  const diffNow = 100 * boldDifference(te, t2s, dr);
  const best = curves.diff.indexOf(Math.max(...curves.diff));

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          title="Signal decay after excitation"
          x={curves.t}
          series={[
            { y: curves.rest, color: 'var(--c-classic)' },
            { y: curves.act, color: 'var(--accent)', dashed: true },
          ]}
          xLabel="Echo time (ms)"
          yLabel="Signal (fraction of S0)"
          yDomain={[0, 1]}
          vlines={[{ x: te, label: `TE ${te}` }]}
          width={400}
          height={240}
        />
        <LinePlot
          title="BOLD difference (active − rest)"
          x={curves.t}
          series={[{ y: curves.diff, color: 'var(--accent)' }]}
          xLabel="Echo time (ms)"
          yLabel="Difference (% of S0)"
          yDomain={[0, Math.max(...curves.diff) * 1.15]}
          vlines={[{ x: t2s, label: `T2* ${Math.round(t2s)} ms`, color: 'var(--c-classic)' }]}
          dots={[{ x: te, y: diffNow }]}
          width={400}
          height={240}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>rest</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>activation (less deoxyhemoglobin, slower decay)</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="Field strength"
          options={[
            { value: '1.5', label: '1.5 T' },
            { value: '3', label: '3 T' },
            { value: '7', label: '7 T' },
          ]}
          value={field}
          onChange={setField}
        />
        <Segmented
          label="Region"
          options={[
            { value: 'cortex', label: 'Typical cortex' },
            { value: 'ofc', label: 'Near the sinuses (short T2*)' },
          ]}
          value={region}
          onChange={setRegion}
        />
        <Slider label="Echo time (TE)" unit="ms" min={5} max={120} step={1} value={te} onChange={setTe} />
      </div>
      <div className="demo-readout">
        <span>
          signal left at TE <b>{(100 * sRest).toFixed(0)} %</b>
        </span>
        <span>
          relative BOLD change (ΔS/S) <b>{fmt(pct, 2)} %</b>
        </span>
        <span>
          most sensitive TE <b>{best} ms</b> (≈ T2*)
        </span>
      </div>
      <p className="demo-note">
        Approximate grey-matter T2* and an activation-induced ΔR2* of {dr} s⁻¹ (assumed to scale with field strength). The relative
        signal change keeps growing with TE, but the signal itself shrinks; their product, the absolute difference, peaks at TE = T2*.
      </p>
    </div>
  );
}
