/** Multiband and in-plane acceleration: what each buys (TR, readout) and what each costs (SNR, g-factor, correlated samples). */
import { useMemo, useState } from 'react';
import { LinePlot, Slider, fmt } from '../ui';
import { gFactor, sensitivity } from '../../../lib/fmri/acq';

const MBS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function AccelerationDemo() {
  const [mb, setMb] = useState(1);
  const [R, setR] = useState(1);
  const [voxel, setVoxel] = useState(2);

  const at = (m: number, r: number) => sensitivity({ field: 3, voxel, te: 30, mb: m, R: r });
  const ref = at(1, 1);
  const curve = useMemo(() => {
    const rows = MBS.map((m) => at(m, R));
    return {
      tr: rows.map((s) => s.timing.tr),
      tsnr: rows.map((s) => s.tsnr / ref.tsnr),
      perMin: rows.map((s) => s.perMinute / ref.perMinute),
    };
  }, [R, voxel]);
  const now = at(mb, R);
  const leakage = mb * R <= 4 ? 'low' : mb * R <= 8 ? 'moderate: check with a leak-blocking reconstruction' : 'high: validate before use';

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          width={400}
          height={220}
          x={MBS}
          xLabel="Multiband factor"
          yLabel="TR (s)"
          yDomain={[0, Math.max(...curve.tr) * 1.1]}
          series={[{ y: curve.tr, color: 'var(--c-classic)' }]}
          dots={[{ x: mb, y: now.timing.tr, color: 'var(--c-classic)' }]}
          title={`Shortest TR (in-plane ×${R})`}
        />
        <LinePlot
          width={400}
          height={220}
          x={MBS}
          xLabel="Multiband factor"
          yLabel="Relative to MB 1, R 1"
          yDomain={[0, Math.max(1.6, ...curve.perMin) * 1.05]}
          series={[
            { y: curve.tsnr, color: 'var(--c-decide)' },
            { y: curve.perMin, color: 'var(--accent)' },
            { y: MBS.map(() => 1), color: 'var(--text-muted)', dashed: true },
          ]}
          dots={[
            { x: mb, y: now.tsnr / ref.tsnr, color: 'var(--c-decide)' },
            { x: mb, y: now.perMinute / ref.perMinute, color: 'var(--accent)' },
          ]}
          title="Temporal SNR and sensitivity per minute"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>temporal SNR of one volume</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>BOLD sensitivity per minute of scanning</span>
      </div>
      <div className="demo-controls">
        <Slider label="Multiband factor" min={1} max={8} step={1} value={mb} onChange={setMb} format={(v) => `×${v}`} />
        <Slider label="In-plane acceleration" min={1} max={4} step={1} value={R} onChange={setR} format={(v) => `×${v}`} />
        <Slider label="Voxel size" unit="mm" min={1.5} max={3} step={0.25} value={voxel} onChange={setVoxel} format={(v) => v.toFixed(2)} />
      </div>
      <div className="demo-readout">
        <span>
          TR <b>{fmt(now.timing.tr, 3)} s</b>
        </span>
        <span>
          readout <b>{fmt(now.timing.readout, 2)} ms</b>, TE <b>{fmt(now.timing.tes[0], 2)} ms</b>
        </span>
        <span>
          g-factor <b>{gFactor(R, mb).toFixed(2)}</b>
        </span>
        <span>
          frontal-sinus displacement <b>{fmt(now.distortion, 2)} mm</b>
        </span>
        <span>
          slice-leakage risk <b>{leakage}</b>
        </span>
      </div>
      <p className="demo-note">
        Whole-brain coverage (120 mm) at 3 T, TE 30 ms (or the shortest possible), flip angle at the Ernst angle. Sensitivity per
        minute counts the extra volumes from a shorter TR but also the signal lost to T1 saturation and the fact that physiological
        fluctuations make closely spaced volumes partly redundant (correlation time 2 s). g-factors and the leakage rating are
        illustrative values for a 32-channel head coil with blipped-CAIPI.
      </p>
    </div>
  );
}
