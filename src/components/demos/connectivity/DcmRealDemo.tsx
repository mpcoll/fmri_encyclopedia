/**
 * "The real data: one participant, growing model spaces": the five DCMs of the attention page fitted to the V1, V5
 * and SPC time series of the attention-to-visual-motion dataset distributed with SPM (Büchel & Friston, 1997),
 * extracted by scripts/make_dcm_attention.py. The models are fitted once, in the browser, with the same inversion
 * as the simulations (fixed or estimated haemodynamics); the SPM12 option shows SPM12's own fits of the same series,
 * precomputed by scripts/spm12_dcm_attention.m and loaded on demand. The model space chosen only changes which of
 * them are compared.
 */
import { useEffect, useState } from 'react';
import { LinePlot, Segmented } from '../ui';
import {
  DCM_MODELS,
  REAL_SPACES,
  REGIONS,
  SPM_HEMO,
  dcmDesign,
  fitDcm,
  modelById,
  posteriorCorr,
  posteriorProbs,
  realAttentionData,
  removeConfounds,
  warmStart,
  type DcmFit,
  type DcmModelId,
} from '../../../lib/fmri/dcm';
import real from '../../../data/dcm-attention.json';
import { DcmNetwork, ProbRow } from './DcmParts';
import { ProgressBar, useChunked, Wide } from './TaskConnParts';

const ORDER = ['none', ...DCM_MODELS.map((m) => m.id).filter((id) => id !== 'none')] as DcmModelId[];
/** Fits are kept for the page's lifetime, per haemodynamic model: the data never change. */
const fitted: Record<'fixed' | 'estimated', DcmFit[]> = { fixed: [], estimated: [] };
export type RealHemo = 'fixed' | 'estimated';
export const FIT_OPTIONS = [
  { value: 'fixed', label: 'This page, fixed haemodynamics' },
  { value: 'estimated', label: 'This page, estimated haemodynamics' },
  { value: 'spm12', label: 'SPM12' },
] as const;
export type RealFitter = (typeof FIT_OPTIONS)[number]['value'];

/** One fitted model as the demo shows it, whichever program fitted it. */
export interface RealView {
  model: DcmModelId;
  F: number;
  /** Predicted series with confounds removed, in the units of the page's scaled data. */
  fit: ArrayLike<number>[];
  /** Attention parameters (posterior mean and SD). */
  attention: { key: string; label: string; value: number; sd: number }[];
  /** Transit times (s), when the haemodynamics are estimated. */
  transit: number[] | null;
  accuracy?: number;
  complexity?: number;
  /** Posterior correlation of the two attention effects (model with both). */
  corr?: number;
}

const ATT_LABELS: Record<string, string> = {
  ba21: 'Attention on V1 → V5',
  ba23: 'Attention on SPC → V5',
  d21: 'SPC gates V1 → V5',
};

export function viewOfFit(f: DcmFit): RealView {
  const val = (key: string) => f.theta[f.params.findIndex((p) => p.key === key)];
  const has = (key: string) => f.params.some((p) => p.key === key);
  return {
    model: f.model,
    F: f.F,
    fit: f.fit,
    attention: f.params.map((p, k) => ({ key: p.key, label: p.label, value: f.theta[k], sd: f.sd[k] })).filter((p) => p.key in ATT_LABELS),
    transit: has('tt1') ? [1, 2, 3].map((r) => SPM_HEMO.tau * Math.exp(val(`tt${r}`))) : null,
    accuracy: f.accuracy,
    complexity: f.complexity,
    corr: f.model === 'both' ? posteriorCorr(f, 'ba21', 'ba23') : undefined,
  };
}

/** The SPM12 results file (src/data/dcm-attention-spm12.json). */
export interface Spm12Results {
  spm: string;
  models: Record<
    DcmModelId,
    {
      F: number;
      Fstarts: number | number[];
      start: string;
      params: { key: string; value: number; sd: number; pp: number }[];
      corr?: number;
      fit: number[][];
    }
  >;
}

export function viewsOfSpm(res: Spm12Results): RealView[] {
  return DCM_MODELS.map((m) => {
    const r = res.models[m.id];
    const val = (key: string) => r.params.find((p) => p.key === key)!.value;
    return {
      model: m.id,
      F: r.F,
      fit: r.fit,
      attention: r.params.filter((p) => p.key in ATT_LABELS).map((p) => ({ ...p, label: ATT_LABELS[p.key] })),
      transit: [1, 2, 3].map((k) => SPM_HEMO.tau * Math.exp(val(`tt${k}`))),
      corr: r.corr,
    };
  });
}

let spmPromise: Promise<RealView[]> | null = null;
const loadSpm = () =>
  (spmPromise ??= import('../../../data/dcm-attention-spm12.json').then((mod) => viewsOfSpm(mod.default as unknown as Spm12Results)));
const Y = realAttentionData(real.y);
const RY = Y.map(removeConfounds);

const fmt = (v: number, d = 2) => (v < 0 ? `−${Math.abs(v).toFixed(d)}` : v.toFixed(d));
const coord = (c: number[]) => `(${c.map((v) => fmt(v, 0)).join(', ')})`;
const BLOCK_COLORS = { S: 'var(--text-muted)', N: 'var(--c-decide)', A: 'var(--accent)' } as const;

/** Share of the variance of a region's data (drifts removed) explained by a fit. */
export function rSquared(data: ArrayLike<number>, fit: ArrayLike<number>): number {
  let ss = 0;
  let st = 0;
  for (let i = 0; i < data.length; i++) {
    ss += (data[i] - fit[i]) ** 2;
    st += data[i] ** 2;
  }
  return 1 - ss / st;
}

/**
 * The five fits in ORDER, the model without modulation first so that it can start the others (as in DcmAttentionDemo).
 * hemo 'estimated': SPM12's haemodynamic model with its transit times, decay and ε estimated (see dcm.ts).
 */
export function fitReal(i: number, hemo: RealHemo = 'fixed'): DcmFit {
  const m = modelById(ORDER[i]);
  const f = fitted[hemo];
  if (i === 0) return (f[0] ??= fitDcm(m, Y, { hemo }));
  return (f[i] ??= fitDcm(m, Y, { hemo, start: warmStart(m, fitReal(0, hemo), hemo) }));
}

export default function DcmRealDemo() {
  const [spaceId, setSpaceId] = useState<string>('bwd');
  const [shown, setShown] = useState<DcmModelId | null>(null);
  const [region, setRegion] = useState<string>('V5');
  const [fitter, setFitter] = useState<RealFitter>('fixed');
  const [spm, setSpm] = useState<RealView[] | null>(null);
  const hemo: RealHemo = fitter === 'estimated' ? 'estimated' : 'fixed';
  const run = useChunked<DcmFit>(hemo, ORDER.length, (i) => fitReal(i, hemo), 1);
  useEffect(() => {
    if (fitter === 'spm12' && !spm) loadSpm().then(setSpm);
  }, [fitter, spm]);
  const fits: RealView[] | null =
    fitter === 'spm12' ? spm : run.done ? DCM_MODELS.map((m) => viewOfFit(run.items[ORDER.indexOf(m.id)])) : null;

  const d = dcmDesign();
  const space = REAL_SPACES.find((s) => s.id === spaceId)!;
  const models = DCM_MODELS.filter((m) => space.models.includes(m.id));
  const F = fits ? models.map((m) => fits[DCM_MODELS.indexOf(m)].F) : [];
  const post = fits ? posteriorProbs(F) : [];
  const bestF = fits ? Math.max(...F) : 0;
  const winner = fits ? models[F.indexOf(bestF)].id : null;
  const inspect = shown && space.models.includes(shown) ? shown : (winner ?? 'none');
  const inspected = fits ? fits[DCM_MODELS.findIndex((m) => m.id === inspect)] : null;
  const runnerUp = fits ? Math.max(...F.filter((f) => f !== bestF)) : 0;

  const r = REGIONS.indexOf(region as (typeof REGIONS)[number]);
  const info = real.regions[r];
  const time = Array.from({ length: d.n }, (_, i) => i * d.tr);
  const spans = d.blocks.map((b) => ({ x0: b.start * d.tr, x1: (b.start + 10) * d.tr, color: BLOCK_COLORS[b.kind] }));

  return (
    <div>
      <div className="demo-pair">
        <div>
          <DcmNetwork
            model={modelById(inspect)}
            title={`${modelById(inspect).label} model, fitted to the real data${fitter === 'spm12' ? ' by SPM12' : ''}`}
          />
          <p className="demo-note" style={{ marginTop: 0 }}>
            {modelById(inspect).desc}. Attention drives SPC in every model; motion modulates V1 → V5.
          </p>
        </div>
        <div className="arena-card">
          <h4>Posterior model probabilities (real data)</h4>
          {!fits &&
            (fitter === 'spm12' ? (
              <p className="demo-note">Loading SPM12&apos;s results…</p>
            ) : (
              <ProgressBar value={run.items.length / ORDER.length} label="Fitting the five models to the real data…" />
            ))}
          {fits &&
            models.map((m, k) => (
              <ProbRow
                key={m.id}
                label={m.label}
                value={post[k]}
                text={`${post[k].toFixed(2)} · ΔF ${fmt(F[k] - bestF, 1)}`}
                color={m.id === winner ? 'var(--accent)' : 'var(--text-muted)'}
                active={m.id === inspect}
                onClick={() => setShown(m.id)}
              />
            ))}
          {fits && (
            <p className="demo-note">
              Winner: <b>{modelById(winner!).label.toLowerCase()}</b>, by <b>{(bestF - runnerUp).toFixed(1)}</b> in log evidence over the
              next best of the {models.length} models compared.
            </p>
          )}
        </div>
      </div>

      <LinePlot
        x={time}
        series={[
          { y: Array.from(RY[r]), label: 'data', color: 'var(--text-muted)' },
          ...(inspected ? [{ y: Array.from(inspected.fit[r]), label: 'fit', color: 'var(--accent)' }] : []),
        ]}
        spans={spans}
        xLabel="time (s)"
        yLabel="BOLD (scaled, drifts removed)"
        title={`${region}: real data and the fit of the ${modelById(inspect).label.toLowerCase()} model`}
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
          {inspected.accuracy !== undefined && inspected.complexity !== undefined ? (
            <span>
              log evidence <b>{fmt(inspected.F, 1)}</b> = accuracy <b>{fmt(inspected.accuracy, 1)}</b> − complexity{' '}
              <b>{inspected.complexity.toFixed(1)}</b>
            </span>
          ) : (
            <span>
              log evidence (SPM12&apos;s free energy) <b>{fmt(inspected.F, 1)}</b>
            </span>
          )}
          <span>
            variance of {region} explained <b>{Math.round(100 * rSquared(RY[r], inspected.fit[r]))} %</b>
          </span>
          {inspected.attention.map((p) => (
            <span key={p.key}>
              {p.label}{' '}
              <b>
                {fmt(p.value)} ± {p.sd.toFixed(2)}
              </b>
            </span>
          ))}
          {inspected.transit?.map((t, k) => (
            <span key={k}>
              transit time {REGIONS[k]} <b>{t.toFixed(2)} s</b>
            </span>
          ))}
          {inspected.corr !== undefined && (
            <span>
              posterior correlation of the two attention effects <b>{fmt(inspected.corr)}</b>
            </span>
          )}
        </div>
      )}

      <div className="demo-controls">
        <Wide>
          <Segmented
            label="Models compared"
            options={REAL_SPACES.map((s) => ({ value: s.id, label: s.label }))}
            value={spaceId}
            onChange={setSpaceId}
          />
        </Wide>
        <Wide>
          <Segmented
            label="Fitted with"
            options={FIT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            value={fitter}
            onChange={(v) => setFitter(v as RealFitter)}
          />
        </Wide>
        <Segmented label="Region plotted" options={REGIONS.map((v) => ({ value: v, label: v }))} value={region} onChange={setRegion} />
      </div>
      <p className="demo-note">
        Data: the attention-to-visual-motion dataset distributed with SPM (one participant, 360 scans, TR 3.22 s; Büchel &amp; Friston,
        1997), courtesy of the Wellcome Centre for Human Neuroimaging. Each region is the first eigenvariate of the voxels within 8 mm of a
        contrast peak near the SPM manual&apos;s coordinates, above p &lt; 0.001 uncorrected, adjusted for confounds. {region}: peak at{' '}
        {coord(info.peak)} mm for the {info.contrast} contrast (t = {info.tPeak.toFixed(1)}), {info.voxels} voxels, first eigenvariate{' '}
        {Math.round(100 * info.varianceExplained)} % of their variance. The data are rescaled as SPM does (range at most 4) and fitted with
        the same simplified inversion as the simulations above. Fixed haemodynamics: the balloon model with fixed parameters, as in the
        simulations. Estimated haemodynamics: SPM12&apos;s haemodynamic and signal equations, with a transit time for each region and a
        shared decay and ε estimated with the connections, all with SPM12&apos;s priors (log scale factors, variance 1/256). SPM12:
        SPM12&apos;s own estimation (spm_dcm_estimate, default priors, estimated haemodynamics, run in GNU Octave by
        scripts/spm12_dcm_attention.m), each model started from SPM&apos;s default and from the estimates of the model without modulation,
        keeping the better fit; SPM12 scales its neural parameters differently, so their values are not comparable with this page&apos;s.
        Click a model to inspect it.
      </p>
    </div>
  );
}
