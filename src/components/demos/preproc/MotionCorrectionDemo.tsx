/** Head motion correction: simulated movement, rigid-body realignment, estimated parameters, framewise displacement, and what realignment leaves behind. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { brainPhantom, gaussianBlur, renderPhantom } from '../../../lib/fmri/image';
import { rng } from '../../../lib/fmri/glm';
import { downsample, framewiseDisplacement, moveImage, realign2D, unmoveImage, type Rigid2D } from '../../../lib/fmri/preproc';

const N = 48;
const MM = 170 / N; // mm per pixel
const NV = 80;
const F = 4;
const DEG = 180 / Math.PI;

function trueMotion(amp: number): Rigid2D[] {
  return Array.from({ length: NV }, (_, t) => {
    const slow = t / NV;
    const jerk1 = t >= 30 ? (t === 30 ? 1 : 0.45) : 0;
    const jerk2 = t >= 56 ? (t === 56 ? -0.8 : -0.25) : 0;
    const wob = 0.04 * Math.sin(t / 2.3);
    return {
      tx: (0.3 * slow + 0.3 * jerk1 + 0.2 * jerk2 + wob) * amp / MM,
      ty: (0.8 * slow + 0.6 * jerk1 + 0.5 * jerk2) * amp / MM,
      rot: (1.2 * slow + 0.5 * jerk1 + 0.4 * jerk2) * amp / DEG,
    };
  });
}

export default function MotionCorrectionDemo() {
  const [amp, setAmp] = useState(1.5);
  const [frame, setFrame] = useState(30);
  const [spin, setSpin] = useState(true);

  // The head is a finer object (4× resolution) that moves continuously and is sampled into voxels.
  const hi = useMemo(() => gaussianBlur(renderPhantom(brainPhantom(N * F), { csf: 1, gm: 0.78, wm: 0.62 }), N * F, N * F, 2), []);
  const sim = useMemo(() => {
    const motion = trueMotion(amp);
    const { randn } = rng(2);
    const frames = motion.map((m, t) => {
      const img = downsample(moveImage(hi, N * F, { tx: m.tx * F, ty: m.ty * F, rot: m.rot }), N, F);
      // Spin-history: after an abrupt movement, spins that moved between slices carry a different
      // excitation history for a few volumes, giving a banded change in intensity that realignment cannot undo.
      const kick = spin ? (t >= 30 ? Math.exp(-(t - 30) / 2.5) : 0) + (t >= 56 ? 0.8 * Math.exp(-(t - 56) / 2.5) : 0) : 0;
      return img.map((v, i) => v * (1 - (kick * amp * 0.03 * (1 + Math.sin(Math.floor(i / N) / 2.2))) / 2) + 0.01 * randn());
    });
    const est: Rigid2D[] = [];
    let prev: Rigid2D = { tx: 0, ty: 0, rot: 0 };
    for (const f of frames) {
      prev = realign2D(frames[0], f, N, prev);
      est.push(prev);
    }
    const realigned = frames.map((f, t) => unmoveImage(f, N, est[t]));
    return { motion, frames, est, realigned };
  }, [amp, hi, spin]);

  const t = Array.from({ length: NV }, (_, k) => k);
  const mm = (r: Rigid2D[], k: 'tx' | 'ty') => r.map((m) => m[k] * MM);
  const fd = framewiseDisplacement(
    sim.est.map((m) => [m.tx * MM, m.ty * MM, 0]),
    sim.est.map((m) => [0, 0, m.rot]),
  );
  const absDiff = (a: Float64Array) => a.map((v, i) => Math.abs(v - sim.frames[0][i]));
  const inner = (a: Float64Array) => {
    let s = 0;
    for (let y = 4; y < N - 4; y++) for (let x = 4; x < N - 4; x++) s += a[y * N + x];
    return s;
  };
  const before = absDiff(sim.frames[frame]);
  const after = absDiff(sim.realigned[frame]);
  const total = inner(sim.frames[0]);

  return (
    <div>
      <div className="demo-row three">
        <ImageView data={sim.frames[frame]} w={N} h={N} vmin={0} vmax={1} title={`Volume ${frame}`} />
        <ImageView data={before} w={N} h={N} colormap="hot" vmin={0} vmax={0.3} title="Difference from volume 0" note={`${fmt((100 * inner(before)) / total, 2)} % of the signal`} />
        <ImageView data={after} w={N} h={N} colormap="hot" vmin={0} vmax={0.3} title="After realignment" note={`${fmt((100 * inner(after)) / total, 2)} % of the signal`} />
      </div>
      <div className="demo-row">
        <LinePlot
          x={t}
          xLabel="Volume"
          yLabel="mm or degrees"
          width={400}
          height={200}
          series={[
            { y: mm(sim.motion, 'ty'), color: 'var(--accent)', dashed: true },
            { y: mm(sim.est, 'ty'), color: 'var(--accent)' },
            { y: mm(sim.motion, 'tx'), color: 'var(--c-decide)', dashed: true },
            { y: mm(sim.est, 'tx'), color: 'var(--c-decide)' },
            { y: sim.motion.map((m) => m.rot * DEG), color: 'var(--c-math)', dashed: true },
            { y: sim.est.map((m) => m.rot * DEG), color: 'var(--c-math)' },
          ]}
          vlines={[{ x: frame }]}
          title="Realignment parameters (dashed: true)"
        />
        <LinePlot
          x={t}
          xLabel="Volume"
          yLabel="FD (mm)"
          width={400}
          height={200}
          yDomain={[0, Math.max(1, ...fd)]}
          series={[{ y: fd, color: 'var(--c-pitfall)' }]}
          vlines={[{ x: frame }]}
          dots={fd.map((v, k) => ({ x: k, y: v, color: v > 0.5 ? 'var(--c-pitfall)' : 'transparent' }))}
          title="Framewise displacement (red dots: above 0.5 mm)"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>translation y (anterior–posterior)</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>translation x (left–right)</span>
        <span style={{ ['--sw' as string]: 'var(--c-math)' }}>rotation (degrees)</span>
      </div>
      <div className="demo-controls">
        <Slider label="Size of the movements" unit="mm" min={0} max={3} step={0.1} value={amp} onChange={setAmp} format={(v) => v.toFixed(1)} />
        <Slider label="Volume" min={0} max={NV - 1} value={frame} onChange={setFrame} />
        <Checkbox label="Spin-history effects" checked={spin} onChange={setSpin} />
      </div>
      <div className="demo-readout">
        <span>
          largest FD <b>{fmt(Math.max(...fd), 2)} mm</b>
        </span>
        <span>
          volumes above 0.5 mm <b>{fd.filter((v) => v > 0.5).length}</b>
        </span>
        <span>
          largest estimation error{' '}
          <b>{fmt(Math.max(...sim.est.map((m, k) => Math.hypot(m.tx - sim.motion[k].tx, m.ty - sim.motion[k].ty) * MM)), 2)} mm</b>
        </span>
      </div>
      <p className="demo-note">
        A 2D slice with 3.5 mm pixels: two translations and one rotation instead of the six parameters of a real realignment. Each volume
        is registered to the first by least squares (Gauss–Newton), starting from the previous volume&apos;s estimate, and resampled
        with linear interpolation. FD sums the absolute changes in translation and rotation (as arc length at 50 mm).
      </p>
    </div>
  );
}
