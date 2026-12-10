/** Physiological noise correction: RETROICOR Fourier terms in cardiac and respiratory phase, plus slow respiration-volume and heart-rate regressors. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider, fmt, linearScale } from '../ui';
import { constant, ols, rng, type Column } from '../../../lib/fmri/glm';
import { binSpectrum, convolveFn, crf, dctSpectrum, fourierTerms, phaseFromPeaks, rrf } from '../../../lib/fmri/filtering';
import { aliasFreq } from '../../../lib/fmri/acq';

const DUR = 300; // s
const DT = 0.05; // physiological sampling (s)

const cardWave = (p: number) => Math.cos(p) + 0.6 * Math.cos(2 * p + 0.8) + 0.3 * Math.cos(3 * p + 1.5);
const respWave = (p: number) => Math.cos(p) + 0.25 * Math.cos(2 * p + 0.5);

/** Slow random fluctuation on a 1-s grid, interpolated at time t. */
function slow(seed: number, tau: number) {
  const { randn } = rng(seed);
  const n = DUR + 60;
  const v = new Float64Array(n);
  const r = Math.exp(-1 / tau);
  v[0] = randn();
  for (let i = 1; i < n; i++) v[i] = r * v[i - 1] + Math.sqrt(1 - r * r) * randn();
  return (t: number) => {
    const i = Math.max(0, Math.min(n - 2, Math.floor(t)));
    const f = t - i;
    return v[i] * (1 - f) + v[i + 1] * f;
  };
}

/** Physiology over the run: heartbeat and breath peak times, heart rate and respiration volume on a fine grid. */
function physiology() {
  const { randn } = rng(3);
  const hrSlow = slow(8, 15);
  const rrSlow = slow(9, 25);
  const depthSlow = slow(10, 12);
  const hr = (t: number) => 66 + 4 * hrSlow(t);
  const rr = (t: number) => 15 + 2 * rrSlow(t);
  const deep = [70, 190];
  const beats: number[] = [-0.5];
  while (beats[beats.length - 1] < DUR + 2) {
    const t = beats[beats.length - 1];
    beats.push(t + 60 / hr(t) + 0.02 * randn());
  }
  const breaths: number[] = [-2];
  while (breaths[breaths.length - 1] < DUR + 6) {
    const t = breaths[breaths.length - 1];
    breaths.push(t + 60 / rr(t) + 0.3 * randn());
  }
  const depth = (t: number) => 1 + 0.2 * depthSlow(t) + deep.reduce((a, d) => a + 1.6 * Math.exp(-((t - d) ** 2) / (2 * 2.5 ** 2)), 0);
  const nFine = Math.round((DUR + 10) / DT);
  const tFine = Float64Array.from({ length: nFine }, (_, i) => i * DT);
  // Respiration volume per time (depth × rate) and heart rate, minus their means.
  const rv = Float64Array.from(tFine, (t) => depth(t) * (rr(t) / 15));
  const hrF = Float64Array.from(tFine, (t) => hr(t));
  const mRv = rv.reduce((a, b) => a + b, 0) / nFine;
  const mHr = hrF.reduce((a, b) => a + b, 0) / nFine;
  const rvConv = convolveFn(rv.map((v) => v - mRv), DT, rrf);
  const hrConv = convolveFn(hrF.map((v) => v - mHr), DT, crf);
  // The "true" responses differ slightly from the canonical functions (a 15 % slower respiratory response).
  const rvTrue = convolveFn(rv.map((v) => v - mRv), DT, (t) => rrf(t / 1.15) / 1.15);
  return { beats, breaths, depth, hr, rr, rvConv, hrConv, rvTrue };
}

const REGIONS = {
  cortex: { card: 0.5, resp: 0.6, rv: 0.9, hr: 0.6, label: 'cortex' },
  brainstem: { card: 1.8, resp: 1.1, rv: 0.9, hr: 0.6, label: 'brainstem' },
} as const;

function zs(a: ArrayLike<number>): Float64Array {
  const n = a.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += a[i];
  m /= n;
  let s = 0;
  for (let i = 0; i < n; i++) s += (a[i] - m) ** 2;
  s = Math.sqrt(s / n) || 1;
  return Float64Array.from(a, (v) => (v - m) / s);
}

function Scatter(props: { phase: ArrayLike<number>; y: ArrayLike<number>; fit: (p: number) => number; truth: (p: number) => number; title: string; color: string }) {
  const W = 420;
  const H = 210;
  const m = { l: 40, r: 10, t: 22, b: 36 };
  const sx = linearScale([0, 2 * Math.PI], [m.l, W - m.r]);
  const ys = Array.from(props.y);
  const lim = Math.max(3, ...ys.map(Math.abs)) * 1.05;
  const sy = linearScale([-lim, lim], [H - m.b, m.t]);
  const grid = Array.from({ length: 101 }, (_, i) => (i / 100) * 2 * Math.PI);
  const path = (f: (p: number) => number) => grid.map((p, i) => `${i ? 'L' : 'M'}${sx(p).toFixed(1)},${sy(f(p)).toFixed(1)}`).join('');
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.title}>
      <text x={m.l} y={14} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>{props.title}</text>
      <line x1={m.l} x2={W - m.r} y1={sy(0)} y2={sy(0)} className="grid" />
      <line x1={m.l} x2={W - m.r} y1={H - m.b} y2={H - m.b} className="axis" />
      {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 2 * Math.PI].map((p, i) => (
        <text key={i} x={sx(p)} y={H - m.b + 15} className="tick" textAnchor="middle">{['0', 'π/2', 'π', '3π/2', '2π'][i]}</text>
      ))}
      <text x={(m.l + W - m.r) / 2} y={H - 4} className="label" textAnchor="middle">phase in the cycle</text>
      {ys.map((v, i) => (
        <circle key={i} cx={sx(props.phase[i])} cy={sy(v)} r={1.8} fill="var(--text-muted)" opacity={0.55} />
      ))}
      <path d={path(props.truth)} fill="none" stroke="var(--text)" strokeWidth={1.2} strokeDasharray="4 3" />
      <path d={path(props.fit)} fill="none" stroke={props.color} strokeWidth={2.2} />
    </svg>
  );
}

export default function PhysioDemo() {
  const [tr, setTr] = useState(2);
  const [cOrder, setCOrder] = useState(3);
  const [rOrder, setROrder] = useState(4);
  const [slowRegs, setSlowRegs] = useState(false);
  const [region, setRegion] = useState<'cortex' | 'brainstem'>('cortex');
  const phys = useMemo(physiology, []);
  const R = REGIONS[region];

  const res = useMemo(() => {
    const n = Math.floor(DUR / tr);
    const t = Float64Array.from({ length: n }, (_, i) => i * tr);
    const phC = phaseFromPeaks(phys.beats, t);
    const phR = phaseFromPeaks(phys.breaths, t);
    const at = (a: Float64Array) => Float64Array.from(t, (ti) => a[Math.min(a.length - 1, Math.round(ti / DT))]);
    const rvReg = zs(at(phys.rvConv));
    const hrReg = zs(at(phys.hrConv));
    const rvTrue = zs(at(phys.rvTrue));
    const { randn } = rng(31);
    const card = Float64Array.from(phC, (p) => R.card * cardWave(p));
    const resp = Float64Array.from(phR, (p, i) => R.resp * phys.depth(t[i]) * respWave(p));
    const slowPart = Float64Array.from(t, (_, i) => R.rv * rvTrue[i] + R.hr * hrReg[i]);
    const physio = Float64Array.from(t, (_, i) => card[i] + resp[i] + slowPart[i]);
    const y = Float64Array.from(physio, (v) => 100 + v + randn());

    const cT = fourierTerms(phC, cOrder);
    const rT = fourierTerms(phR, rOrder);
    const sT: Column[] = slowRegs ? [rvReg, hrReg] : [];
    const X = [constant(n), ...cT, ...rT, ...sT];
    const fit = ols(X, y);
    const b = fit.beta;
    const part = (from: number, cols: Column[]) => Float64Array.from(t, (_, i) => cols.reduce((a, c, j) => a + b[from + j] * c[i], 0));
    const cFit = part(1, cT);
    const rFit = part(1 + cT.length, rT);
    const sFit = part(1 + cT.length + rT.length, sT);
    const resid = Float64Array.from(y, (v, i) => v - b[0] - cFit[i] - rFit[i] - sFit[i]);
    const ym = y.reduce((a, v) => a + v, 0) / n;
    const vY = y.reduce((a, v) => a + (v - ym) ** 2, 0);
    const vR = resid.reduce((a, v) => a + v * v, 0);
    const pm = physio.reduce((a, v) => a + v, 0) / n;
    const vP = physio.reduce((a, v) => a + (v - pm) ** 2, 0);
    const miss = physio.reduce((a, v, i) => a + (v - pm - cFit[i] - rFit[i] - sFit[i]) ** 2, 0);
    // Partial residuals for the phase plots: the data minus everything except that component's fit.
    const yc = Float64Array.from(y, (v, i) => v - b[0] - rFit[i] - sFit[i]);
    const yr = Float64Array.from(y, (v, i) => (v - b[0] - cFit[i] - sFit[i]) / phys.depth(t[i]));
    const coef = (from: number, order: number) => (p: number) => {
      let s = 0;
      for (let m = 1; m <= order; m++) s += b[from + 2 * (m - 1)] * Math.cos(m * p) + b[from + 2 * (m - 1) + 1] * Math.sin(m * p);
      return s;
    };
    const binW = Math.max(1, Math.round(n / 45));
    const before = binSpectrum(dctSpectrum(y, tr), binW);
    const after = binSpectrum(dctSpectrum(resid, tr), binW);
    return {
      n,
      phC,
      phR,
      yc,
      yr,
      cCurve: coef(1, cOrder),
      rCurve: (p: number) => coef(1 + cT.length, rOrder)(p),
      removed: 1 - vR / vY,
      captured: 1 - miss / vP,
      df: X.length - 1,
      spec: { f: before.f, before: before.p.map((v) => Math.log10(v + 1e-6)), after: after.p.map((v) => Math.log10(v + 1e-6)) },
    };
  }, [tr, cOrder, rOrder, slowRegs, phys, R]);

  const fCard = 66 / 60;
  const fResp = 15 / 60;
  return (
    <div>
      <div className="demo-row">
        <Scatter phase={res.phC} y={res.yc} fit={res.cCurve} truth={(p) => R.card * cardWave(p)} title="Data vs cardiac phase" color="var(--c-pitfall)" />
        <Scatter phase={res.phR} y={res.yr} fit={res.rCurve} truth={(p) => R.resp * respWave(p)} title="Data vs respiratory phase" color="var(--accent)" />
      </div>
      <LinePlot
        x={res.spec.f}
        xLabel="Frequency (Hz)"
        yLabel="log₁₀ power"
        height={200}
        series={[
          { y: res.spec.before, color: 'var(--text-muted)' },
          { y: res.spec.after, color: 'var(--accent)' },
        ]}
        vlines={[
          { x: aliasFreq(fCard, tr), label: 'cardiac (aliased)', color: 'var(--c-pitfall)' },
          { x: aliasFreq(fResp, tr), label: aliasFreq(fResp, tr) < 0.4 / tr ? 'respiration' : undefined, color: 'var(--accent)' },
        ]}
        title="Spectrum of the voxel"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>before correction</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>after correction</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="Voxel"
          options={[
            { value: 'cortex', label: 'Cortex' },
            { value: 'brainstem', label: 'Brainstem' },
          ]}
          value={region}
          onChange={setRegion}
        />
        <Slider label="TR" unit="s" min={0.5} max={3} step={0.1} value={tr} onChange={setTr} format={(v) => v.toFixed(1)} />
        <Slider label="Cardiac Fourier order" min={0} max={4} step={1} value={cOrder} onChange={setCOrder} />
        <Slider label="Respiratory Fourier order" min={0} max={4} step={1} value={rOrder} onChange={setROrder} />
        <Checkbox label="Respiration-volume and heart-rate regressors" checked={slowRegs} onChange={setSlowRegs} />
      </div>
      <div className="demo-readout">
        <span>
          variance removed <b>{Math.round(100 * res.removed)} %</b>
        </span>
        <span>
          physiological noise captured <b>{Math.round(100 * res.captured)} %</b>
        </span>
        <span>
          regressors used <b>{res.df}</b> of {res.n} volumes
        </span>
        <span>
          heartbeat ({fmt(fCard, 2)} Hz) appears at <b>{fmt(aliasFreq(fCard, tr), 3)} Hz</b>
        </span>
      </div>
      <p className="demo-note">
        A 5-minute run with a heart rate around 66 beats per minute, about 15 breaths per minute, slow changes in both and two deep
        breaths. The voxel signal contains a cardiac waveform and a respiratory waveform locked to their cycles, slow responses to changes
        in breathing and heart rate, and white noise of unit SD. Points in the phase plots are volumes, after removing the other fitted
        components; the dashed curve is the true waveform, the solid curve the RETROICOR fit. Phases are computed at the start of each
        volume; real implementations use each slice&apos;s acquisition time.
      </p>
    </div>
  );
}
