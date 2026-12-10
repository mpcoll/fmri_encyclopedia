/** What happens to condition estimates when an event that evokes a response is left out of the model. */
import { useMemo, useState } from 'react';
import { Checkbox, Segmented, Slider } from '../ui';
import type { Ev } from '../../../lib/fmri/designs';
import { ar1Noise, constant, cosineDrift, gram, invert, ols, regressor, rng, type Column } from '../../../lib/fmri/glm';

const TR = 2;
const DUR = 600;
const N = DUR / TR;
const N_SIM = 300;
const TRUE_A = 1;
const TRUE_B = 0.6;

type Coupling = 'all' | 'a-only' | 'none';

function design(coupling: Coupling, seed: number) {
  const { rand } = rng(seed);
  const ev: Ev[] = [];
  let t = 6;
  let i = 0;
  const order: number[] = [];
  while (t < DUR - 20) {
    order.push(i % 2);
    i++;
    t += 4 - 3 * Math.log(1 - rand()); // at least 4 s, mean 7 s
  }
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  t = 6;
  const r2 = rng(seed + 100).rand;
  for (const c of order) {
    ev.push({ onset: t, duration: 1, cond: c });
    // Event C (e.g. feedback) 2 s after the trial.
    if (coupling === 'all' || (coupling === 'a-only' && c === 0)) ev.push({ onset: t + 2, duration: 1, cond: 2 });
    t += 4 - 3 * Math.log(1 - r2());
  }
  if (coupling === 'none') {
    // C occurs at random times, unrelated to the trials (e.g. spontaneous blinks or swallowing).
    const nC = order.length / 2;
    for (let k = 0; k < nC; k++) ev.push({ onset: 6 + r2() * (DUR - 30), duration: 1, cond: 2 });
  }
  return ev;
}

function Bars(props: { items: { label: string; truth: number; m: number; sd: number }[] }) {
  const W = 520;
  const H = 200;
  const m = { l: 40, r: 10, t: 12, b: 34 };
  const vals = props.items.flatMap((d) => [d.truth, d.m + d.sd, d.m - d.sd, 0]);
  const lo = Math.min(...vals) * 1.1;
  const hi = Math.max(...vals) * 1.1;
  const sy = (v: number) => m.t + ((hi - v) / (hi - lo)) * (H - m.t - m.b);
  const bw = (W - m.l - m.r) / props.items.length;
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Estimated and true effects">
      <line x1={m.l} x2={W - m.r} y1={sy(0)} y2={sy(0)} className="axis" />
      {props.items.map((d, i) => {
        const cx = m.l + bw * (i + 0.5);
        return (
          <g key={d.label}>
            <rect x={cx - 34} width={30} y={Math.min(sy(d.truth), sy(0))} height={Math.abs(sy(d.truth) - sy(0))} fill="var(--c-classic)" opacity={0.35} />
            <rect x={cx + 4} width={30} y={Math.min(sy(d.m), sy(0))} height={Math.abs(sy(d.m) - sy(0))} fill="var(--accent)" opacity={0.8} />
            <line x1={cx + 19} x2={cx + 19} y1={sy(d.m - d.sd)} y2={sy(d.m + d.sd)} stroke="var(--text)" />
            <text x={cx} y={H - 12} className="label" textAnchor="middle">{d.label}</text>
            <text x={cx + 19} y={sy(Math.max(d.m + d.sd, 0)) - 4} className="tick" textAnchor="middle">{d.m.toFixed(2)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function UnmodelledDemo() {
  const [coupling, setCoupling] = useState<Coupling>('a-only');
  const [modelC, setModelC] = useState(false);
  const [ampC, setAmpC] = useState(1);

  const res = useMemo(() => {
    const ev = design(coupling, 3);
    const rA = regressor(ev.filter((e) => e.cond === 0), TR, N);
    const rB = regressor(ev.filter((e) => e.cond === 1), TR, N);
    const rC = regressor(ev.filter((e) => e.cond === 2), TR, N);
    const nuis = [...cosineDrift(N, TR), constant(N)];
    const X: Column[] = modelC ? [rA, rB, rC, ...nuis] : [rA, rB, ...nuis];
    const inv = invert(gram(X));
    if (!inv) return null;
    const { randn } = rng(8);
    const a: number[] = [];
    const b: number[] = [];
    for (let k = 0; k < N_SIM; k++) {
      const e = ar1Noise(N, 0, 0.3, randn);
      const y = Array.from(rA, (v, i) => TRUE_A * 5 * v + TRUE_B * 5 * rB[i] + ampC * 5 * rC[i] + e[i]);
      const f = ols(X, y, inv);
      a.push(f.beta[0] / 5);
      b.push(f.beta[1] / 5);
    }
    const st = (x: number[]) => {
      const mm = x.reduce((s, v) => s + v, 0) / x.length;
      return { m: mm, sd: Math.sqrt(x.reduce((s, v) => s + (v - mm) ** 2, 0) / (x.length - 1)) };
    };
    const diff = a.map((v, i) => v - b[i]);
    return { A: st(a), B: st(b), D: st(diff) };
  }, [coupling, modelC, ampC]);

  return (
    <div>
      {res && (
        <Bars
          items={[
            { label: 'A vs baseline', truth: TRUE_A, ...res.A },
            { label: 'B vs baseline', truth: TRUE_B, ...res.B },
            { label: 'A − B', truth: TRUE_A - TRUE_B, ...res.D },
          ]}
        />
      )}
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>true effect</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>estimate (mean ± SD over {N_SIM} simulations)</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="When does the extra event C occur?"
          options={[
            { value: 'all', label: 'After every trial' },
            { value: 'a-only', label: 'After A trials only' },
            { value: 'none', label: 'At random times' },
          ]}
          value={coupling}
          onChange={setCoupling}
        />
        <Slider label="Response to C" min={0} max={2} step={0.1} value={ampC} onChange={setAmpC} />
        <Checkbox label="Include C in the model" checked={modelC} onChange={setModelC} />
      </div>
      <p className="demo-note">
        Trials of conditions A and B in random order, at least 4 s apart (mean 7 s), over 10 minutes. Event C, such as feedback, a
        response cue or an eye blink, evokes its own response, 2 s after the trial or at random. Anything not in the model is treated
        as part of the baseline or of the noise.
      </p>
    </div>
  );
}
