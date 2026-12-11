/**
 * "From single subjects to a group": each simulated participant's session is fitted with the forward and the
 * backward model of the attention study (lib/fmri/dcm.ts), and the participants' log evidences are combined by
 * fixed-effects BMS (summed log evidence) and by random-effects BMS (Stephan et al., 2009; protected exceedance
 * probabilities, Rigoux et al., 2014). Fits run one participant at a time and are cached.
 */
import { useState } from 'react';
import { Checkbox, Segmented, linearScale } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import { ffxBms, groupSubject, groupTruth, rfxBms, type DcmModelId, type GroupSubject } from '../../../lib/fmri/dcm';
import { ProgressBar, useChunked } from './TaskConnParts';

export const GROUP_SIZES = [8, 16, 24] as const;
export const SHARES = [0.25, 0.5, 0.75, 1] as const;
export const GROUP_NOISES = [0.25, 0.5, 1] as const;

const cache = new Map<string, GroupSubject>();
/** Participant k of a group (k = n is the extra participant with very clean data). */
export function groupMember(k: number, n: number, nFwd: number, noise: number, outlier: boolean): GroupSubject {
  const isOut = outlier && k === n;
  const truth: DcmModelId = isOut ? 'bwd' : groupTruth(k, nFwd);
  const key = isOut ? 'outlier' : `${k}|${truth}|${noise}`;
  if (!cache.has(key)) cache.set(key, groupSubject(k, truth, noise, isOut));
  return cache.get(key)!;
}

const CLIP = 12;
const fmt = (v: number, d = 1) => (v < 0 ? `−${Math.abs(v).toFixed(d)}` : v.toFixed(d));

function BfBars({ subjects }: { subjects: GroupSubject[] }) {
  const W = 640;
  const H = 230;
  const m = { top: 24, right: 12, bottom: 34, left: 52 };
  const n = Math.max(subjects.length, 1);
  const sx = (i: number) => m.left + ((W - m.left - m.right) * (i + 0.5)) / n;
  const sy = linearScale([-CLIP, CLIP], [H - m.bottom, m.top]);
  const bw = Math.max(4, Math.min(22, ((W - m.left - m.right) / n) * 0.7));
  const ticks = [-12, -6, -3, 0, 3, 6, 12];
  return (
    <svg
      className="demo-plot"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Log Bayes factor, forward versus backward, for each participant"
    >
      <text x={m.left} y={15} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
        Each participant&apos;s log Bayes factor, forward vs backward
      </text>
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={m.left}
            x2={W - m.right}
            y1={sy(t)}
            y2={sy(t)}
            className="grid"
            strokeDasharray={Math.abs(t) === 3 ? '4 3' : undefined}
          />
          <text x={m.left - 6} y={sy(t) + 4} className="tick" textAnchor="end">
            {t < 0 ? `−${-t}` : t}
          </text>
        </g>
      ))}
      {subjects.map((s, i) => {
        const v = s.F[0] - s.F[1];
        const c = Math.max(-CLIP, Math.min(CLIP, v));
        const y0 = sy(0);
        const y1 = sy(c);
        const color = s.truth === 'fwd' ? 'var(--accent)' : 'var(--c-decide)';
        return (
          <g key={i}>
            <rect
              x={sx(i) - bw / 2}
              y={Math.min(y0, y1)}
              width={bw}
              height={Math.max(1, Math.abs(y1 - y0))}
              fill={color}
              opacity={0.85}
              stroke={s.outlier ? 'var(--c-pitfall)' : 'none'}
              strokeWidth={s.outlier ? 2.5 : 0}
            />
            {Math.abs(v) > CLIP && (
              <text
                x={sx(i)}
                y={v > 0 ? m.top - 2 : H - m.bottom + 12}
                className="tick"
                textAnchor="middle"
                style={{ fill: 'var(--c-pitfall)' }}
              >
                {fmt(v, 0)}
              </text>
            )}
          </g>
        );
      })}
      <line x1={m.left} x2={W - m.right} y1={sy(0)} y2={sy(0)} className="axis" />
      <text x={(m.left + W - m.right) / 2} y={H - 6} className="label" textAnchor="middle">
        participant (bars beyond ±{CLIP} are clipped; dashed lines at ±3)
      </text>
      <text transform={`translate(14 ${(m.top + H - m.bottom) / 2}) rotate(-90)`} className="label" textAnchor="middle">
        log BF
      </text>
    </svg>
  );
}

export default function DcmGroupBmsDemo() {
  const [n, setN] = useState<number>(16);
  const [share, setShare] = useState<number>(0.75);
  const [noise, setNoise] = useState<number>(0.5);
  const [outlier, setOutlier] = useState(false);
  const nFwd = Math.round(share * n);
  const total = n + (outlier ? 1 : 0);
  const key = `${n}|${nFwd}|${noise}|${outlier}`;
  const run = useChunked<GroupSubject>(key, total, (k) => groupMember(k, n, nFwd, noise, outlier), 1);
  const subjects = run.items;
  const ready = run.done && subjects.length === total;
  const lme = subjects.map((s) => s.F);
  const ffx = ready ? ffxBms(lme) : null;
  const rfx = ready ? rfxBms(lme) : null;
  const favFwd = subjects.filter((s) => s.F[0] > s.F[1]).length;

  return (
    <div>
      <BfBars subjects={subjects} />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>true model forward (bar up = evidence for forward)</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>true model backward</span>
        {outlier && <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>the participant with very clean data</span>}
      </div>
      {!ready && <ProgressBar value={subjects.length / total} label={`Fitting participant ${subjects.length + 1} of ${total}…`} />}
      {ffx && rfx && (
        <div className="arena-grid">
          <div className="arena-card">
            <h4>Fixed effects (sum of log evidences)</h4>
            <div className="demo-readout" style={{ display: 'block', marginTop: 0 }}>
              <div>
                group log BF, forward vs backward <b>{fmt(ffx.sumF[0] - ffx.sumF[1])}</b>
              </div>
              <div>
                posterior probability of forward <b>{ffx.post[0].toFixed(3)}</b>
              </div>
              <ArenaBar value={ffx.post[0]} max={1} color="var(--accent)" />
              <div>
                participants favouring forward{' '}
                <b>
                  {favFwd} of {total}
                </b>
              </div>
            </div>
          </div>
          <div className="arena-card">
            <h4>Random effects (Dirichlet over model frequencies)</h4>
            <div className="demo-readout" style={{ display: 'block', marginTop: 0 }}>
              <div>
                expected frequency of forward <b>{rfx.r[0].toFixed(2)}</b> (true {(nFwd / total).toFixed(2)})
              </div>
              <ArenaBar value={rfx.r[0]} max={1} color="var(--accent)" />
              <div>
                exceedance probability of forward <b>{rfx.xp[0].toFixed(3)}</b>
              </div>
              <ArenaBar value={rfx.xp[0]} max={1} color="var(--accent)" />
              <div>
                protected exceedance probability <b>{rfx.pxp[0].toFixed(3)}</b> (Bayesian omnibus risk {rfx.bor.toFixed(3)})
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="demo-controls">
        <Segmented
          label="Participants"
          options={GROUP_SIZES.map((v) => ({ value: String(v), label: String(v) }))}
          value={String(n)}
          onChange={(v) => setN(Number(v))}
        />
        <Segmented
          label="Share whose true model is forward"
          options={SHARES.map((v) => ({ value: String(v), label: `${Math.round(100 * v)} %` }))}
          value={String(share)}
          onChange={(v) => setShare(Number(v))}
        />
        <Segmented
          label="Noise (SD relative to the signal's SD)"
          options={GROUP_NOISES.map((v) => ({ value: String(v), label: String(v) }))}
          value={String(noise)}
          onChange={(v) => setNoise(Number(v))}
        />
        <Checkbox label="Add a participant with very clean data whose true model is backward" checked={outlier} onChange={setOutlier} />
      </div>
      <p className="demo-note">
        Each participant is a separate simulated session of the attention study, with every true connection strength varied by 20 % (SD)
        between participants, fitted with the forward and the backward model exactly as in the demo above. The extra participant&apos;s
        noise is 0.05 of the signal&apos;s SD. Random effects: variational Bayes with a flat Dirichlet prior; with two models the exceedance
        probability is exact; the omnibus risk compares this model with one in which both models are equally frequent.
      </p>
    </div>
  );
}
