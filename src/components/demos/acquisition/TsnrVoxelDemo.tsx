/** Image SNR vs temporal SNR as voxel size changes: thermal noise vs physiological noise. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { GM_T2STAR, LAMBDA, sensitivity, type Field } from '../../../lib/fmri/acq';

const SIZES = Array.from({ length: 31 }, (_, i) => 1 + i * 0.1);

export default function TsnrVoxelDemo() {
  const [field, setField] = useState<'1.5' | '3' | '7'>('3');
  const [voxel, setVoxel] = useState(3);
  const f = Number(field) as Field;
  const te = GM_T2STAR[f] * 0.65; // a typical TE for each field, a little shorter than grey-matter T2*

  const at = (v: number) => sensitivity({ field: f, voxel: v, te, tr: 2, freeTR: true });
  const curve = useMemo(() => {
    const r = SIZES.map(at);
    return { snr0: r.map((s) => s.snr0), tsnr: r.map((s) => s.tsnr) };
  }, [f]);
  const now = at(voxel);
  const yMax = Math.max(...curve.snr0.slice(0, 31).filter((v) => v < 500), 1 / LAMBDA) * 1.05;
  const regime =
    now.physRatio < 0.6 ? 'thermal noise dominates' : now.physRatio > 1.4 ? 'physiological noise dominates' : 'both noise sources matter';

  return (
    <div>
      <LinePlot
        x={SIZES}
        xLabel="Voxel size (mm, isotropic)"
        yLabel="SNR"
        yDomain={[0, Math.min(yMax, 420)]}
        series={[
          { y: curve.snr0.map((v) => Math.min(v, 420)), color: 'var(--c-classic)', dashed: true },
          { y: curve.tsnr, color: 'var(--accent)' },
          { y: SIZES.map(() => 1 / LAMBDA), color: 'var(--text-muted)', dashed: true },
        ]}
        dots={[
          { x: voxel, y: Math.min(now.snr0, 420), color: 'var(--c-classic)' },
          { x: voxel, y: now.tsnr, color: 'var(--accent)' },
        ]}
        title="Signal-to-noise ratio of grey matter"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>image SNR (thermal noise only)</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>temporal SNR (thermal + physiological noise)</span>
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>ceiling set by physiological noise (1/λ)</span>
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
        <Slider label="Voxel size" unit="mm" min={1} max={4} step={0.1} value={voxel} onChange={setVoxel} format={(v) => v.toFixed(1)} />
      </div>
      <div className="demo-readout">
        <span>
          image SNR <b>{fmt(now.snr0, 2)}</b>
        </span>
        <span>
          temporal SNR <b>{fmt(now.tsnr, 2)}</b>
        </span>
        <span>
          physiological / thermal noise <b>{now.physRatio.toFixed(2)}</b> ({regime})
        </span>
        <span>
          voxel volume <b>{fmt(voxel ** 3, 2)} mm³</b>
        </span>
      </div>
      <p className="demo-note">
        TR 2 s and a target TE of {Math.round(te)} ms
        {now.timing.tes[0] > te + 0.5
          ? ` (${Math.round(now.timing.tes[0])} ms at this voxel size: without acceleration, the longer readout of a finer matrix cannot reach the target)`
          : ''}
        . Image SNR grows with voxel volume (and with field strength); physiological noise grows with the signal itself, so temporal SNR
        levels off near 1/λ. Scaling between field strengths follows the noise measurements of Triantafyllou et al. (2005); absolute values
        are illustrative and depend on the coil, the region and the participant.
      </p>
    </div>
  );
}
