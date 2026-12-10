/** Field maps: phase wrapping in a dual-echo phase-difference map, and correction with a field map or a blip-up/blip-down pair. */
import { useMemo, useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { TISSUES_3T, signal90 } from '../../../lib/fmri/mr';
import { brainPhantom, distortEPI, fieldMap3T, gaussianBlur, renderPhantom, tissueValues, unwarpEPI } from '../../../lib/fmri/image';

const N = 96; // 2 mm display pixels over 192 mm
const PX_MM = 2;
const MATRIX = 64;
const VOXEL_MM = 3;
const ESP_MS = 0.55;
const MM_PER_HZ = (VOXEL_MM * MATRIX * ESP_MS) / 1000; // displacement (mm) per Hz of off-resonance
const PX_PER_HZ = MM_PER_HZ / PX_MM;

type Method = 'none' | 'fieldmap' | 'topup';

export default function FieldMapDemo() {
  const [field, setField] = useState<'3' | '7'>('3');
  const [dte, setDte] = useState(2.46);
  const [method, setMethod] = useState<Method>('fieldmap');
  const [err, setErr] = useState(0);

  const base = useMemo(() => {
    const lab = brainPhantom(N);
    const img = gaussianBlur(renderPhantom(lab, tissueValues(TISSUES_3T, (t) => signal90(t, 2000, 30))), N, N, 0.6);
    return { lab, img, f3: fieldMap3T(N) };
  }, []);
  const scale = field === '7' ? 7 / 3 : 1;
  const fieldHz = useMemo(() => base.f3.map((v, i) => (base.lab[i] ? v * scale : 0)), [base, scale]);
  const phase = useMemo(
    () =>
      fieldHz.map((f, i) => {
        if (!base.lab[i]) return 0;
        const p = 2 * Math.PI * f * (dte / 1000);
        return Math.atan2(Math.sin(p), Math.cos(p)); // wrapped to (−π, π]
      }),
    [fieldHz, dte, base],
  );
  const up = useMemo(() => distortEPI(base.img, base.f3.map((v) => v * scale), N, PX_PER_HZ, -1), [base, scale]);
  const down = useMemo(() => distortEPI(base.img, base.f3.map((v) => v * scale), N, PX_PER_HZ, 1), [base, scale]);
  const corrected = useMemo(() => {
    const full = base.f3.map((v) => v * scale);
    if (method === 'none') return up;
    if (method === 'fieldmap') return unwarpEPI(up, full.map((v) => v * (1 + err / 100)), N, PX_PER_HZ, -1);
    // Blip-up/blip-down: the field is estimated from the pair, and the two corrected images are averaged with
    // weights favouring, at each voxel, the polarity that stretched (rather than compressed) that region.
    const a = unwarpEPI(up, full, N, PX_PER_HZ, -1);
    const b = unwarpEPI(down, full, N, PX_PER_HZ, 1);
    const jac = (dir: number, i: number) => {
      const x = i % N;
      const y = Math.floor(i / N);
      const ya = Math.max(0, y - 1);
      const yb = Math.min(N - 1, y + 1);
      return Math.max(1e-3, 1 + (dir * (full[yb * N + x] - full[ya * N + x]) * PX_PER_HZ) / (yb - ya));
    };
    return a.map((v, i) => {
      const wa = jac(-1, i);
      const wb = jac(1, i);
      return (wa * v + wb * b[i]) / (wa + wb);
    });
  }, [base, scale, method, err, up, down]);

  let fmax = 0;
  fieldHz.forEach((v) => (fmax = Math.max(fmax, v)));
  const wraps = Math.floor((2 * Math.PI * fmax * (dte / 1000) + Math.PI) / (2 * Math.PI));
  const total = base.img.reduce((s, v) => s + v, 0);
  const residual = corrected.reduce((s, v, i) => s + Math.abs(v - base.img[i]), 0) / total;
  const before = up.reduce((s, v, i) => s + Math.abs(v - base.img[i]), 0) / total;

  return (
    <div>
      <div className="demo-row">
        <ImageView data={fieldHz} w={N} h={N} colormap="hot" vmin={0} vmax={330} colorbarLabel="Hz" title="True field offset" />
        <ImageView data={phase} w={N} h={N} colormap="rdbu" vmin={-Math.PI} vmax={Math.PI} colorbarLabel="rad" title={`Phase difference, ΔTE = ${dte.toFixed(2)} ms`} note={wraps > 0 ? `${wraps} wrap${wraps > 1 ? 's' : ''}: needs unwrapping` : 'no wrapping inside the brain'} />
      </div>
      <div className="demo-row three">
        <ImageView data={up} w={N} h={N} vmin={0} vmax={0.5} title="EPI, blip up" />
        <ImageView data={down} w={N} h={N} vmin={0} vmax={0.5} title="EPI, blip down" />
        <ImageView data={corrected} w={N} h={N} vmin={0} vmax={0.5} title={method === 'none' ? 'Uncorrected (blip up)' : 'Corrected'} />
      </div>
      <div className="demo-controls">
        <Segmented
          label="Field strength"
          options={[
            { value: '3', label: '3 T' },
            { value: '7', label: '7 T' },
          ]}
          value={field}
          onChange={setField}
        />
        <Slider label="Echo-time difference (ΔTE)" unit="ms" min={1} max={10} step={0.02} value={dte} onChange={setDte} format={(v) => v.toFixed(2)} />
        <Segmented
          label="Correction"
          options={[
            { value: 'none', label: 'None' },
            { value: 'fieldmap', label: 'Field map' },
            { value: 'topup', label: 'Blip-up/down pair' },
          ]}
          value={method}
          onChange={setMethod}
        />
        {method === 'fieldmap' && <Slider label="Error in the field map" unit="%" min={-50} max={50} step={5} value={err} onChange={setErr} />}
      </div>
      <div className="demo-readout">
        <span>
          largest displacement <b>{fmt(fmax * MM_PER_HZ, 2)} mm</b>
        </span>
        <span>
          image error before correction <b>{(100 * before).toFixed(1)} %</b>
        </span>
        <span>
          after <b>{(100 * residual).toFixed(1)} %</b>
        </span>
      </div>
      <p className="demo-note">
        A 64-line EPI with 3 mm voxels and 0.55 ms echo spacing; signal dropout is left out so that only geometric distortion is
        shown. Image error is the summed absolute difference from the undistorted image, as a fraction of the total signal. The
        blip-up/blip-down option uses the true field, as an idealized estimate from the pair, and a simple weighted average of the
        two corrected images; TOPUP uses a joint least-squares restoration, which does better in compressed regions.
      </p>
    </div>
  );
}
