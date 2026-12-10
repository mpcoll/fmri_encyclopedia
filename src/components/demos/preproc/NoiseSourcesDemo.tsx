/** Sources of noise: one voxel's series as a sum of components, their spectra after sampling at the TR, and where each is strongest. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { LABEL, brainPhantom, gaussianBlur, renderPhantom } from '../../../lib/fmri/image';
import { regressor, rng } from '../../../lib/fmri/glm';
import { imageGradient, periodogram } from '../../../lib/fmri/preproc';

type Key = 'bold' | 'thermal' | 'drift' | 'cardiac' | 'resp' | 'motion';
const COMP: { key: Key; label: string; color: string }[] = [
  { key: 'bold', label: 'BOLD (task)', color: 'var(--accent)' },
  { key: 'thermal', label: 'Thermal', color: 'var(--text-muted)' },
  { key: 'drift', label: 'Scanner drift', color: 'var(--c-decide)' },
  { key: 'cardiac', label: 'Cardiac', color: 'var(--c-pitfall)' },
  { key: 'resp', label: 'Respiration', color: 'var(--c-math)' },
  { key: 'motion', label: 'Head motion', color: 'var(--c-classic)' },
];
const DUR = 300;
const N = 48;

function components(tr: number): Record<Key, Float64Array> {
  const n = Math.floor(DUR / tr);
  const { randn } = rng(5);
  const t = Array.from({ length: n }, (_, k) => k * tr);
  // Heart rate drifts around 66 bpm; breathing around 15/min with varying depth.
  let phC = 0;
  let phR = 0;
  const fineDt = 0.02;
  const cardiac = new Float64Array(n);
  const resp = new Float64Array(n);
  let k = 0;
  for (let s = 0; s <= DUR && k < n; s += fineDt) {
    const hr = 1.1 + 0.08 * Math.sin((2 * Math.PI * s) / 47);
    const rr = 0.25 + 0.03 * Math.sin((2 * Math.PI * s) / 83);
    phC += 2 * Math.PI * hr * fineDt;
    phR += 2 * Math.PI * rr * fineDt;
    if (s >= t[k]) {
      const depth = 1 + 0.4 * Math.sin((2 * Math.PI * s) / 61);
      cardiac[k] = 0.55 * (Math.sin(phC) + 0.4 * Math.sin(2 * phC + 0.5));
      // Respiration: a fast part (B0 changes with chest motion) and a slow part (changes in breathing depth alter CO2).
      resp[k] = 0.45 * depth * Math.sin(phR) + 0.35 * Math.sin((2 * Math.PI * s) / 61 + 1);
      k++;
    }
  }
  const bold = regressor(
    Array.from({ length: Math.floor(DUR / 40) }, (_, i) => ({ onset: 10 + i * 40, duration: 20 })),
    tr,
    n,
  ).map((v) => 1.2 * v);
  const thermal = Float64Array.from(t, () => 0.45 * randn());
  const drift = Float64Array.from(t, (s) => 1.4 * (s / DUR - 0.5) + 0.6 * Math.sin((2 * Math.PI * s) / 260));
  const motion = Float64Array.from(t, (s) => (s > 120 ? -0.8 : 0) + (Math.abs(s - 200) < tr * 0.6 ? 2.2 : 0) + (s > 200 && s < 214 ? -0.6 * Math.exp(-(s - 200) / 6) : 0));
  return { bold, thermal, drift, cardiac, resp, motion };
}

function maps(): Record<Key, Float64Array> {
  const lab = brainPhantom(N);
  const s0 = gaussianBlur(renderPhantom(lab, { csf: 1, gm: 0.78, wm: 0.62 }), N, N, 0.6);
  const { gx, gy } = imageGradient(s0, N);
  const out = Object.fromEntries(COMP.map((c) => [c.key, new Float64Array(N * N)])) as Record<Key, Float64Array>;
  for (let i = 0; i < N * N; i++) {
    if (!lab[i]) continue;
    const x = ((i % N) + 0.5) / N * 2 - 1;
    const y = 1 - (Math.floor(i / N) + 0.5) / N * 2;
    const edge = Math.min(1, Math.hypot(gx[i], gy[i]) / 0.2);
    const csf = lab[i] === LABEL.csf ? 1 : 0;
    const vessel = Math.exp(-((x * x) / 0.01 + ((y - 0.1) ** 2) / 0.06)) + Math.exp(-((x * x) / 0.004 + ((y + 0.75) ** 2) / 0.02));
    out.thermal[i] = 0.5;
    out.drift[i] = 0.2 + 0.8 * edge;
    out.cardiac[i] = Math.min(1, 0.1 + 0.6 * csf + 0.9 * vessel);
    out.resp[i] = 0.35 + 0.4 * edge + 0.25 * csf;
    out.motion[i] = Math.min(1, 0.05 + edge);
    out.bold[i] = lab[i] === LABEL.gm ? 1 : 0.1;
  }
  return out;
}

export default function NoiseSourcesDemo() {
  const [tr, setTr] = useState(2);
  const [on, setOn] = useState<Record<Key, boolean>>({ bold: true, thermal: true, drift: true, cardiac: true, resp: true, motion: true });
  const [mapKey, setMapKey] = useState<Key>('cardiac');
  const comps = useMemo(() => components(tr), [tr]);
  const spatial = useMemo(maps, []);
  const n = comps.bold.length;
  const t = Array.from({ length: n }, (_, k) => k * tr);
  const sum = t.map((_, k) => COMP.reduce((s, c) => s + (on[c.key] ? comps[c.key][k] : 0), 0));
  const spectra = useMemo(
    () =>
      COMP.map((c) => {
        const { f, p } = periodogram(comps[c.key], tr);
        const amp = p.map((v) => Math.sqrt(v));
        const sm = amp.map((_, i) => (amp[Math.max(0, i - 1)] + amp[i] + amp[Math.min(amp.length - 1, i + 1)]) / 3);
        return { f, a: sm };
      }),
    [comps, tr],
  );
  const variance = (a: Float64Array) => {
    let m = 0;
    a.forEach((v) => (m += v));
    m /= a.length;
    let s = 0;
    a.forEach((v) => (s += (v - m) ** 2));
    return s / a.length;
  };
  const vars = COMP.map((c) => (on[c.key] ? variance(comps[c.key]) : 0));
  const total = vars.reduce((a, b) => a + b, 0) || 1;
  const nyq = 1 / (2 * tr);

  return (
    <div>
      <LinePlot
        x={t}
        xLabel="Time (s)"
        yLabel="Signal change (%)"
        height={200}
        yDomain={[-4, 4]}
        series={[{ y: sum, color: 'var(--text)' }, ...(on.bold ? [{ y: Array.from(comps.bold), color: 'var(--accent)', dashed: true }] : [])]}
        title="One grey-matter voxel: the sum of the selected components"
      />
      <LinePlot
        x={spectra[0].f}
        xLabel="Frequency (Hz)"
        yLabel="Amplitude"
        height={200}
        xDomain={[0, nyq]}
        series={COMP.map((c, j) => ({ y: on[c.key] ? spectra[j].a : spectra[j].a.map(() => NaN), color: c.color }))}
        title={`Spectrum of each component as sampled (up to the Nyquist frequency, ${nyq.toFixed(2)} Hz)`}
      />
      <div className="demo-legend">
        {COMP.map((c) => (
          <span key={c.key} style={{ ['--sw' as string]: c.color }}>{c.label}</span>
        ))}
      </div>
      <div className="demo-row">
        <ImageView data={spatial[mapKey]} w={N} h={N} colormap="hot" vmin={0} vmax={1} title={`Where ${COMP.find((c) => c.key === mapKey)!.label.toLowerCase()} is largest`} note="relative amplitude (schematic)" />
        <div className="demo-controls" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
          {COMP.map((c) => (
            <Checkbox key={c.key} label={c.label} checked={on[c.key]} onChange={(v) => setOn({ ...on, [c.key]: v })} />
          ))}
        </div>
      </div>
      <div className="demo-controls">
        <Segmented label="Map" options={COMP.map((c) => ({ value: c.key, label: c.label.split(' ')[0] }))} value={mapKey} onChange={setMapKey} />
        <Slider label="TR" unit="s" min={0.5} max={3} step={0.1} value={tr} onChange={setTr} format={(v) => v.toFixed(1)} />
      </div>
      <div className="demo-readout">
        {COMP.map((c, j) => (on[c.key] ? <span key={c.key}>{c.label.toLowerCase()} <b>{fmt((100 * vars[j]) / total, 2)} %</b></span> : null))}
      </div>
      <p className="demo-note">
        Readouts are each component&apos;s share of the voxel&apos;s variance. The heart beats at about 66 per minute and breathing at
        about 15 per minute, both with some variability. At TR 2 s the cardiac pulse folds back (aliases) to low apparent frequencies,
        smeared by heart-rate variability, and fast breathing lands near the Nyquist frequency; slow changes in breathing depth sit in
        the task band at any TR. With a TR of 0.5 s, the cardiac and breathing peaks appear near their true frequencies. The maps are schematic summaries of where each source
        is typically largest, not simulations.
      </p>
    </div>
  );
}
