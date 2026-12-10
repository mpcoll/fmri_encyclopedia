/** Susceptibility distortion correction: the same distorted EPI corrected with a field map, a reverse phase-encoding pair, a fieldmap-less estimate, or the wrong sign, against the anatomical outline. */
import { useMemo, useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { TISSUES_3T, signal90 } from '../../../lib/fmri/mr';
import { brainPhantom, distortEPI, dropoutFactor, fieldMap3T, gaussianBlur, renderPhantom, tissueValues, unwarpEPI } from '../../../lib/fmri/image';

const N = 96;
const PX_MM = 2;
const VOXEL_MM = 3;
type Method = 'none' | 'fieldmap' | 'pair' | 'synsdc' | 'wrongsign';

export default function DistortionCorrectionDemo() {
  const [method, setMethod] = useState<Method>('fieldmap');
  const [ro, setRo] = useState(35);
  const pxPerHz = ((ro / 1000) * VOXEL_MM) / PX_MM;

  const base = useMemo(() => {
    const lab = brainPhantom(N);
    const field = fieldMap3T(N);
    const anat = gaussianBlur(renderPhantom(lab, { csf: 0.25, gm: 0.55, wm: 0.85 }), N, N, 0.5);
    const epiTrue = gaussianBlur(renderPhantom(lab, tissueValues(TISSUES_3T, (t) => signal90(t, 2000, 30))), N, N, 0.6);
    const lost = epiTrue.map((v, i) => v * dropoutFactor(field[i], 3, 30));
    // Outline of the brain and ventricles from the anatomical labels.
    const edge: [number, number][] = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const inBrain = (i: number) => lab[i] !== 0;
      const vent = (i: number) => lab[i] === 1 && Math.abs(x - N / 2) < 14 && Math.abs(y - N / 2) < 22;
      const i = y * N + x;
      const nb = [i - 1, i + 1, i - N, i + N];
      if ((inBrain(i) && nb.some((j) => !inBrain(j))) || (vent(i) && nb.some((j) => !vent(j) && lab[j] !== 0))) edge.push([x, y]);
    }
    return { lab, field, anat, epiTrue, lost, edge };
  }, []);

  const up = useMemo(() => distortEPI(base.lost, base.field, N, pxPerHz, -1), [base, pxPerHz]);
  const corrected = useMemo(() => {
    const smooth = (s: number) => gaussianBlur(base.field, N, N, s);
    if (method === 'none') return up;
    if (method === 'fieldmap') return unwarpEPI(up, smooth(1.5), N, pxPerHz, -1);
    if (method === 'wrongsign') return unwarpEPI(up, smooth(1.5), N, pxPerHz, 1);
    if (method === 'synsdc') return unwarpEPI(up, smooth(5).map((v) => 0.65 * v), N, pxPerHz, -1);
    // Reverse phase-encoding pair: estimated field, both polarities corrected and combined with
    // weights favouring the polarity that stretched (rather than compressed) each region.
    const f = smooth(1);
    const down = distortEPI(base.lost, base.field, N, pxPerHz, 1);
    const a = unwarpEPI(up, f, N, pxPerHz, -1);
    const b = unwarpEPI(down, f, N, pxPerHz, 1);
    return a.map((v, i) => {
      const x = i % N;
      const y = Math.floor(i / N);
      const ya = Math.max(0, y - 1);
      const yb = Math.min(N - 1, y + 1);
      const g = ((f[yb * N + x] - f[ya * N + x]) * pxPerHz) / (yb - ya);
      const wa = Math.max(1e-3, 1 - g);
      const wb = Math.max(1e-3, 1 + g);
      return (wa * v + wb * b[i]) / (wa + wb);
    });
  }, [base, up, method, pxPerHz]);

  // Position of the frontal edge along the midline, and overall error against the undistorted EPI (with dropout).
  const frontEdge = (img: Float64Array) => {
    const x = N / 2;
    for (let y = 0; y < N; y++) if (img[y * N + x] > 0.12) return y;
    return N;
  };
  const shiftMm = (frontEdge(corrected) - frontEdge(base.lost)) * PX_MM;
  const total = base.lost.reduce((s, v) => s + v, 0);
  const err = (img: Float64Array) => (100 * img.reduce((s, v, i) => s + Math.abs(v - base.lost[i]), 0)) / total;
  const dropoutPct = (100 * (base.epiTrue.reduce((s, v) => s + v, 0) - total)) / base.epiTrue.reduce((s, v) => s + v, 0);
  const outline = (
    <g>
      {base.edge.map(([x, y], k) => (
        <rect key={k} x={x + 0.25} y={y + 0.25} width={0.5} height={0.5} fill="#ff4d4d" />
      ))}
    </g>
  );
  const label: Record<Method, string> = {
    none: 'Uncorrected',
    fieldmap: 'Field-map correction',
    pair: 'Reverse phase-encoding pair',
    synsdc: 'Fieldmap-less estimate',
    wrongsign: 'Field map, wrong polarity',
  };

  return (
    <div>
      <div className="demo-row three">
        <ImageView data={base.anat} w={N} h={N} vmin={0} vmax={1} title="T1-weighted (undistorted)" overlay={outline} />
        <ImageView data={up} w={N} h={N} vmin={0} vmax={0.5} title="EPI as acquired" overlay={outline} />
        <ImageView data={corrected} w={N} h={N} vmin={0} vmax={0.5} title={label[method]} overlay={outline} />
      </div>
      <div className="demo-controls">
        <Segmented
          label="Correction"
          options={[
            { value: 'none', label: 'None' },
            { value: 'fieldmap', label: 'Field map' },
            { value: 'pair', label: 'Reverse PE pair' },
            { value: 'synsdc', label: 'Fieldmap-less' },
            { value: 'wrongsign', label: 'Wrong polarity' },
          ]}
          value={method}
          onChange={setMethod}
        />
        <Slider label="Total readout time" unit="ms" min={15} max={60} step={1} value={ro} onChange={setRo} />
      </div>
      <div className="demo-readout">
        <span>
          frontal edge offset <b>{fmt(shiftMm, 2)} mm</b>
        </span>
        <span>
          image error <b>{err(up).toFixed(1)} % → {err(corrected).toFixed(1)} %</b>
        </span>
        <span>
          signal lost to dropout (not recoverable) <b>{dropoutPct.toFixed(1)} %</b>
        </span>
      </div>
      <p className="demo-note">
        The red outline comes from the undistorted anatomy. Phase encoding runs anterior–posterior; the field is the 3 T model used on the
        other pages, strongest above the frontal sinuses. Image error is measured against the undistorted EPI with its dropout, so that
        it reflects geometry only. The fieldmap-less estimate is a smooth field at about two thirds of the true amplitude, roughly what a
        registration with a prior on the distortion recovers; real performance varies.
      </p>
    </div>
  );
}
