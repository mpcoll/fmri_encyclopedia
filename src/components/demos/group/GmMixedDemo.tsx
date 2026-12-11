/**
 * Simulated summary-statistics data: each participant has a true effect drawn from the population and a
 * first-level estimate with known standard error. Compares ordinary least squares on the estimates, fixed effects
 * (inverse-variance weights, within-participant error only) and mixed effects (weights including the
 * between-participant variance), on one dataset and over many.
 */
import { useMemo, useState } from 'react';
import { Slider, fmt, linearScale, niceTicks } from '../ui';
import { groupEstimate, mixedRates, simulateMixed, MIXED_LABELS, type MixedMethod } from '../../../lib/fmri/group-models';
import { rng } from '../../../lib/fmri/glm';
import { tQuantile } from '../../../lib/fmri/stats';

const METHODS: MixedMethod[] = ['ols', 'ffx', 'mfx'];
const MCOL: Record<MixedMethod, string> = { ols: 'var(--accent)', ffx: 'var(--c-pitfall)', mfx: 'var(--c-choose)' };
const REPS = 2000;

function Forest(props: {
  est: number[];
  se: number[];
  truth: number[];
  mu: number;
  groups: { m: MixedMethod; est: number; lo: number; hi: number }[];
}) {
  const { est, se, truth, mu, groups } = props;
  const n = est.length;
  const W = 640;
  const rowH = Math.max(4, Math.min(11, 300 / n));
  const top = 16;
  const H = top + n * rowH + 18 + groups.length * 16 + 30;
  const lo = Math.min(...est.map((e, i) => e - 1.96 * se[i]), ...groups.map((g) => g.lo), mu - 0.5);
  const hi = Math.max(...est.map((e, i) => e + 1.96 * se[i]), ...groups.map((g) => g.hi), mu + 0.5);
  const sx0 = linearScale([lo, hi], [190, W - 12]);
  // Rounded so that server and browser render identical attributes.
  const sx = (v: number) => Math.round(sx0(v) * 10) / 10;
  const ticks = niceTicks(lo, hi, 6);
  const maxSe = Math.max(...se);
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Forest plot of participant estimates and group estimates">
      <text x={0} y={12} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
        One simulated study: participant estimates ± 1.96 SE
      </text>
      <line x1={sx(0)} x2={sx(0)} y1={top} y2={H - 26} stroke="var(--text-muted)" strokeDasharray="3 3" />
      <line x1={sx(mu)} x2={sx(mu)} y1={top} y2={H - 26} stroke="var(--c-decide)" strokeWidth={1.5} />
      {est.map((e, i) => {
        const y = Math.round((top + i * rowH + rowH / 2) * 10) / 10;
        const op = Math.round((0.35 + 0.65 * (1 - se[i] / maxSe)) * 100) / 100;
        return (
          <g key={i}>
            <line x1={sx(e - 1.96 * se[i])} x2={sx(e + 1.96 * se[i])} y1={y} y2={y} stroke="var(--text-muted)" strokeOpacity={op} />
            <circle cx={sx(e)} cy={y} r={Math.min(3, rowH / 2)} fill="var(--text)" fillOpacity={op} />
            <circle cx={sx(truth[i])} cy={y} r={1.6} fill="var(--c-decide)" />
          </g>
        );
      })}
      {groups.map((g, k) => {
        const y = top + n * rowH + 18 + k * 16;
        return (
          <g key={g.m}>
            <text x={0} y={y + 4} className="tick">
              {MIXED_LABELS[g.m]}
            </text>
            <line x1={sx(g.lo)} x2={sx(g.hi)} y1={y} y2={y} stroke={MCOL[g.m]} strokeWidth={3} />
            <circle cx={sx(g.est)} cy={y} r={4} fill={MCOL[g.m]} />
          </g>
        );
      })}
      {ticks.map((t) => (
        <text key={t} x={sx(t)} y={H - 12} className="tick" textAnchor="middle">
          {t}
        </text>
      ))}
      <text x={0} y={H - 12} className="tick">
        effect (arbitrary units)
      </text>
    </svg>
  );
}

export default function GmMixedDemo() {
  const [n, setN] = useState(20);
  const [sigmaB, setSigmaB] = useState(1);
  const [hetero, setHetero] = useState(4);
  const [mu, setMu] = useState(0.5);
  const [seed, setSeed] = useState(1);
  const params = { n, mu, sigmaB, seW: 1, hetero };

  const one = useMemo(() => {
    const { rand, randn } = rng(seed * 101 + 7);
    const d = simulateMixed(params, randn, rand);
    const groups = METHODS.map((m) => {
      const g = groupEstimate(d, m);
      const q = tQuantile(0.975, Math.min(g.df, 1e4));
      return { m, est: g.est, lo: g.est - q * g.se, hi: g.est + q * g.se, g };
    });
    return { d, groups };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, mu, sigmaB, hetero, seed]);

  const rates = useMemo(() => {
    const nul = mixedRates({ ...params, mu: 0 }, REPS, 11);
    const pow = mixedRates(params, REPS, 12);
    return { nul, pow };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, mu, sigmaB, hetero]);

  const mfx = one.groups.find((g) => g.m === 'mfx')!.g;
  return (
    <div>
      <div className="demo-controls">
        <Slider label="Participants" value={n} min={6} max={60} onChange={setN} />
        <Slider label="Between-participant SD of true effects" value={sigmaB} min={0} max={2} step={0.1} onChange={setSigmaB} />
        <Slider label="First-level SE: largest / smallest" value={hetero} min={1} max={20} step={1} onChange={setHetero} />
        <Slider label="True population effect" value={mu} min={0} max={1.5} step={0.05} onChange={setMu} />
        <button type="button" className="demo-button" onClick={() => setSeed((k) => k + 1)}>
          Simulate another study
        </button>
      </div>
      <Forest est={one.d.est} se={one.d.se} truth={one.d.b} mu={mu} groups={one.groups.map(({ m, est, lo, hi }) => ({ m, est, lo, hi }))} />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>true population effect (line) and true participant effects (dots)</span>
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>participant estimates (fainter = noisier)</span>
      </div>
      <table className="demo-table">
        <thead>
          <tr>
            <th>Over {REPS} simulated studies</th>
            {METHODS.map((m) => (
              <th key={m} style={{ boxShadow: `inset 0 -3px 0 ${MCOL[m]}` }}>
                {MIXED_LABELS[m]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>False positives (true effect 0), α = 0.05</td>
            {METHODS.map((m) => (
              <td key={m}>
                <b>{(100 * rates.nul[m]).toFixed(1)} %</b>
              </td>
            ))}
          </tr>
          <tr>
            <td>Detections at true effect {mu}</td>
            {METHODS.map((m) => (
              <td key={m}>
                <b>{(100 * rates.pow[m]).toFixed(1)} %</b>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <div className="demo-readout">
        <span>
          this study: estimated between-participant SD <b>{fmt(Math.sqrt(mfx.tau2 ?? 0), 2)}</b> (true {sigmaB})
        </span>
        {one.groups.map(({ m, g }) => (
          <span key={m}>
            {MIXED_LABELS[m]}: t <b>{fmt(g.t, 3)}</b>, p <b>{g.p < 1e-4 ? g.p.toExponential(1) : fmt(g.p, 2)}</b>
          </span>
        ))}
      </div>
      <p className="demo-note">
        Simulated, so that the true effects are known. Each participant&apos;s true effect is drawn from a normal distribution around the
        population effect; their first-level estimate adds noise with a known standard error, spread log-uniformly between the smallest and
        largest (centred on 1), as when participants differ in scan length or motion. Fixed effects weights each estimate by its inverse
        first-level variance and ignores the between-participant variance; mixed effects adds that variance, estimated by restricted maximum
        likelihood, to each weight; OLS uses the plain spread of the estimates.
      </p>
    </div>
  );
}
