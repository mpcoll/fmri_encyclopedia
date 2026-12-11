/**
 * TFCE in one dimension: a toy profile with a narrow tall peak and a broad low plateau, and how the extent and
 * height exponents (E, H) trade them off. Uses the same TFCE code as the surface demos, on a line of points.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Slider } from '../ui';
import { fastTfce } from '../../../lib/fmri/group-cluster';

const N = 200;
const X = Array.from({ length: N }, (_, i) => i);
// Narrow peak (height 4.5, width ~6 points) and a broad plateau (height 2.6, width ~60 points), with a bump.
const STAT = Float64Array.from(
  X,
  (i) =>
    4.5 * Math.exp(-(((i - 45) / 4) ** 2)) + 2.6 / (1 + Math.exp(-(i - 105) / 3)) / (1 + Math.exp((i - 165) / 3)) + 0.25 * Math.sin(i / 3),
);
const ADJ = X.map((i) => Int32Array.from([i - 1, i + 1].filter((j) => j >= 0 && j < N)));
const AREA = new Float64Array(N).fill(1);

export default function ClTfce1dDemo() {
  const [E, setE] = useState(1);
  const [H, setH] = useState(2);
  const res = useMemo(() => {
    const t = fastTfce(STAT, ADJ, AREA, { E, H, steps: 100 });
    const peak = t[45];
    const plateau = t[135];
    const max = Math.max(...t);
    return { t, scaled: Array.from(t, (v) => (v / max) * 4.8), peak, plateau };
  }, [E, H]);
  return (
    <div>
      <div className="demo-controls">
        <Slider label="E (extent exponent)" value={E} min={0.25} max={2} step={0.25} onChange={setE} />
        <Slider label="H (height exponent)" value={H} min={0.5} max={4} step={0.5} onChange={setH} />
      </div>
      <LinePlot
        x={X}
        series={[
          { y: Array.from(STAT), color: 'var(--text-muted)' },
          { y: res.scaled, color: 'var(--accent)' },
        ]}
        yDomain={[-0.5, 5]}
        width={640}
        height={240}
        xLabel="Position"
        yLabel="Statistic / TFCE (scaled)"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>statistic (t)</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>TFCE, scaled to the same maximum</span>
      </div>
      <div className="demo-readout">
        <span>
          TFCE at the narrow peak <b>{res.peak.toFixed(0)}</b>
        </span>
        <span>
          in the broad plateau <b>{res.plateau.toFixed(0)}</b>
        </span>
        <span>
          plateau / peak <b>{(res.plateau / res.peak).toFixed(2)}</b>
        </span>
      </div>
      <p className="demo-note">
        Toy profile (not data): a narrow peak reaching t = 4.5 and a broad plateau near t = 2.6, on a line of 200 points of unit size. TFCE
        adds, for every threshold h below a point&apos;s value, the extent of the cluster containing the point raised to E times h raised to
        H.
      </p>
    </div>
  );
}
