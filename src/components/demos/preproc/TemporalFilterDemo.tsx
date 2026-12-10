/** Temporal filtering: a high-pass filter (cosine drift regressors) removes slow 1/f noise, and the task too if the task is slow. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { constant, cosineDrift, eventOnsets, gram, invert, regressor, rng, type Column } from '../../../lib/fmri/glm';
import { dct, dctFreq } from '../../../lib/fmri/filtering';
import { makeResidualizer } from '../../../lib/fmri/preproc';
import type { StimEvent } from '../../../lib/fmri/hrf';

const N = 240;
const TR = 2;
const BETA = 0.8; // task amplitude, in units of the white-noise SD
const CUTOFFS = Array.from({ length: 59 }, (_, i) => 16 + 8 * i); // 16 … 480 s

/** Variance of each DCT component of the noise: white (1) plus 1/f drift, with extra power in the slowest two. */
function noiseWeights(drift: number): Float64Array {
  return Float64Array.from({ length: N }, (_, k) => {
    if (k === 0) return 0;
    const f = dctFreq(k, N, TR);
    return 1 + drift * (0.02 / f) + (k <= 2 ? 40 * drift : 0);
  });
}

interface Sens {
  /** t as an OLS GLM reports it: effect / sqrt(expected residual variance × (XᵀX)⁻¹). */
  t: number;
  /** Effect / true SD of its estimate: the t a correct noise model would give on average. */
  honest: number;
}

/** Sensitivity of the task contrast with cosine regressors below 1/cutoff, under noise with DCT-component variances w. */
function sensitivity(x: Column, w: Float64Array, cutoff: number | null): Sens {
  const X = [x, ...(cutoff ? cosineDrift(N, TR, 1 / cutoff) : []), constant(N)];
  const inv = invert(gram(X));
  if (!inv) return { t: 0, honest: 0 };
  const a = new Float64Array(N);
  X.forEach((c, j) => {
    const g = inv[0][j];
    for (let t = 0; t < N; t++) a[t] += g * c[t];
  });
  const ca = dct(a);
  let vTrue = 0;
  for (let k = 0; k < N; k++) vTrue += w[k] * ca[k] * ca[k];
  // Expected residual variance: trace(R V) / (n − p), with V diagonal in the DCT basis.
  const Q: Float64Array[] = [];
  for (const c of X) {
    const q = Float64Array.from(c);
    for (const e of Q) {
      let d = 0;
      for (let t = 0; t < N; t++) d += e[t] * q[t];
      for (let t = 0; t < N; t++) q[t] -= d * e[t];
    }
    const nn = Math.sqrt(q.reduce((s, v) => s + v * v, 0));
    if (nn > 1e-9) Q.push(q.map((v) => v / nn));
  }
  const lev = new Float64Array(N);
  for (const q of Q) {
    const cq = dct(q);
    for (let k = 0; k < N; k++) lev[k] += cq[k] * cq[k];
  }
  let tr = 0;
  for (let k = 0; k < N; k++) tr += w[k] * (1 - lev[k]);
  const s2 = tr / (N - Q.length);
  const vAssumed = s2 * inv[0][0];
  return { t: BETA / Math.sqrt(vAssumed), honest: BETA / Math.sqrt(vTrue) };
}

function blocks(period: number): StimEvent[] {
  const out: StimEvent[] = [];
  for (let t = 0; t < N * TR; t += period) out.push({ onset: t + period / 2, duration: period / 2 });
  return out;
}

export default function TemporalFilterDemo() {
  const [design, setDesign] = useState<'blocks' | 'events'>('blocks');
  const [period, setPeriod] = useState(60);
  const [cutoff, setCutoff] = useState(128);
  const [drift, setDrift] = useState(1);

  const x = useMemo(() => {
    if (design === 'blocks') return regressor(blocks(period), TR, N);
    const { rand } = rng(5);
    const ev = eventOnsets({ duration: N * TR - 20, meanSoa: 8, minSoa: 4, jitter: 'exponential', start: 6, rand }).map((o) => ({ onset: o, duration: 1 }));
    const r = regressor(ev, TR, N);
    const mx = Math.max(...r);
    return r.map((v) => v / mx);
  }, [design, period]);
  const w = useMemo(() => noiseWeights(drift), [drift]);

  const curve = useMemo(() => CUTOFFS.map((c) => sensitivity(x, w, c)), [x, w]);
  const tCurve = curve.map((c) => c.t);
  const hCurve = curve.map((c) => c.honest);
  const none = useMemo(() => sensitivity(x, w, null), [x, w]);
  const tNone = none.t;
  const now = useMemo(() => sensitivity(x, w, cutoff), [x, w, cutoff]);
  const tNow = now.t;
  const best = CUTOFFS[hCurve.indexOf(Math.max(...hCurve))];

  // One realization: task plus noise built from the same spectrum.
  const sim = useMemo(() => {
    const { randn } = rng(21);
    const coefs = Float64Array.from(w, (v) => Math.sqrt(v) * randn());
    const noise = new Float64Array(N);
    for (let k = 1; k < N; k++) {
      const c = coefs[k];
      for (let t = 0; t < N; t++) noise[t] += c * Math.sqrt(2 / N) * Math.cos((Math.PI / N) * (t + 0.5) * k);
    }
    const y = Float64Array.from(noise, (v, t) => v + BETA * x[t]);
    const res = makeResidualizer([constant(N), ...cosineDrift(N, TR, 1 / cutoff)]);
    const xr = res(x);
    const xm = x.reduce((a, b) => a + b, 0) / N;
    const keep = xr.reduce((a, v) => a + v * v, 0) / x.reduce((a, v) => a + (v - xm) ** 2, 0);
    const nm = noise.reduce((a, b) => a + b, 0) / N;
    const nr = res(noise);
    const removed = 1 - nr.reduce((a, v) => a + v * v, 0) / noise.reduce((a, v) => a + (v - nm) ** 2, 0);
    const ym = y.reduce((a, b) => a + b, 0) / N;
    return { y: Array.from(y, (v) => v - ym), yf: Array.from(res(y)), model: Array.from(xr, (v) => BETA * v), keep, removed };
  }, [w, x, cutoff]);

  const spec = useMemo(() => {
    const cx = dct(x);
    const f: number[] = [];
    const noise: number[] = [];
    const task: number[] = [];
    for (let k = 1; k < 120; k++) {
      f.push(dctFreq(k, N, TR));
      noise.push(Math.log10(w[k]));
      task.push(Math.log10(Math.max(1e-3, (BETA * cx[k]) ** 2)));
    }
    return { f, noise, task };
  }, [x, w]);

  const time = Array.from({ length: N }, (_, i) => i * TR);
  return (
    <div>
      <LinePlot
        x={time}
        xLabel="Time (s)"
        yLabel="Signal (a.u.)"
        height={200}
        series={[
          { y: sim.y, color: 'var(--text-muted)' },
          { y: sim.yf, color: 'var(--accent)' },
          { y: sim.model, color: 'var(--c-math)', dashed: true },
        ]}
        title="One simulated voxel"
      />
      <div className="demo-row">
        <LinePlot
          x={spec.f}
          width={420}
          xLabel="Frequency (Hz)"
          yLabel="log₁₀ power"
          height={220}
          yDomain={[-3, 3]}
          series={[
            { y: spec.noise, color: 'var(--text-muted)' },
            { y: spec.task, color: 'var(--c-math)' },
          ]}
          spans={[{ x0: 0, x1: 1 / cutoff, label: 'removed', color: 'var(--c-math)' }]}
          vlines={design === 'blocks' ? [{ x: 1 / period, label: '1/period' }] : []}
          title="Power spectrum"
        />
        <LinePlot
          x={CUTOFFS}
          width={420}
          xLabel="High-pass cutoff (s)"
          yLabel="t"
          height={220}
          yDomain={[0, Math.max(...tCurve, ...hCurve, tNone, none.honest) * 1.1]}
          series={[
            { y: hCurve, color: 'var(--accent)' },
            { y: tCurve, color: 'var(--accent)', dashed: true },
            { y: CUTOFFS.map(() => none.honest), color: 'var(--text-muted)' },
            { y: CUTOFFS.map(() => tNone), color: 'var(--text-muted)', dashed: true },
          ]}
          vlines={[{ x: cutoff, label: 'current' }]}
          title="t vs cutoff: honest (solid), GLM (dashed); grey: no filter"
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>raw signal / noise power</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>filtered signal</span>
        <span style={{ ['--sw' as string]: 'var(--c-math)' }}>task (after filtering) / task power</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="Design"
          options={[
            { value: 'blocks', label: 'Blocks' },
            { value: 'events', label: 'Jittered events' },
          ]}
          value={design}
          onChange={setDesign}
        />
        {design === 'blocks' && <Slider label="Block cycle (on + off)" unit="s" min={20} max={240} step={10} value={period} onChange={setPeriod} />}
        <Slider label="High-pass cutoff" unit="s" min={16} max={480} step={8} value={cutoff} onChange={setCutoff} />
        <Slider label="Drift (1/f noise) strength" min={0} max={3} step={0.25} value={drift} onChange={setDrift} />
      </div>
      <div className="demo-readout">
        <span>
          task variance kept <b>{Math.round(100 * sim.keep)} %</b>
        </span>
        <span>
          noise variance removed <b>{Math.round(100 * sim.removed)} %</b>
        </span>
        <span>
          honest t <b>{fmt(now.honest, 2)}</b> (no filter {fmt(none.honest, 2)})
        </span>
        <span>
          GLM t, white-noise model <b>{fmt(tNow, 2)}</b> (no filter {fmt(tNone, 2)})
        </span>
        <span>
          best cutoff for this design <b>{best} s</b>
        </span>
      </div>
      <p className="demo-note">
        An 8-minute run (240 volumes, TR 2 s). Noise is white plus a 1/f component and a slow scanner drift; the filter is a set of
        cosine regressors with periods longer than the cutoff, as in SPM and Nilearn. Honest t is the task effect divided by the true
        standard deviation of its estimate: what a correct noise model would report on average. GLM t is what an ordinary least-squares
        model that assumes white noise reports; its error estimate includes any drift left in the residuals, but it ignores that the
        remaining slow noise is correlated in time. Where GLM t exceeds honest t, the model is overconfident and false positives rise;
        prewhitening corrects this (see the GLM section).
      </p>
    </div>
  );
}
