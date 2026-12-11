/**
 * "Which connection does attention modulate?": a three-region DCM (V1, V5, SPC) driven by the block design of the
 * attention-to-visual-motion study. One session is simulated from the chosen true model, every candidate model is
 * fitted (MAP estimate, Laplace log evidence; see lib/fmri/dcm.ts), and the comparison is repeated over many
 * simulated sessions in small chunks so the page stays responsive.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import {
  DCM_MODELS,
  FAMILIES,
  REGIONS,
  SESSION_SEED,
  TRUE_ATT,
  TRUE_COMMON,
  addScore,
  dcmDesign,
  emptyTally,
  familyProbs,
  fitDcm,
  modelById,
  posteriorProbs,
  removeConfounds,
  simulateSession,
  tallyScore,
  warmStart,
  type DcmFit,
  type DcmModelId,
  type SessionScore,
} from '../../../lib/fmri/dcm';
import { DcmNetwork, ProbRow } from './DcmParts';
import { ProgressBar, pct, useChunked, Wide } from './TaskConnParts';

export const N_SIM = 20;
export const NOISES = [0.1, 0.25, 0.5, 1] as const;
/** Fitting order: the model without modulation first, so that it can start the others. */
const ORDER = ['none', ...DCM_MODELS.map((m) => m.id).filter((id) => id !== 'none')] as DcmModelId[];
const baseFits = new Map<string, DcmFit>();

const fmt = (v: number, d = 2) => (v < 0 ? `−${Math.abs(v).toFixed(d)}` : v.toFixed(d));
const BLOCK_COLORS = { S: 'var(--text-muted)', N: 'var(--c-decide)', A: 'var(--accent)' } as const;

export default function DcmAttentionDemo() {
  const [truth, setTruth] = useState<DcmModelId>('fwd');
  const [noise, setNoise] = useState<number>(0.25);
  const [shown, setShown] = useState<DcmModelId | null>(null);
  const [region, setRegion] = useState<string>('V5');

  const d = dcmDesign();
  const key = `${truth}|${noise}`;
  const session = useMemo(() => simulateSession({ truth, noise, seed: SESSION_SEED }), [key]);
  const fitsRun = useChunked<DcmFit>(
    key,
    ORDER.length,
    (i) => {
      const m = modelById(ORDER[i]);
      if (i === 0) {
        const f = fitDcm(m, session.y);
        baseFits.set(key, f);
        return f;
      }
      return fitDcm(m, session.y, { start: warmStart(m, baseFits.get(key)!) });
    },
    1,
  );
  const tallyRun = useChunked<SessionScore>(key, N_SIM, (k) => tallyScore(truth, noise, k), 1);
  const tally = tallyRun.items.reduce(addScore, emptyTally());

  const fits = fitsRun.done ? DCM_MODELS.map((m) => fitsRun.items[ORDER.indexOf(m.id)]) : null;
  const F = fits?.map((f) => f.F) ?? [];
  const post = fits ? posteriorProbs(F) : [];
  const fam = fits ? familyProbs(DCM_MODELS, F) : null;
  const winner = fits ? DCM_MODELS[F.indexOf(Math.max(...F))].id : null;
  const inspect = shown ?? winner ?? truth;
  const inspected = fits?.find((f) => f.model === inspect) ?? null;
  const bestF = fits ? Math.max(...F) : 0;

  const r = REGIONS.indexOf(region as (typeof REGIONS)[number]);
  const time = Array.from({ length: d.n }, (_, i) => i * d.tr);
  const data = useMemo(() => Array.from(removeConfounds(session.y[r])), [session, r]);
  const spans = d.blocks.map((b) => ({ x0: b.start * d.tr, x1: (b.start + 10) * d.tr, color: BLOCK_COLORS[b.kind] }));
  const trueModel = modelById(truth);
  const trueValue = (k: string) => TRUE_COMMON[k] ?? TRUE_ATT[truth][k] ?? 0;
  const changeTruth = (v: DcmModelId) => {
    setTruth(v);
    setShown(null);
  };
  const tFam = trueModel.family;

  return (
    <div>
      <div className="demo-pair">
        <div>
          <DcmNetwork model={modelById(inspect)} title={`${modelById(inspect).label} model${inspect === truth ? ' (the true one)' : ''}`} />
          <p className="demo-note" style={{ marginTop: 0 }}>
            {modelById(inspect).desc}. Attention drives SPC in every model; motion modulates V1 → V5.
          </p>
        </div>
        <div className="arena-card">
          <h4>Posterior model probabilities (this session)</h4>
          {!fits && <ProgressBar value={fitsRun.items.length / ORDER.length} label="Fitting the five models…" />}
          {fits &&
            DCM_MODELS.map((m, k) => (
              <ProbRow
                key={m.id}
                label={`${m.label}${m.id === truth ? ' (true)' : ''}`}
                value={post[k]}
                text={`${post[k].toFixed(2)} · ΔF ${fmt(F[k] - bestF, 1)}`}
                color={m.id === truth ? 'var(--accent)' : 'var(--text-muted)'}
                active={m.id === inspect}
                onClick={() => setShown(m.id)}
              />
            ))}
          {fam && (
            <>
              <h4 style={{ marginTop: '0.6rem' }}>Families: how attention reaches V5</h4>
              {FAMILIES.map((f) => (
                <ProbRow
                  key={f.id}
                  label={`${f.label}${f.id === tFam ? ' (true)' : ''}`}
                  value={fam[f.id]}
                  text={fam[f.id].toFixed(2)}
                  color={f.id === tFam ? 'var(--accent)' : 'var(--text-muted)'}
                />
              ))}
            </>
          )}
        </div>
      </div>

      <LinePlot
        x={time}
        series={[
          { y: data, label: 'data', color: 'var(--text-muted)' },
          ...(inspected ? [{ y: Array.from(inspected.fit[r]), label: 'fit', color: 'var(--accent)' }] : []),
        ]}
        spans={spans}
        xLabel="time (s)"
        yLabel="BOLD (%, drifts removed)"
        title={`${region}: simulated data and the fit of the ${modelById(inspect).label.toLowerCase()} model`}
        height={230}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>data</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>fitted model</span>
        <span style={{ ['--sw' as string]: 'color-mix(in srgb, var(--accent) 35%, transparent)' }}>attention blocks</span>
        <span style={{ ['--sw' as string]: 'color-mix(in srgb, var(--c-decide) 35%, transparent)' }}>motion, no attention</span>
        <span style={{ ['--sw' as string]: 'color-mix(in srgb, var(--text-muted) 35%, transparent)' }}>stationary dots</span>
      </div>
      {inspected && (
        <div className="demo-readout">
          <span>
            log evidence <b>{fmt(inspected.F, 1)}</b> = accuracy <b>{fmt(inspected.accuracy, 1)}</b> − complexity{' '}
            <b>{inspected.complexity.toFixed(1)}</b>
          </span>
          {inspected.params
            .map((p, k) => ({ p, k }))
            .filter(({ p }) => p.key === 'ba21' || p.key === 'ba23' || p.key === 'd21' || p.key === 'c33')
            .map(({ p, k }) => (
              <span key={p.key}>
                {p.label}{' '}
                <b>
                  {fmt(inspected.theta[k])} ± {inspected.sd[k].toFixed(2)}
                </b>{' '}
                (true {fmt(trueValue(p.key))})
              </span>
            ))}
        </div>
      )}

      <div className="arena-card" style={{ marginTop: '0.6rem' }}>
        <h4>
          {N_SIM} simulated sessions from the {trueModel.label.toLowerCase()} model
        </h4>
        {!tallyRun.done && <ProgressBar value={tallyRun.items.length / N_SIM} label="Simulating and fitting…" />}
        {tally.n > 0 && (
          <div className="demo-readout" style={{ display: 'block' }}>
            <div>
              the true model has the highest evidence <b>{pct(tally.wins, tally.n)} %</b>; mean posterior probability{' '}
              <b>{(tally.sumPost / tally.n).toFixed(2)}</b>
            </div>
            <ArenaBar value={tally.wins} max={tally.n} color="var(--accent)" />
            <div>
              strong evidence (log BF &gt; 3) for the true route{' '}
              {tFam === 'both'
                ? '(both connections) over either one alone'
                : `over the ${tFam === 'forward' ? 'backward' : 'forward'} route`}{' '}
              <b>{pct(tally.routeStrong, tally.n)} %</b>; mean log BF <b>{fmt(tally.sumRouteLogBF / tally.n, 1)}</b>
            </div>
            <ArenaBar value={tally.routeStrong} max={tally.n} color="var(--c-decide)" />
            <div>
              strong evidence against the true route <b>{pct(tally.routeWrong, tally.n)} %</b>
            </div>
            <ArenaBar value={tally.routeWrong} max={tally.n} color="var(--c-pitfall)" />
          </div>
        )}
      </div>

      <div className="demo-controls">
        <Wide>
          <Segmented
            label="True model (how attention acts in the simulated brain)"
            options={DCM_MODELS.map((m) => ({ value: m.id, label: m.label }))}
            value={truth}
            onChange={changeTruth}
          />
        </Wide>
        <Segmented
          label="Noise (SD relative to the signal's SD)"
          options={NOISES.map((v) => ({ value: String(v), label: String(v) }))}
          value={String(noise)}
          onChange={(v) => setNoise(Number(v))}
        />
        <Segmented label="Region plotted" options={REGIONS.map((v) => ({ value: v, label: v }))} value={region} onChange={setRegion} />
      </div>
      <p className="demo-note">
        Neural model: dx/dt = (A + Σ u·B + Σ x·D) x + C u with self-connections fixed at −0.5/s, on the study&apos;s 360 scans (TR 3.22 s);
        each region drives the balloon model with fixed haemodynamic parameters. Priors: fixed connections N(0, 1/4), modulations, gating
        and inputs N(0, 1). Fit: maximum a posteriori by Levenberg–Marquardt with a finite-difference Jacobian, one noise variance per
        region (a point estimate), and the Laplace approximation to the log evidence. Mean and slow drifts (cosines, 1/128 Hz) are removed
        from data and model. Not SPM: no estimated haemodynamics, no noise on the neural states, white measurement noise. Click a model to
        inspect it.
      </p>
    </div>
  );
}
