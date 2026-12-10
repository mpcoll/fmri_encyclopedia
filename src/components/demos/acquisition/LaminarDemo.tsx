/** Laminar fMRI: how draining veins push the gradient-echo BOLD response towards the cortical surface, and what voxel size does. */
import { useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider } from '../ui';

const N = 101;
const DEPTH = Array.from({ length: N }, (_, i) => i / (N - 1)); // 0 = white-matter boundary, 1 = pial surface
const THICKNESS = 2.5; // cortical thickness (mm)

type Layer = 'deep' | 'middle' | 'superficial';
const CENTRE: Record<Layer, number> = { deep: 0.2, middle: 0.5, superficial: 0.8 };

/** Gaussian blur across depth with FWHM = voxel size (in depth units), renormalized at the two boundaries. */
function blur(y: number[], fwhmDepth: number): number[] {
  const sigma = (fwhmDepth * (N - 1)) / 2.355;
  if (sigma < 0.5) return y;
  const h = Math.ceil(3 * sigma);
  return y.map((_, i) => {
    let s = 0;
    let c = 0;
    for (let j = Math.max(0, i - h); j <= Math.min(N - 1, i + h); j++) {
      const w = Math.exp(-((j - i) ** 2) / (2 * sigma * sigma));
      s += w * y[j];
      c += w;
    }
    return s / c;
  });
}

export default function LaminarDemo() {
  const [layer, setLayer] = useState<Layer>('deep');
  const [voxel, setVoxel] = useState(0.8);
  const [showSE, setShowSE] = useState(true);
  const [showVaso, setShowVaso] = useState(true);

  const local = DEPTH.map((d) => Math.exp(-((d - CENTRE[layer]) ** 2) / (2 * 0.07 ** 2)));
  const cum: number[] = [];
  local.reduce((acc, v, i) => (cum[i] = acc + v / (N - 1)), 0);
  const total = cum[N - 1];
  // Gradient echo: local microvascular response + blood drained upward by intracortical veins
  // + a large contribution from pial veins at the surface.
  const ge = DEPTH.map((d, i) => local[i] + 1.4 * cum[i] + 6 * total * Math.exp(-(1 - d) / 0.08));
  // Spin echo: refocusing suppresses most of the extravascular signal around large veins; smaller amplitude.
  const se = DEPTH.map((_, i) => 0.45 * (local[i] + 0.15 * cum[i]));
  // VASO (cerebral blood volume): changes are local to arterioles and capillaries; smaller still.
  const vaso = local.map((v) => 0.3 * v);
  const w = voxel / THICKNESS;
  const geB = blur(ge, w);
  const seB = blur(se, w);
  const vasoB = blur(vaso, w);
  const peakAt = (y: number[]) => DEPTH[y.indexOf(Math.max(...y))];
  const label = (d: number) => (d < 0.34 ? 'deep' : d < 0.67 ? 'middle' : 'superficial');
  const yMax = Math.max(...geB) * 1.08;

  return (
    <div>
      <LinePlot
        x={DEPTH}
        xLabel="Cortical depth (0 = white-matter boundary, 1 = pial surface)"
        yLabel="Signal change (a.u.)"
        height={260}
        yDomain={[0, yMax]}
        series={[
          { y: local.map((v) => v * 0.9), color: 'var(--text-muted)', dashed: true },
          { y: geB, color: 'var(--accent)' },
          ...(showSE ? [{ y: seB, color: 'var(--c-classic)' }] : []),
          ...(showVaso ? [{ y: vasoB, color: 'var(--c-decide)' }] : []),
        ]}
        spans={[{ x0: CENTRE[layer] - 0.12, x1: CENTRE[layer] + 0.12, label: 'active layer', color: 'var(--c-math)' }]}
        title="Laminar profiles of one activation"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>neural activity (shape only)</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>gradient-echo BOLD</span>
        {showSE && <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>spin-echo BOLD</span>}
        {showVaso && <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>VASO (blood volume)</span>}
      </div>
      <div className="demo-controls">
        <Segmented
          label="Active layer"
          options={[
            { value: 'deep', label: 'Deep' },
            { value: 'middle', label: 'Middle' },
            { value: 'superficial', label: 'Superficial' },
          ]}
          value={layer}
          onChange={setLayer}
        />
        <Slider label="Voxel size" unit="mm" min={0.4} max={2.5} step={0.1} value={voxel} onChange={setVoxel} format={(v) => v.toFixed(1)} />
        <Checkbox label="Spin echo" checked={showSE} onChange={setShowSE} />
        <Checkbox label="VASO" checked={showVaso} onChange={setShowVaso} />
      </div>
      <div className="demo-readout">
        <span>
          gradient echo, surface / active layer <b>×{(geB[N - 1] / geB[Math.round(CENTRE[layer] * (N - 1))]).toFixed(2)}</b>
        </span>
        {showSE && (
          <span>
            spin-echo peak <b>{label(peakAt(seB))}</b>
          </span>
        )}
        {showVaso && (
          <span>
            VASO peak <b>{label(peakAt(vasoB))}</b>
          </span>
        )}
        <span>
          voxels across the cortex <b>{(THICKNESS / voxel).toFixed(1)}</b>
        </span>
      </div>
      <p className="demo-note">
        A cartoon of the vascular models of Uludağ et al. (2009) and Markuerkiaga et al. (2016): the gradient-echo response at each
        depth adds the blood drained from all deeper layers, plus a large pial-vein contribution at the surface. Cortex is taken as
        2.5 mm thick, and voxel size blurs the profile across depth. Amplitudes are relative and noise is not shown: spin echo and
        VASO pay for their specificity with lower sensitivity.
      </p>
    </div>
  );
}
