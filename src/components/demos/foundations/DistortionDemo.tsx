/** EPI distortion and signal dropout from field inhomogeneity near air–tissue interfaces. */
import { useMemo, useState } from 'react';
import { Checkbox, Segmented, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { TISSUES_3T, signal90 } from '../../../lib/fmri/mr';
import { brainPhantom, distortEPI, dropoutFactor, fieldMap3T, renderPhantom, tissueValues } from '../../../lib/fmri/image';

const N = 96; // display grid: 2 mm pixels over a 192 mm field of view
const PX_MM = 2;
const MATRIX = 64; // acquired phase-encoding lines (3 mm voxels)
const VOXEL_MM = 192 / MATRIX;
const FIELD_SCALE = { '1.5': 0.5, '3': 1, '7': 7 / 3 } as const;

export default function DistortionDemo() {
  const [field, setField] = useState<'1.5' | '3' | '7'>('3');
  const [esp, setEsp] = useState(0.55);
  const [accel, setAccel] = useState(1);
  const [dir, setDir] = useState<'pa' | 'ap'>('pa');
  const [dropout, setDropout] = useState(true);
  const [thickness, setThickness] = useState(3);
  const [te, setTe] = useState(30);

  const base = useMemo(() => {
    const lab = brainPhantom(N);
    const epi = renderPhantom(lab, tissueValues(TISSUES_3T, (t) => signal90(t, 2000, 30)));
    // Outline of the true anatomy (brain edge) for comparison.
    const edge: [number, number][] = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      if (lab[i] && (!lab[i - 1] || !lab[i + 1] || !lab[i - N] || !lab[i + N])) edge.push([x, y]);
    }
    return { lab, epi, field3T: fieldMap3T(N), edge };
  }, []);

  const fieldHz = useMemo(() => base.field3T.map((v) => v * FIELD_SCALE[field]), [base, field]);
  // Bandwidth per voxel along phase encoding: 1 / (lines × effective echo spacing).
  const bwPerVoxel = 1 / ((MATRIX * (esp / 1000)) / accel);
  const mmPerHz = VOXEL_MM / bwPerVoxel;
  const out = useMemo(() => {
    let img = base.epi;
    if (dropout) img = img.map((v, i) => v * dropoutFactor(fieldHz[i], thickness, te));
    // The two polarities displace signal in opposite directions along the phase-encoding axis.
    return distortEPI(img, fieldHz, N, mmPerHz / PX_MM, dir === 'pa' ? -1 : 1);
  }, [base, fieldHz, mmPerHz, dir, dropout, thickness, te]);

  let fmax = 0;
  base.lab.forEach((l, i) => {
    if (l) fmax = Math.max(fmax, fieldHz[i]);
  });
  const outline = (
    <g>
      {base.edge.map(([x, y]) => (
        <rect key={`${x},${y}`} x={x + 0.3} y={y + 0.3} width={0.4} height={0.4} fill="#38bdf8" />
      ))}
    </g>
  );

  return (
    <div>
      <div className="demo-row">
        <ImageView data={fieldHz.map((v, i) => (base.lab[i] ? v : 0))} w={N} h={N} colormap="hot" vmin={0} vmax={330} colorbarLabel="Hz" title="Field offset inside the brain" />
        <ImageView data={out} w={N} h={N} vmin={0} vmax={0.42} title="Gradient-echo EPI" overlay={outline} note="blue dots: true outline of the brain" />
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
          label="Phase-encoding polarity"
          options={[
            { value: 'pa', label: 'Blip up' },
            { value: 'ap', label: 'Blip down (reversed)' },
          ]}
          value={dir}
          onChange={setDir}
        />
        <Slider label="Echo spacing" unit="ms" min={0.3} max={1.2} step={0.05} value={esp} onChange={setEsp} format={(v) => v.toFixed(2)} />
        <Slider label="In-plane acceleration" min={1} max={4} step={1} value={accel} onChange={setAccel} format={(v) => `×${v}`} />
      </div>
      <div className="demo-controls">
        <Checkbox label="Signal dropout (through-plane dephasing)" checked={dropout} onChange={setDropout} />
        {dropout && <Slider label="Slice thickness" unit="mm" min={1.5} max={5} step={0.5} value={thickness} onChange={setThickness} />}
        {dropout && <Slider label="Echo time (TE)" unit="ms" min={15} max={50} step={1} value={te} onChange={setTe} />}
      </div>
      <div className="demo-readout">
        <span>
          bandwidth along phase encoding <b>{fmt(bwPerVoxel, 2)} Hz/voxel</b>
        </span>
        <span>
          largest displacement <b>{fmt(fmax * mmPerHz, 2)} mm</b> ({fmt((fmax * mmPerHz) / VOXEL_MM, 2)} voxels of {VOXEL_MM} mm)
        </span>
      </div>
      <p className="demo-note">
        A 64-line EPI with 3 mm voxels. The field map and the dropout model are simplified illustrations; real field maps depend on
        the head, its position and the shim.
      </p>
    </div>
  );
}
