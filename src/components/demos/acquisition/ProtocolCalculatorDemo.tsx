/** EPI protocol calculator: how voxel size, coverage, TE and acceleration set the readout, minimum TR and distortion. */
import { useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import { OFC_OFFSET, sensitivity } from '../../../lib/fmri/acq';

function Timeline(props: { tr: number; sliceTime: number; groups: number; te: number; readout: number; mb: number }) {
  const { tr, sliceTime, groups, te, readout, mb } = props;
  const W = 640;
  const x0 = 10;
  const x1 = W - 10;
  const sx = (ms: number) => x0 + (ms / (tr * 1000)) * (x1 - x0);
  const shown = Math.min(groups, 80);
  // Zoom on the first slice: excitation, wait to TE, readout centred on TE.
  const zx = (ms: number) => x0 + (ms / sliceTime) * (x1 - x0);
  const roStart = te - readout / 2;
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} 150`} role="img" aria-label="Timing of slices within one TR">
      <text x={x0} y={14} className="label">
        One TR ({fmt(tr, 3)} s): {groups} {mb > 1 ? `groups of ${mb} simultaneous slices` : 'slices'}, one after another
      </text>
      {Array.from({ length: shown }, (_, i) => (
        <rect key={i} x={sx(i * sliceTime) + 0.5} y={22} width={Math.max(0.5, sx(sliceTime) - x0 - 1)} height={18} fill={i === 0 ? 'var(--accent)' : 'var(--c-classic)'} opacity={i === 0 ? 0.9 : 0.45} />
      ))}
      {sx(groups * sliceTime) < x1 - 2 && <rect x={sx(groups * sliceTime)} y={22} width={x1 - sx(groups * sliceTime)} height={18} fill="var(--text-muted)" opacity={0.15} />}
      <line x1={x0} x2={sx(sliceTime)} y1={42} y2={70} stroke="var(--accent)" strokeDasharray="3 3" />
      <line x1={sx(sliceTime)} x2={x1} y1={42} y2={70} stroke="var(--accent)" strokeDasharray="3 3" />
      <text x={x0} y={84} className="label">
        One slice ({fmt(sliceTime, 3)} ms)
      </text>
      <rect x={zx(0)} y={92} width={zx(3) - x0} height={22} fill="var(--c-decide)" opacity={0.8} />
      <rect x={zx(roStart)} y={92} width={zx(readout) - x0} height={22} fill="var(--accent)" opacity={0.75} />
      <line x1={zx(te)} x2={zx(te)} y1={88} y2={118} stroke="var(--text)" strokeWidth={2} />
      <text x={zx(te)} y={132} className="tick" textAnchor="middle">
        TE {fmt(te, 2)} ms
      </text>
      <text x={zx(0)} y={146} className="tick">
        excitation
      </text>
      <text x={zx(roStart) + 6} y={107} className="tick" style={{ fill: 'var(--bg)' }}>
        readout {fmt(readout, 2)} ms
      </text>
      <text x={x1} y={146} className="tick" textAnchor="end">
        spoiling, fat saturation
      </text>
    </svg>
  );
}

export default function ProtocolCalculatorDemo() {
  const [voxel, setVoxel] = useState(3);
  const [coverage, setCoverage] = useState(120);
  const [te, setTe] = useState(30);
  const [R, setR] = useState(1);
  const [mb, setMb] = useState(1);
  const [pf, setPf] = useState<'1' | '0.875' | '0.75'>('1');

  const s = sensitivity({ field: 3, voxel, te, R, mb, pf: Number(pf), coverage });
  const t = s.timing;
  const groups = t.nSlices / mb;
  const vols = (10 * 60) / t.tr;
  const mbPerRun = (t.matrix * t.matrix * t.nSlices * vols * 2) / 1e6;

  return (
    <div>
      <Timeline tr={t.tr} sliceTime={t.sliceTime} groups={groups} te={t.tes[0]} readout={t.readout} mb={mb} />
      <div className="demo-controls">
        <Slider label="Voxel size" unit="mm" min={1.5} max={4} step={0.1} value={voxel} onChange={setVoxel} format={(v) => v.toFixed(1)} />
        <Slider label="Coverage (slice direction)" unit="mm" min={30} max={150} step={6} value={coverage} onChange={setCoverage} />
        <Slider label="Requested TE" unit="ms" min={10} max={50} step={1} value={te} onChange={setTe} />
        <Slider label="In-plane acceleration" min={1} max={4} step={1} value={R} onChange={setR} format={(v) => `×${v}`} />
        <Slider label="Multiband factor" min={1} max={8} step={1} value={mb} onChange={setMb} format={(v) => `×${v}`} />
        <Segmented
          label="Partial Fourier"
          options={[
            { value: '1', label: 'Off' },
            { value: '0.875', label: '7/8' },
            { value: '0.75', label: '6/8' },
          ]}
          value={pf}
          onChange={setPf}
        />
      </div>
      <div className="demo-readout">
        <span>
          matrix <b>{t.matrix} × {t.matrix}</b>, <b>{t.nSlices} slices</b>
        </span>
        <span>
          echo spacing <b>{t.esp.toFixed(2)} ms</b>
        </span>
        <span>
          shortest TE <b>{fmt(t.teMin, 2)} ms</b>
          {te < t.teMin ? ' (requested TE not possible)' : ''}
        </span>
        <span>
          shortest TR <b>{fmt(t.tr, 3)} s</b>
        </span>
      </div>
      <div className="demo-readout">
        <span>
          bandwidth along phase encoding <b>{fmt(t.bwPE, 2)} Hz/voxel</b>
        </span>
        <span>
          displacement at {OFC_OFFSET[3]} Hz (frontal sinus) <b>{fmt(s.distortion, 2)} mm</b> ({fmt(s.distortion / voxel, 2)} voxels)
        </span>
        <span>
          10-min run <b>{Math.round(vols)} volumes</b>, about <b>{fmt(mbPerRun, 2)} MB</b>
        </span>
      </div>
      <p className="demo-note">
        A simplified 2D gradient-echo EPI at 3 T with a 216 mm field of view. Echo spacing grows with the matrix; each slice needs an
        excitation, the time to reach TE, the second half of the readout and a few milliseconds of spoiling. Real sequences add
        constraints (gradient limits, nerve stimulation, specific absorption rate) that this calculator ignores.
      </p>
    </div>
  );
}
