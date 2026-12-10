/** What survives of a fine neural pattern after hemodynamic blurring and sampling into voxels. */
import { useMemo, useState } from 'react';
import { Segmented, Slider } from '../ui';
import ImageView from '../ImageView';
import { blockAverage, gaussianBlur } from '../../../lib/fmri/image';

const MM = 24; // patch size (mm)
const RES = 0.1; // grid (mm)
const W = Math.round(MM / RES);
type Pattern = 'columns' | 'regions';

function makePattern(p: Pattern, sep: number): Float64Array {
  const out = new Float64Array(W * W);
  for (let iy = 0; iy < W; iy++) for (let ix = 0; ix < W; ix++) {
    const x = ix * RES;
    const y = iy * RES;
    let v = 0;
    if (p === 'columns') {
      // Wavy stripes with ~1 mm wide columns (2 mm period), like ocular dominance columns.
      const phase = (2 * Math.PI * (x + 0.6 * Math.sin((2 * Math.PI * y) / 7))) / 2;
      v = Math.sin(phase) > 0 ? 1 : 0;
    } else {
      for (const cx of [MM / 2 - sep / 2, MM / 2 + sep / 2]) if (Math.hypot(x - cx, y - MM / 2) < 1.5) v = 1;
    }
    out[iy * W + ix] = v;
  }
  return out;
}

function contrast(a: Float64Array): number {
  let m = 0;
  for (const v of a) m += v / a.length;
  let s = 0;
  for (const v of a) s += (v - m) ** 2 / a.length;
  return Math.sqrt(s);
}

export default function ResolutionDemo() {
  const [pattern, setPattern] = useState<Pattern>('columns');
  const [sep, setSep] = useState(6);
  const [psf, setPsf] = useState(1);
  const [voxel, setVoxel] = useState(0.5);

  const neural = useMemo(() => makePattern(pattern, sep), [pattern, sep]);
  const blurred = useMemo(() => gaussianBlur(neural, W, W, psf / 2.355 / RES), [neural, psf]);
  const measured = useMemo(() => blockAverage(blurred, W, W, Math.max(1, Math.round(voxel / RES))), [blurred, voxel]);
  const kept = contrast(measured) / (contrast(neural) || 1);

  return (
    <div>
      <div className="demo-row three">
        <ImageView data={neural} w={W} h={W} colormap="hot" vmin={0} vmax={1} title="Neural activity" note={`${MM} × ${MM} mm of cortex`} />
        <ImageView data={blurred} w={W} h={W} colormap="hot" vmin={0} vmax={1} title="Hemodynamic response" note={`blurred by a ${psf} mm PSF`} />
        <ImageView data={measured} w={W} h={W} colormap="hot" vmin={0} vmax={1} title="What the voxels measure" note={`${voxel} mm voxels`} pixelated />
      </div>
      <div className="demo-controls">
        <Segmented
          label="Pattern"
          options={[
            { value: 'columns', label: '1 mm columns' },
            { value: 'regions', label: 'Two small regions' },
          ]}
          value={pattern}
          onChange={setPattern}
        />
        {pattern === 'regions' && <Slider label="Distance between regions" unit="mm" min={3} max={14} step={0.5} value={sep} onChange={setSep} />}
        <Slider label="BOLD point-spread (FWHM)" unit="mm" min={0.5} max={5} step={0.1} value={psf} onChange={setPsf} format={(v) => v.toFixed(1)} />
        <Slider label="Voxel size" unit="mm" min={0.5} max={4} step={0.1} value={voxel} onChange={setVoxel} format={(v) => v.toFixed(1)} />
      </div>
      <div className="demo-readout">
        <span>
          pattern contrast retained <b>{(100 * kept).toFixed(0)} %</b>
        </span>
      </div>
      <p className="demo-note">
        The point-spread function stands for the spatial spread of the hemodynamic response; it is larger with gradient-echo than
        spin-echo BOLD, and at lower field strengths. Noise is not simulated.
      </p>
    </div>
  );
}
