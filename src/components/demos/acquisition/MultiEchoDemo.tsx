/** Multi-echo fMRI: TE dependence of BOLD vs non-BOLD changes, and the CNR of optimally combined echoes. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { DELTA_R2S, sensitivity, t2sWeights, timing, type Protocol } from '../../../lib/fmri/acq';

const TE_AXIS = Array.from({ length: 101 }, (_, i) => i);
const T2S_AXIS = Array.from({ length: 36 }, (_, i) => 10 + i * 2);

export default function MultiEchoDemo() {
  const [echoes, setEchoes] = useState(3);
  const [t2s, setT2s] = useState(45);
  const [kind, setKind] = useState<'bold' | 's0'>('bold');

  const proto: Protocol = { field: 3, voxel: 2.5, te: 12, mb: 3, R: 2, echoes };
  const tm = timing(proto);
  const tes = tm.tes;
  const single: Protocol = { ...proto, echoes: 1, te: 30, tr: tm.tr };
  const dR2 = DELTA_R2S[3] * 2; // exaggerated twofold so the change is visible
  // Percent signal change vs TE: BOLD (ΔR2*) grows with TE; an S0 change (e.g. inflow, motion) is the same at every TE.
  const pct = TE_AXIS.map((te) => (kind === 'bold' ? 100 * (Math.exp((te / 1000) * dR2) - 1) : 2));
  const curve = useMemo(() => {
    const me = T2S_AXIS.map((v) => sensitivity(proto, { t2s: v }).cnr);
    const se = T2S_AXIS.map((v) => sensitivity(single, { t2s: v }).cnr);
    return me.map((v, i) => v / se[i]);
  }, [echoes, tm.tr]);
  const w = t2sWeights(tes, t2s);
  const gain = sensitivity(proto, { t2s }).cnr / sensitivity(single, { t2s }).cnr;

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          width={400}
          height={230}
          x={TE_AXIS}
          xLabel="Echo time (ms)"
          yLabel="Signal change (%)"
          yDomain={[0, 8]}
          series={[
            { y: pct, color: kind === 'bold' ? 'var(--accent)' : 'var(--c-decide)' },
            { y: TE_AXIS.map((te) => 7.2 * Math.exp(-te / t2s)), color: 'var(--text-muted)', dashed: true },
          ]}
          dots={tes.filter((te) => te <= 100).map((te) => ({ x: te, y: kind === 'bold' ? 100 * (Math.exp((te / 1000) * dR2) - 1) : 2, color: 'var(--text)' }))}
          title={kind === 'bold' ? 'A BOLD change grows with TE' : 'A non-BOLD (S0) change is flat across TE'}
        />
        <LinePlot
          width={400}
          height={230}
          x={T2S_AXIS}
          xLabel="T2* of the voxel (ms)"
          yLabel="CNR relative to one echo"
          yDomain={[0.8, Math.max(2, ...curve) * 1.05]}
          series={[
            { y: curve, color: 'var(--accent)' },
            { y: T2S_AXIS.map(() => 1), color: 'var(--text-muted)', dashed: true },
          ]}
          dots={[{ x: t2s, y: gain, color: 'var(--accent)' }]}
          title={`${echoes} combined echoes vs one echo at TE 30 ms`}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: kind === 'bold' ? 'var(--accent)' : 'var(--c-decide)' }}>percent signal change (left)</span>
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>signal decay with this T2* (left, arbitrary scale)</span>
        <span style={{ ['--sw' as string]: 'var(--text)' }}>echo times</span>
      </div>
      <div className="demo-controls">
        <Slider label="Number of echoes" min={1} max={5} step={1} value={echoes} onChange={setEchoes} />
        <Slider label="T2* of the voxel" unit="ms" min={10} max={80} step={1} value={t2s} onChange={setT2s} />
        <Segmented
          label="Type of signal change"
          options={[
            { value: 'bold', label: 'BOLD (ΔR2*)' },
            { value: 's0', label: 'Non-BOLD (ΔS0)' },
          ]}
          value={kind}
          onChange={setKind}
        />
      </div>
      <div className="demo-readout">
        <span>
          echo times <b>{tes.map((te) => Math.round(te)).join(', ')} ms</b>
        </span>
        <span>
          T2*-weighted combination <b>{w.map((v) => v.toFixed(2)).join(' / ')}</b>
        </span>
        <span>
          CNR gain <b>×{gain.toFixed(2)}</b>
        </span>
        <span>
          TR <b>{fmt(tm.tr, 3)} s</b> (both protocols)
        </span>
      </div>
      <p className="demo-note">
        2.5 mm voxels at 3 T, multiband 3 and in-plane acceleration 2. Each echo needs a full readout, so the echoes are spaced by
        about {Math.round(tm.readout + 1)} ms. The single-echo protocol uses TE 30 ms and the same TR. Thermal noise is independent
        across echoes; physiological noise is shared, which caps the gain. The BOLD change on the left is exaggerated twofold.
      </p>
    </div>
  );
}
