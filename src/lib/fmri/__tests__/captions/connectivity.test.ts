/**
 * Caption tests, connectivity section: each demo's key caption numbers recomputed with the same library calls,
 * seeds and settings as the component (see helpers.ts for the approach).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  TASK_CONN_METHODS,
  arenaRun,
  betaSeriesTest,
  compareDirections,
  dcmTally,
  directedTally,
  grangerMatrix,
  makeDeconvolver,
  methodTest,
  ppiTest,
  scenarioDesign,
  simulateCoupling,
  simulateDcm,
  taskDesign,
  type ArenaScenario,
  type DesignKind,
  type GrangerMatrix,
  type PpiMethod,
  type TaskConnMethod,
  type TrialMethod,
} from '../../conn-task';
import { constant, corr, cosineDrift, ols, type Column } from '../../glm';
import {
  cleanSlice,
  localMeasure,
  motionSplit,
  scanLengthCurve,
  seedMap,
  seedVoxels,
  shareBelow,
  tissueMean,
  tissueSpectrum,
  unitSeries,
  voxelsNear,
  type LocalMeasure,
  type SliceModel,
} from '../../conn-rest';
import { RUN_IDS, decodeRun, pixelMni, runColumn, type Run, type RunFile, type RunId } from '../../realruns';
import { decodeGroup, realClean, realEdgeMatrix, realEdges, type RealGroup, type RealModel, type RealSubject } from '../../realgroup';
import {
  balancedAccuracy,
  binarize,
  correlation,
  covariance,
  graphSummary,
  kernelRidgePredict,
  ledoitWolf,
  linearKernel,
  louvain,
  makeFolds,
  modularity,
  partialFromCov,
  pearson,
  permutation,
  phaseRandomize,
  randomizeBinary,
  residualizeFeatures,
  sd,
  selectFeatures,
  slidingCorr,
  slidingMean,
  standardizeSeries,
  thresholdAbsolute,
  thresholdDensity,
  upper,
  windowedSd,
  type EstimatorId,
  type Mat,
} from '../../conn-net';
import {
  adjustedRand,
  clusteringAtDensity,
  componentFeatures,
  concatRuns,
  corrMatrix,
  dualRegression,
  embed,
  geometricNull,
  geometricParcels,
  homogeneity,
  kmeansParcels,
  matchMaps,
  meanBetweenR,
  parcelSeries,
  parcelSpread,
  prepareSlices,
  procrustes,
  runSync,
  smoothSlices,
  spatialIcaSteps,
  splitHalf,
  wardParcels,
  type EmbedMethod,
  type IcaResult,
  type Labels,
  type ParcMethod,
  type SliceClean,
  type SliceData,
} from '../../conn-parc';
import { nullOne, scoreOne, type ParcTest } from '../../../../components/demos/connectivity/ParcellationDemo';
import { fmt } from '../../../../components/demos/ui';
import { connectomeSteps, groupMean } from '../../../../components/demos/connectivity/NetParts';
import { simScoreSteps, type Scores } from '../../../../components/demos/connectivity/FcEstimatorsDemo';
import { realEstimatorSteps, type RealEstimators } from '../../../../components/demos/connectivity/estimatorSteps';
import { trAverage } from '../../../../components/demos/connectivity/TaskConnParts';
import {
  DCM_MODELS,
  REAL_SPACES,
  SESSION_SEED,
  SPM_HEMO,
  TRUE_ATT,
  ffxBms,
  posteriorCorr,
  posteriorProbs,
  realAttentionData,
  removeConfounds,
  rfxBms,
  runSession,
  sessionTally,
  type DcmModelId,
} from '../../dcm';
import dcmReal from '../../../../data/dcm-attention.json';
import { N_SIM as DCM_N_SIM } from '../../../../components/demos/connectivity/DcmAttentionDemo';
import { groupMember } from '../../../../components/demos/connectivity/DcmGroupBmsDemo';
import { fitReal, rSquared, viewsOfSpm, type Spm12Results } from '../../../../components/demos/connectivity/DcmRealDemo';
import dcmSpm12 from '../../../../data/dcm-attention-spm12.json';
import { expectInCaption, num, pct } from './helpers';

/* ---------------------------------------------------------------- real data (ds000228) */

// The three slice runs and the 155-participant region data, read once (lazily, so a filtered run reads only what it needs).
let runsCache: Record<RunId, Run> | null = null;
const realRuns = (): Record<RunId, Run> =>
  (runsCache ??= Object.fromEntries(
    RUN_IDS.map(({ value }) => [value, decodeRun(JSON.parse(readFileSync(`public/demo-data/real-runs/${value}.json`, 'utf8')) as RunFile)]),
  ) as Record<RunId, Run>);
let groupCache: RealGroup | null = null;
const realGroup = (): RealGroup => (groupCache ??= decodeGroup(JSON.parse(readFileSync('public/demo-data/real-group/core.json', 'utf8'))));
const isChild = (s: RealSubject) => s.group === 'child';
const isAdult = (s: RealSubject) => s.group === 'adult';
/** Percentage rounded as the demos show it (Math.round(100 · share)), with the caption's " %". */
const share = (x: number) => `${Math.round(100 * x)} %`;

describe('connectivity/ppi', () => {
  // PpiDemo: N_SIM = 200 participants with seeds 5000 + i + 1; detection counts p < 0.05 with A > B (t > 0),
  // false alarms count p < 0.05 of either sign. targetEvoked is [0.6, 0.3], or [1, 0] with "Target responds to A only".
  const N_SIM = 200;
  const tally = (kind: DesignKind, method: PpiMethod, dc: number, taskDiff = false) => {
    const d = scenarioDesign(kind);
    const dec = makeDeconvolver(d.nScans, d.tr, d.sub);
    const targetEvoked: [number, number] = taskDiff ? [1, 0] : [0.6, 0.3];
    let k = 0;
    for (let i = 0; i < N_SIM; i++) {
      const r = ppiTest(simulateCoupling(d, { dc, targetEvoked, seed: 5000 + i + 1 }), method, dec);
      if (r.p < 0.05 && (dc === 0 || r.t > 0)) k++;
    }
    return pct(k, N_SIM);
  };
  const page = 'connectivity/ppi';
  const title = 'A coupling change, four ways to test it';

  it(
    title,
    () => {
      const d = scenarioDesign('blocks');
      const dec = makeDeconvolver(d.nScans, d.tr, d.sub);
      const run = simulateCoupling(d, { dc: 0.6, targetEvoked: [0.6, 0.3], seed: 5001 });
      expectInCaption(
        page,
        title,
        `gPPI gives t = ${num(ppiTest(run, 'gppi', dec).t)}`,
        `(t = ${num(ppiTest(run, 'ppiNoDeconv', dec).t)};`,
        `in ${tally('blocks', 'gppi', 0.6)} of ${N_SIM} simulated participants, standard PPI in ${tally('blocks', 'ppi', 0.6)}`,
        `${tally('blocks', 'ppiNoDeconv', 0.6)} detected`,
        `gPPI still detects ${tally('fast', 'gppi', 0.6)}, PPI without deconvolution only ${tally('fast', 'ppiNoDeconv', 0.6)}`,
        `give ${tally('slow', 'gppi', 0.6)}`,
        `(gPPI ${tally('fast', 'gppi', 0)} and ${tally('slow', 'gppi', 0)})`,
        `in blocks gPPI flags ${tally('blocks', 'gppi', 0)} of participants and standard PPI ${tally('blocks', 'ppi', 0)}`,
        `coupling change in ${tally('blocks', 'ppiNoTask', 0, true)} of participants, while gPPI stays at ${tally('blocks', 'gppi', 0, true)}`,
      );
    },
    120_000,
  );

  // PpiRealDeconvDemo (logic replicated from its useMemo): the grey-matter voxel nearest MNI (−8, −84) in the adult, cleaned
  // of a constant, cosine drifts and 6 motion parameters; deconvolved with ridge penalty lam and HRF shift; the reference
  // estimate uses 0.05 and no shift.
  const MOTION = ['trans_x', 'trans_y', 'trans_z', 'rot_x', 'rot_y', 'rot_z'];
  const deconv = (lam: number, shift: number) => {
    const run = realRuns()['adult-low'];
    let v = -1;
    let bd = Infinity;
    run.voxels.forEach((p, i) => {
      if (run.tissue[i] !== 1) return;
      const m = pixelMni(run, p);
      const dd = (m.x + 8) ** 2 + (m.y + 84) ** 2;
      if (dd < bd) {
        bd = dd;
        v = i;
      }
    });
    const n = run.nVol;
    const X: Column[] = [constant(n), ...cosineDrift(n, run.tr), ...MOTION.map((k) => runColumn(run, k))];
    const y0 = run.data[v];
    const f = ols(X, y0);
    const y = Float64Array.from(y0, (val, i) => val - X.reduce((a, x, j) => a + f.beta[j] * x[i], 0));
    const dec = makeDeconvolver(n, run.tr, 8, lam, shift);
    const est = trAverage(dec(y), 8, n);
    const estRef = trAverage(makeDeconvolver(n, run.tr, 8, 0.05, 0)(y), 8, n);
    return { rFit: corr(dec.predict(y), y), rRef: corr(est, estRef), ac1: corr(est.slice(1), est.slice(0, -1)) };
  };
  it('The deconvolution step on a real voxel', () => {
    const title = 'The deconvolution step on a real voxel';
    const lo = deconv(0.005, 0);
    const hi = deconv(5, 0);
    const early = deconv(0.05, -1);
    const late = deconv(0.05, 1);
    expectInCaption(
      page,
      title,
      `follows the cleaned voxel with r = ${num(deconv(0.05, 0).rFit)}`,
      `the fit rises to ${num(lo.rFit)} but the estimate turns jagged (lag-1 autocorrelation ${num(lo.ac1)})`,
      `the estimate is smooth (${num(hi.ac1)}) and fits worse (${num(hi.rFit)})`,
      `the fit barely changes (${num(early.rFit)})`,
      `correlates only ${num(early.rRef)} with the one from the canonical HRF`,
    );
    // The caption gives one value for 1 s earlier and later.
    expect(num(late.rFit)).toBe(num(early.rFit));
    expect(num(late.rRef)).toBe(num(early.rRef));
  });
});

describe('connectivity/beta-series', () => {
  // BetaSeriesDemo: N_SIM = 40 participants with seeds 5000 + i + 1; detection counts p < 0.05 with z > 0, false alarms
  // (extra coupling 0) count p < 0.05 of either sign. The single participant shown is seed 5001.
  const N_SIM = 40;
  const tally = (kind: DesignKind, method: TrialMethod, dc: number) => {
    const d = scenarioDesign(kind);
    let k = 0;
    for (let i = 0; i < N_SIM; i++) {
      const r = betaSeriesTest(simulateCoupling(d, { dc, seed: 5000 + i + 1 }), method);
      if (r.p < 0.05 && (dc === 0 || r.z > 0)) k++;
    }
    return pct(k, N_SIM);
  };
  const one = (kind: DesignKind, method: TrialMethod) => {
    const run = simulateCoupling(scenarioDesign(kind), { dc: 0.6, seed: 5001 });
    const res = betaSeriesTest(run, method);
    return { res, rTrue: corr(res.seedBetas, run.trialAmp) };
  };
  const page = 'connectivity/beta-series';
  const title = 'Correlating single-trial estimates';

  it(
    title,
    () => {
      const slow = one('slow', 'lss');
      const fastLss = one('fast', 'lss');
      const fastLsa = one('fast', 'lsa');
      expectInCaption(
        page,
        title,
        `In the slow design (${scenarioDesign('slow').events.length} trials)`,
        `true trial amplitudes (r = ${num(slow.rTrue)})`,
        `is ${num(slow.res.rA)} in A and ${num(slow.res.rB)} in B`,
        `detected in ${tally('slow', 'lss', 0.6)} of ${N_SIM} simulated participants (LSA: ${tally('slow', 'lsa', 0.6)})`,
        `Switch to fast events (${scenarioDesign('fast').events.length} trials): LSS detects ${tally('fast', 'lss', 0.6)}, LSA only ${tally('fast', 'lsa', 0.6)}`,
        `(r ≈ ${num(fastLss.rTrue)})`,
        `With the ${scenarioDesign('blocks').events.length} blocks as 'trials', ${tally('blocks', 'lss', 0.6)}`,
        `raise the extra coupling to 1.5: ${tally('slow', 'lss', 1.5)}`,
        `false alarms are ${tally('slow', 'lss', 0)} in the slow design, ${tally('fast', 'lss', 0)} with LSS and ${tally('fast', 'lsa', 0)} with LSA`,
      );
      expect(Math.abs(fastLsa.rTrue - fastLss.rTrue)).toBeLessThan(0.02); // "about equally well"
    },
    60_000,
  );
});

describe('connectivity/compare-task-connectivity', () => {
  // TaskConnArenaDemo: N = 50 participants, each simulated with (arenaRun(s, i, true)) and without (arenaRun(s, i, false))
  // the coupling increase; hits are p < 0.05 with stat > 0, false alarms p < 0.05 of either sign. Default: fast events,
  // extra coupling 0.6, no HRF delay, no shared fluctuations.
  const N = 50;
  const arena = (kind: DesignKind, shiftTarget = 0, shared = 0) => {
    const s: ArenaScenario = { kind, dc: 0.6, shiftTarget, shared };
    const hits = Object.fromEntries(TASK_CONN_METHODS.map((m) => [m.id, 0])) as Record<TaskConnMethod, number>;
    const fas = { ...hits };
    for (let i = 0; i < N; i++) {
      const withC = arenaRun(s, i, true);
      const without = arenaRun(s, i, false);
      for (const m of TASK_CONN_METHODS) {
        const a = methodTest(withC, m.id);
        const b = methodTest(without, m.id);
        if (a.p < 0.05 && a.stat > 0) hits[m.id]++;
        if (b.p < 0.05) fas[m.id]++;
      }
    }
    const P = (k: number) => pct(k, N);
    return {
      hit: (m: TaskConnMethod) => P(hits[m]),
      fa: (m: TaskConnMethod) => P(fas[m]),
      hitPct: (m: TaskConnMethod) => Math.round((100 * hits[m]) / N),
    };
  };
  const page = 'connectivity/compare-task-connectivity';
  const title = 'Six methods, one simulated cohort';

  it(
    title,
    () => {
      const fast = arena('fast');
      const blocks = arena('blocks');
      const slow = arena('slow');
      const delayed = arena('fast', 2);
      const shared = arena('fast', 0, 1);
      const range = (a: ReturnType<typeof arena>, ms: TaskConnMethod[]) => {
        const v = ms.map((m) => a.hitPct(m));
        return `${Math.min(...v)} to ${Math.max(...v)} %`;
      };
      const ALL = TASK_CONN_METHODS.map((m) => m.id);
      expectInCaption(
        page,
        title,
        `standard PPI detects the coupling increase in ${fast.hit('ppi')} of ${N} simulated participants and gPPI in ${fast.hit('gppi')}`,
        `both with ${fast.fa('ppi')} false alarms`,
        `both with ${fast.fa('gppi')} false alarms`,
        `PPI without deconvolution finds ${fast.hit('ppiNoDeconv')}`,
        `Beta series with LSS detects ${fast.hit('bsLss')}, with LSA ${fast.hit('bsLsa')}; residual correlation ${fast.hit('resid')}, with ${fast.fa('resid')} false alarms`,
        `gPPI is best (${blocks.hit('gppi')})`,
        `standard PPI finds ${blocks.hit('ppi')} but with ${blocks.fa('ppi')} false alarms`,
        `residual correlation reaches ${blocks.hit('resid')} with ${blocks.fa('resid')} false alarms`,
        `beta series over 19 blocks finds ${range(blocks, ['bsLss', 'bsLsa'])}`,
        `every method is weak (${range(slow, ALL)})`,
        `standard PPI and gPPI fall to ${range(delayed, ['ppi', 'gppi'])} and LSS beta series to ${delayed.hit('bsLss')}`,
        `most for beta series (LSS ${shared.hit('bsLss')})`,
        `residual correlation's false alarms rise to ${shared.fa('resid')}`,
      );
    },
    120_000,
  );
});

describe('connectivity/effective-connectivity', () => {
  const page = 'connectivity/effective-connectivity';

  {
    // EffectiveConnDemo: N_SIM = 40 runs in chunks of 5 (directedTally(o, 5, 5k) = the same seeds as directedTally(o, 40)),
    // noise 0.3, seed 3, coupling strength 0.5 (0 when uncoupled). Defaults: TR 2 s, lag 0.5 s, B's HRF not shifted.
    const N_SIM = 40;
    const tally = (o: { tr?: number; lag?: number; shiftB?: number; coupled?: boolean }) =>
      directedTally(
        { tr: o.tr ?? 2, lag: o.lag ?? 0.5, strength: o.coupled === false ? 0 : 0.5, shiftB: o.shiftB ?? 0, noise: 0.3, seed: 3 },
        N_SIM,
        0,
      );
    const title = 'Granger causality on simulated BOLD';
    it(
      title,
      () => {
        const P = (k: number) => pct(k, N_SIM);
        const base = tally({});
        const short = tally({ lag: 0.05 });
        const earlyShort = tally({ lag: 0.05, shiftB: -1 });
        const early = tally({ shiftB: -1 });
        const long = tally({ lag: 2 });
        const fastTr = tally({ tr: 0.7, shiftB: -1 });
        const unc = tally({ coupled: false });
        expectInCaption(
          page,
          title,
          `find A → B only in ${P(base.ab)} of ${N_SIM} simulated runs, both directions in ${P(base.both)}`,
          `A → B only falls to ${P(short.ab)}, and ${P(short.neither)} of runs show nothing`,
          `B → A only in ${P(earlyShort.ba)} and both directions in ${P(earlyShort.both)}`,
          `with the 0.5-s lag, B → A only in ${P(early.ba)}`,
          `significant in every run`,
          `favouring A → B (${long.meanIndex.toFixed(3)})`,
          `${P(fastTr.ba)} of runs report B → A only`,
          `${P(N_SIM - unc.neither)} of runs show at least one significant direction`,
        );
        expect(base.ba).toBe(0); // "B → A only in none"
        expect(earlyShort.ab).toBe(0); // "no run showing A → B alone"
        expect(long.both).toBe(N_SIM);
      },
      60_000,
    );
  }

  {
    // DcmDemo: N_SIM = 30 runs in chunks of 3 (the same seeds as dcmTally(d, o, est, 30)), seed 2, designs taskDesign(kind, 11).
    // Defaults: slow events, true architecture task → A → B, B's HRF not shifted, noise 0.5, delays not estimated.
    // The single run shown is seed 777.
    const N_SIM = 30;
    const tally = (kind: DesignKind, shiftB: number, noise: number, est: boolean) =>
      dcmTally(taskDesign(kind, 11), { dir: 'f', shiftB, noise, seed: 2 }, est, N_SIM, 0);
    const title = 'Model comparison in a DCM-style toy';
    it(
      title,
      () => {
        const P = (k: number) => pct(k, N_SIM);
        const base = tally('slow', 0, 0.5, false);
        const shifted = tally('slow', -1, 0.5, false);
        const estimated = tally('slow', -1, 0.5, true);
        const noisy = tally('slow', -1, 1, true);
        const blocks = tally('blocks', -1, 0.5, true);
        const fast = tally('fast', -1, 0.5, true);
        const d = taskDesign('slow', 11);
        const one = compareDirections(d, simulateDcm(d, { dir: 'f', shiftB: -1, noise: 0.5, seed: 777 }), true);
        expectInCaption(
          page,
          title,
          `wins strongly in all ${N_SIM} simulated runs (mean log Bayes factor ${base.meanLogBF.toFixed(1)})`,
          `the wrong model wins strongly in ${P(shifted.wrong)} of runs`,
          `it finds B's ${num(one.forward.delayB, 0)} s shift in this run`,
          `the true model wins in ${P(estimated.right)} of runs, but with a much smaller mean log Bayes factor (${estimated.meanLogBF.toFixed(1)})`,
          `double the noise and ${P(noisy.unsure)} of runs are inconclusive`,
          `every run is inconclusive (mean ${blocks.meanLogBF.toFixed(1)})`,
          `with fast events, ${P(fast.right)} favour the true model`,
        );
        expect(base.right).toBe(N_SIM);
        expect(blocks.unsure).toBe(N_SIM);
      },
      120_000,
    );
  }

  {
    // GrangerRealDemo (statistics replicated from its useMemo): grangerMatrix of every participant's cleaned series; the
    // percentage of significant off-diagonal tests, the split-half (even / odd participants) correlation of the mean asymmetry
    // over the 780 pairs, the pairs whose sign agrees across participants (|z| > 3.29) and the default pair [0, 32].
    const mats = new Map<RealModel, GrangerMatrix[]>();
    const grangerOf = (model: RealModel) => {
      if (!mats.has(model))
        mats.set(
          model,
          realGroup().subjects.map((s) => grangerMatrix(realClean(s, model))),
        );
      return mats.get(model)!;
    };
    const grangerStats = (model: RealModel, who: 'all' | 'child' | 'adult') => {
      const g = realGroup();
      const M = grangerOf(model);
      const N = g.rois.length;
      const idx = g.subjects.map((s, k) => (who === 'all' || s.group === who ? k : -1)).filter((k) => k >= 0);
      const asymUpper = (sel: number[]) => {
        const out: number[] = [];
        for (let i = 0; i < N; i++)
          for (let j = i + 1; j < N; j++) out.push(sel.reduce((a, k) => a + (M[k].lr[i * N + j] - M[k].lr[j * N + i]) / sel.length, 0));
        return out;
      };
      const half = corr(asymUpper(idx.filter((_, q) => q % 2 === 0)), asymUpper(idx.filter((_, q) => q % 2 === 1)));
      let sig = 0;
      let tests = 0;
      for (const k of idx)
        for (let q = 0; q < N * N; q++) {
          if (q % (N + 1) === 0) continue;
          tests++;
          if (M[k].p[q] < 0.05) sig++;
        }
      let consistent = 0;
      for (let i = 0; i < N; i++)
        for (let j = i + 1; j < N; j++) {
          let pos = 0;
          for (const k of idx) if (M[k].lr[i * N + j] > M[k].lr[j * N + i]) pos++;
          if (Math.abs((pos - idx.length / 2) / Math.sqrt(idx.length / 4)) > 3.29) consistent++;
        }
      const [a, b] = [0, 32];
      let ab = 0;
      let ba = 0;
      for (const k of idx) {
        const sab = M[k].p[a * N + b] < 0.05;
        const sba = M[k].p[b * N + a] < 0.05;
        if (sab && !sba) ab++;
        else if (sba && !sab) ba++;
      }
      return { n: idx.length, half, sigPct: (100 * sig) / tests, consistent, ab: pct(ab, idx.length), ba: pct(ba, idx.length) };
    };

    {
      const title = 'Granger directions between 40 real regions';
      it(
        title,
        () => {
          const g = realGroup();
          const all = grangerStats('24P+2P', 'all');
          const gsr = grangerStats('24P+2P+GSR', 'all');
          expect(g.rois[0].net).toBe('DefaultMode'); // "Default 1"
          expect(g.rois.slice(0, 33).filter((r) => r.net === 'Visual').length).toBe(1); // "Visual 1"
          expectInCaption(
            page,
            title,
            `With all ${all.n} participants, ${all.sigPct.toFixed(1)} % of the 1,560 directional tests`,
            `correlate at r = ${num(all.half)}, and ${all.consistent} of the 780 pairs`,
            `alone in ${all.ab} of participants and the reverse in ${all.ba}`,
            `Children (r = ${num(grangerStats('24P+2P', 'child').half)}) and adults (${num(grangerStats('24P+2P', 'adult').half)})`,
            `significant tests fall to ${gsr.sigPct.toFixed(1)} % and reproducibility to ${num(gsr.half)}`,
          );
        },
        60_000,
      );
    }
  }
});
describe('connectivity/resting-state', () => {
  const page = 'connectivity/resting-state';

  {
    // RestSpectraDemo: power share below 0.1 Hz of each tissue's mean spectrum, rounded to whole percent.
    const title = 'Spontaneous fluctuations in a real scan';
    const shares = (id: RunId, model: SliceModel) => {
      const run = realRuns()[id];
      const s = cleanSlice(run, model);
      return [1, 2, 3].map((t) => shareBelow(tissueSpectrum(run, s, t, true), 0.1));
    };
    it(title, () => {
      const adult = shares('adult-low', 'none');
      const mod = shares('child-moderate', 'none');
      const high = shares('child-high', 'none');
      const f = tissueSpectrum(realRuns()['adult-low'], cleanSlice(realRuns()['adult-low'], 'none'), 1, true).f;
      const flat = shareBelow({ f, a: f.map(() => 1) }, 0.1);
      const csf = RUN_IDS.map(({ value }) => realRuns()[value].tissue.filter((x) => x === 3).length);
      expectInCaption(
        page,
        title,
        `narrowly in the child with moderate motion, ${Math.round(100 * mod[0])} against ${Math.round(100 * Math.max(mod[1], mod[2]))} %`,
        `${share(adult[0])} in the adult, against ${share(adult[1])} in white matter and ${share(adult[2])} in CSF, where a flat spectrum would put ${share(flat)}`,
        `falls to ${share(shares('adult-low', '24P+2P')[0])} in the adult and from ${share(mod[0])} to ${share(shares('child-moderate', '24P+2P')[0])} in the child with moderate motion`,
        `Only ${Math.min(...csf)} to ${Math.max(...csf)} voxels`,
      );
      // "grey matter has the largest share of its power below 0.1 Hz in all three participants"
      for (const s of [adult, mod, high]) expect(s[0]).toBeGreaterThan(Math.max(s[1], s[2]));
    });
  }

  {
    // RestScanLengthDemo: the first 10 … 84 volumes against the last 80 (scanLengthCurve does what the demo does one length
    // at a time); the readout shows the first (10 volumes = 20 s) and last (84 volumes = 2.8 min) points.
    const title = 'How stable is connectivity after a few minutes?';
    const LENGTHS = [10, 84];
    it(
      title,
      () => {
        const g = realGroup();
        const [a, b] = scanLengthCurve(g, '24P+2P', LENGTHS, 80);
        const [da, db] = scanLengthCurve(g, 'drift', LENGTHS, 80);
        const [aa, ab] = scanLengthCurve(g, '24P+2P', LENGTHS, 80, isAdult);
        expectInCaption(
          page,
          title,
          `rises from ${num(a.individual)} with 20 seconds of data to ${num(b.individual)} with ${b.minutes.toFixed(1)} minutes`,
          `already similar after 20 seconds (${num(a.group)}) and reaches ${num(b.group)}`,
          `the individual similarity is lower (${num(da.individual)} to ${num(db.individual)})`,
          `the group matrix is less stable (${num(aa.group)} to ${num(ab.group)})`,
        );
      },
      60_000,
    );
  }
});

describe('connectivity/seed-based', () => {
  // RestSeedMapDemo: seed = grey/any voxels within 6 mm of the preset; the target is the mirror position (or the preset's
  // own target), using its grey-matter voxels within 6 mm (all voxels if fewer than 3); r is the correlation of the summed
  // unit series. pos / neg are the shares of voxels with r > 0.3 / r < −0.2.
  const page = 'connectivity/seed-based';
  const title = 'Seed maps on real scans';
  const PRESETS = {
    aud: { x: -52, y: -20, target: { x: 52, y: -20 } },
    pcc: { x: -4, y: -52, target: { x: -4, y: 52 } },
    mpfc: { x: -4, y: 52, target: { x: -4, y: -52 } },
    caud: { x: -14, y: 12, target: { x: 14, y: 12 } },
  };
  const seedRes = (id: RunId, model: SliceModel, p: keyof typeof PRESETS) => {
    const run = realRuns()[id];
    const unit = unitSeries(cleanSlice(run, model));
    const seed = PRESETS[p];
    const { r, seedSeries } = seedMap(unit, seedVoxels(run, seed.x, seed.y, 6));
    let tv = voxelsNear(run, seed.target.x, seed.target.y, 6, 1);
    if (tv.length < 3) tv = voxelsNear(run, seed.target.x, seed.target.y, 6);
    const tSeries = new Float64Array(seedSeries.length);
    for (const v of tv) for (let t = 0; t < tSeries.length; t++) tSeries[t] += unit[v][t];
    return {
      rT: corr(seedSeries, tSeries),
      pos: r.filter((v) => v > 0.3).length / r.length,
      neg: r.filter((v) => v < -0.2).length / r.length,
    };
  };

  it(title, () => {
    const caud = RUN_IDS.map(({ value }) => num(seedRes(value, '24P+2P', 'caud').rT));
    const hi = (m: SliceModel) => seedRes('child-high', m, 'mpfc');
    const gsr = hi('24P+2P+GSR');
    expectInCaption(
      page,
      title,
      `mirror position in the right hemisphere (r = ${num(seedRes('adult-low', '24P+2P', 'aud').rT)})`,
      `the two sides correlate strongly (${num(seedRes('child-moderate', '24P+2P', 'aud').rT)})`,
      `in all three participants (${caud[0]}, ${caud[1]} and ${caud[2]})`,
      `above 0.3 with ${share(hi('none').pos)} of the slice as preprocessed, ${share(hi('24P+2P').pos)} after 24P + WM/CSF and ${share(gsr.pos)} after adding GSR`,
      `makes ${share(gsr.neg)} of the voxels negative`,
      `from ${num(hi('24P+2P').rT)} to ${num(gsr.rT)}`,
      `correlate ${num(seedRes('child-moderate', 'none', 'pcc').rT)} as preprocessed and ${num(seedRes('child-moderate', '24P+2P', 'pcc').rT)} after 24P + WM/CSF`,
    );
  });
});

describe('connectivity/local-measures', () => {
  // RestLocalMeasuresDemo: tissue means (1 = GM, 2 = WM, 3 = CSF) of localMeasure(run, measure, model).
  const page = 'connectivity/local-measures';
  const title = 'ALFF, fALFF and ReHo on real scans';
  const tm = (id: RunId, m: LocalMeasure, model: SliceModel, t = 1) => {
    const run = realRuns()[id];
    return tissueMean(run, localMeasure(run, m, model), t);
  };
  it(title, () => {
    const alffA = tm('adult-low', 'alff', 'none');
    const alffH = tm('child-high', 'alff', 'none');
    expectInCaption(
      page,
      title,
      `grey matter (${num(alffA)} % in the adult) exceeds white matter (${num(tm('adult-low', 'alff', 'none', 2))} %)`,
      `(GM ${num(tm('adult-low', 'falff', 'none'))}, WM ${num(tm('adult-low', 'falff', 'none', 2))}, CSF ${num(tm('adult-low', 'falff', 'none', 3))} in the adult)`,
      `grey-matter ALFF (${num(alffH)} %)`,
      `a higher ReHo (${num(tm('child-high', 'reho', 'none'))} vs ${num(tm('adult-low', 'reho', 'none'))})`,
      `fALFF changes little (${num(tm('child-high', 'falff', 'none'))} vs ${num(tm('adult-low', 'falff', 'none'))})`,
      `(in the high-motion child from ${num(alffH)} to ${num(tm('child-high', 'alff', '24P+2P'))} %)`,
    );
    expect(alffH).toBeGreaterThan(2 * alffA); // "more than twice the adult's"
  });
});

describe('connectivity/motion-connectivity', () => {
  // RestMotionFcDemo: motionSplit with the comparison's filter ('childrenAge' = children with FD adjusted for age).
  const page = 'connectivity/motion-connectivity';
  const title = 'High- versus low-motion participants in real data';
  it(
    title,
    () => {
      const g = realGroup();
      const drift = motionSplit(g, 'drift');
      const kids = motionSplit(g, 'drift', isChild);
      const kidsAge = motionSplit(g, 'drift', isChild, true);
      const p24 = motionSplit(g, '24P+2P');
      const p36 = motionSplit(g, '36P');
      const gsr = motionSplit(g, '24P+2P+GSR');
      const adults = motionSplit(g, 'drift', isAdult);
      const lo = Math.min(p36.short, gsr.short);
      const hi = Math.max(p36.short, gsr.short);
      expectInCaption(
        page,
        title,
        `(Δ = ${num(drift.short)} below 50 mm)`,
        `(${num(drift.long)} above 100 mm): Δ correlates ${num(drift.distanceR)} with distance`,
        `(${drift.ageHigh.toFixed(1)} vs ${drift.ageLow.toFixed(1)} years)`,
        `the pattern is the same (r = ${num(kids.distanceR)})`,
        `(${kidsAge.ageHigh.toFixed(1)} vs ${kidsAge.ageLow.toFixed(1)} years), keeps it (r = ${num(kidsAge.distanceR)})`,
        `the short-range excess halves (${num(p24.short)}) but the distance dependence does not change (r = ${num(p24.distanceR)})`,
        `reduce the short-range excess further (${num(lo, 3)} to ${num(hi, 3)})`,
        `the effect is smaller (r = ${num(adults.distanceR)} with drift terms only)`,
      );
      // "leave r near −0.45"
      for (const s of [p36, gsr]) expect(Math.abs(s.distanceR + 0.45)).toBeLessThan(0.03);
    },
    60_000,
  );
});

/* ---------------------------------------------------------------- connectivity estimators */

// FcEstimatorsDemo / EstimatorArenaDemo: simScoreSteps (scores averaged over 10 simulated scans) for a scan length, noise
// and graphical-lasso λ (0.1 by default and always in the arena); realEstimatorSteps for the 155 real runs.
const simCache = new Map<string, Scores>();
const simScores = (T: number, noise = 0.5, lambda = 0.1): Scores => {
  const key = `${T}|${noise}|${lambda}`;
  if (!simCache.has(key)) simCache.set(key, runSync(simScoreSteps(T, noise, lambda)));
  return simCache.get(key)!;
};
let realEstCache: RealEstimators | null = null;
const realEst = (): RealEstimators => (realEstCache ??= runSync(realEstimatorSteps(realGroup())));
const SIM_IDS: EstimatorId[] = ['pearson', 'partial', 'lw', 'glasso'];

describe('connectivity/fc-estimators', () => {
  const page = 'connectivity/fc-estimators';

  {
    const title = 'Estimators on a network with known direct connections';
    it(
      title,
      () => {
        const s = simScores(150);
        const t25 = simScores(25);
        const t1000 = simScores(1000);
        const n150 = simScores(150, 1.5);
        const n100 = simScores(100, 1.5);
        const lam = simScores(1000, 0.5, 0.3);
        expectInCaption(
          page,
          title,
          `(AUC ${num(s.partial.mean.auc)} for sample partial correlation to ${num(s.pearson.mean.auc)} for Pearson and the graphical lasso)`,
          `pairs two links apart ${share(s.pearson.mean.leakage)} of the strength of direct links`,
          `(sample ${share(s.partial.mean.leakage)}, Ledoit–Wolf ${share(s.lw.mean.leakage)}) and above all the graphical lasso (${share(s.glasso.mean.leakage)})`,
          `at 25 it is close to chance (AUC ${num(t25.partial.mean.auc)}) while Ledoit–Wolf (${num(t25.lw.mean.auc)}) and the graphical lasso (${num(t25.glasso.mean.auc)}) still match Pearson (${num(t25.pearson.mean.auc)})`,
          `the indirect leakage of partial correlation falls to ${share(t1000.partial.mean.leakage)} and of the graphical lasso to ${share(t1000.glasso.mean.leakage)}, while Pearson's stays at ${share(t1000.pearson.mean.leakage)}`,
          `AUC falls to ${num(n150.partial.mean.auc)} (sample partial) to ${num(n150.pearson.mean.auc)} (Pearson)`,
          `misses direct links (AUC ${num(lam.glasso.mean.auc)})`,
        );
        expect(num(s.glasso.mean.auc)).toBe(num(s.pearson.mean.auc));
        expect(simScores(20).partial.nUndefined).toBe(10); // undefined at 20 volumes
        for (const id of SIM_IDS) {
          expect(fmt(t1000[id].mean.auc, 2)).toBe('1'); // "AUC 1", as the demo shows it
          expect(Math.abs(n100[id].mean.auc - 0.6)).toBeLessThan(0.05); // "about 0.6 for all four"
        }
        const n150auc = SIM_IDS.map((id) => n150[id].mean.auc);
        expect(Math.min(...n150auc)).toBe(n150.partial.mean.auc);
        expect(Math.max(...n150auc)).toBe(n150.pearson.mean.auc);
        expect(lam.glasso.mean.leakage).toBe(0); // "zeroes every indirect pair"
      },
      60_000,
    );
  }

  {
    // RealEstimatorsDemo: the group view (realEstimatorSteps) and single participants (replicated from its useMemo:
    // standardized 24P + WM/CSF series, estimators on each half, split-half r of the upper triangles).
    const title = 'The same estimators on real runs';
    const single = (id: string) => {
      const s = realGroup().subjects.find((x) => x.id === id)!;
      const x = standardizeSeries(realClean(s, '24P+2P'));
      const cut = Math.floor(x[0].length / 2);
      const est = (y: Float64Array[]) => {
        const lw = ledoitWolf(y);
        return { r: correlation(y), p: partialFromCov(covariance(y))!, lw: partialFromCov(lw.cov)! };
      };
      const a = est(x.map((v) => v.slice(0, cut)));
      const b = est(x.map((v) => v.slice(cut)));
      return (['r', 'p', 'lw'] as const).map((k) => pearson(upper(a[k]), upper(b[k])));
    };
    it(
      title,
      () => {
        const r = realEst().results;
        const sh = [...realEst().shrinkage].sort((a, b) => a - b);
        const low = single('sub-pixar129');
        expectInCaption(
          page,
          title,
          `(split-half r ${num(r.partial.reliability)} on average, against ${num(r.pearson.reliability)} for Pearson)`,
          `(median weight ${num(sh[Math.floor(sh.length / 2)])}) restores much of it (${num(r.lw.reliability)})`,
          `for example ${num(low[0])}, ${num(low[1])} and ${num(low[2])} in the low-motion adult`,
        );
        // "The same order holds for each of the three example participants"
        for (const v of [low, single('sub-pixar047'), single('sub-pixar012')]) {
          expect(v[0]).toBeGreaterThan(v[2]);
          expect(v[2]).toBeGreaterThan(v[1]);
        }
      },
      60_000,
    );
  }
});

describe('connectivity/compare-fc-estimators', () => {
  const page = 'connectivity/compare-fc-estimators';
  const title = 'Five estimators, two kinds of test';
  it(
    title,
    () => {
      const s = simScores(150);
      const t40 = simScores(40);
      const aucs = SIM_IDS.map((id) => s[id].mean.auc);
      const level = [t40.lw, t40.glasso, t40.pearson].map((x) => x.mean.auc);
      const r = realEst().results;
      expectInCaption(
        page,
        title,
        `(AUC ${num(Math.min(...aucs))} to ${num(Math.max(...aucs))})`,
        `keep ${share(s.pearson.mean.leakage)} of the strength of direct links with Pearson`,
        `${share(s.glasso.mean.leakage)} with the graphical lasso`,
        `the sample partial correlation drops furthest (AUC ${num(t40.partial.mean.auc)})`,
        `level with Pearson (${num(Math.min(...level))}–${num(Math.max(...level))})`,
        `(split-half r ${num(r.pearson.reliability)})`,
        `the sample partial correlation the least (${num(r.partial.reliability)}); Ledoit–Wolf is in between (${num(r.lw.reliability)})`,
        `(${Math.round(100 * r.tangent.identifiability)}, against ${Math.round(100 * r.pearson.identifiability)} for Pearson)`,
        `(r ${num(r.tangent.childAgeR)}, against ${num(r.pearson.childAgeR)} for Pearson)`,
        `(balanced accuracy ${num(r.pearson.balancedAccuracy)} against ${num(r.tangent.balancedAccuracy)})`,
      );
      // "about a third with partial correlation"
      for (const id of ['partial', 'lw'] as const) expect(Math.abs(s[id].mean.leakage - 1 / 3)).toBeLessThan(0.03);
      expect(simScores(20).partial.nUndefined).toBe(10);
      // "The sample partial correlation is worst on every real-data test"
      for (const k of ['reliability', 'identifiability', 'balancedAccuracy', 'childAgeR'] as const)
        for (const id of ['pearson', 'lw', 'tangent'] as const) expect(r.partial[k]).toBeLessThan(r[id][k]);
    },
    60_000,
  );
});

/* ---------------------------------------------------------------- graphs */

describe('connectivity/graph-theory', () => {
  const page = 'connectivity/graph-theory';

  {
    // GraphTheoryDemo (replicated from its useMemo): group mean of the 24P + WM/CSF connectomes, thresholded; binary
    // measures against 10 degree-preserving rewirings (10 swaps per edge, seeds 1–10); σ = (C / C_rand) / (L / L_rand).
    const title = 'Graph measures of the real group connectome';
    const N_RAND = 10;
    it(
      title,
      () => {
        const g = realGroup();
        const G = groupMean(runSync(connectomeSteps(g, '24P+2P')));
        const part = g.rois.map((r) => g.nets.indexOf(r.net));
        const at = (W: Mat) => {
          const s = graphSummary(W, false);
          let c = 0;
          let l = 0;
          for (let k = 0; k < N_RAND; k++) {
            const rs = graphSummary(randomizeBinary(binarize(W), 10, k + 1), false);
            c += rs.clustering / N_RAND;
            l += rs.pathLength / N_RAND;
          }
          const lv = louvain(binarize(W));
          const sizes = new Map<number, number>();
          lv.part.forEach((m) => sizes.set(m, (sizes.get(m) ?? 0) + 1));
          return {
            s,
            rc: c,
            rl: l,
            sigma: s.clustering / c / (s.pathLength / l),
            q: lv.q,
            netQ: modularity(binarize(W), part),
            big: [...sizes.values()].filter((k) => k > 1).length,
          };
        };
        const d10 = at(thresholdDensity(G, 0.1));
        const d05 = at(thresholdDensity(G, 0.05));
        const d20 = at(thresholdDensity(G, 0.2));
        const d50 = at(thresholdDensity(G, 0.5));
        const a3 = graphSummary(thresholdAbsolute(G, 0.3), false);
        const a5 = graphSummary(thresholdAbsolute(G, 0.5), false);
        expectInCaption(
          page,
          title,
          `(${num(d10.s.clustering)} against ${num(d10.rc)})`,
          `(${num(d10.s.pathLength)} against ${num(d10.rl)}): a small world, σ = ${num(d10.sigma, 1)}`,
          `But only ${share(d10.s.connected)} of region pairs`,
          `at 5 %, only ${share(d05.s.connected)} of pairs are connected and σ rises to ${num(d05.sigma, 1)}`,
          `at 20 %, σ is ${num(d20.sigma, 1)}`,
          `(${num(d50.s.clustering)} against ${num(d50.rc)}) and σ falls to ${num(d50.sigma, 1)}`,
          `Louvain modularity falls from ${num(d05.q)} at 5 % to ${num(d50.q)} at 50 %`,
          `a-priori networks from ${num(d05.netQ)} to ${num(d50.netQ)}`,
          `r > 0.3 keeps ${share(a3.density)} of the edges, r > 0.5 only ${share(a5.density)}, leaving ${share(a5.connected)} of pairs connected`,
          `(clustering ${num(graphSummary(thresholdDensity(G, 0.1), true).clustering)} at 10 %)`,
        );
        expect(d10.big).toBe(8); // "the eight modules with more than one region"
      },
      60_000,
    );
  }

  {
    // GraphMotionDemo (summarySteps replicated): each participant's correlation matrix thresholded (absolute r > 0.3 or
    // proportional 20 %), binary graphSummary with the five networks as partition, and the mean of the upper triangle.
    const title = "Each participant's graph against motion, age and mean connectivity";
    const summaries = (model: RealModel, mode: 'density' | 'absolute', thr: number) => {
      const g = realGroup();
      const c = runSync(connectomeSteps(g, model));
      const part = g.rois.map((r) => g.nets.indexOf(r.net));
      const sums = c.R.map((R) => graphSummary(mode === 'density' ? thresholdDensity(R, thr) : thresholdAbsolute(R, thr), false, part));
      const meanR = c.R.map((R) => {
        const u = upper(R);
        return u.reduce((a, b) => a + b, 0) / u.length;
      });
      return { sums, meanR };
    };
    it(
      title,
      () => {
        const subs = realGroup().subjects;
        const kids = subs.map((s, i) => (isChild(s) ? i : -1)).filter((i) => i >= 0);
        const fd = subs.map((s) => s.meanFd);
        const age = subs.map((s) => s.age);
        const K = (a: number[]) => kids.map((i) => a[i]);
        const abs = summaries('24P+2P', 'absolute', 0.3);
        const dens = abs.sums.map((s) => s.density);
        const prop = summaries('24P+2P', 'density', 0.2).sums.map((s) => s.modularity);
        const drift = summaries('drift', 'density', 0.2).sums.map((s) => s.modularity);
        const gsr = summaries('24P+2P+GSR', 'density', 0.2).sums.map((s) => s.modularity);
        expectInCaption(
          page,
          title,
          `density ranges from ${share(Math.min(...dens))} to ${share(Math.max(...dens))} across participants and follows their mean connectivity (r = ${num(pearson(abs.meanR, dens))})`,
          `efficiency follows density almost perfectly (r = ${num(
            pearson(
              dens,
              abs.sums.map((s) => s.efficiency),
            ),
          )})`,
          `clustering closely (r = ${num(
            pearson(
              dens,
              abs.sums.map((s) => s.clustering),
            ),
          )})`,
          `still falls with head motion (r = ${num(pearson(fd, prop))}; ${num(pearson(K(fd), K(prop)))} among children alone)`,
          `rises with age (r = ${num(pearson(age, prop))})`,
          `motion and age are themselves correlated (r = ${num(pearson(fd, age))})`,
          `only weakly related (r = ${num(pearson(K(age), K(prop)))})`,
          `the relation with motion is stronger (r = ${num(pearson(fd, drift))})`,
          `does not remove it (r = ${num(pearson(fd, gsr))})`,
        );
      },
      60_000,
    );
  }
});

describe('connectivity/gradients', () => {
  // GradientsDemo (helpers replicated): Fisher-z edges of every participant (24P + WM/CSF, r clipped at ±0.999), the
  // tanh of their mean within a sample as a matrix, embedded with 3 components; gradient 1 is flipped to be positive in
  // the default network and gradient 2 in the visual network. Defaults: children 3–5, diffusion map, sparsity 0.7.
  const page = 'connectivity/gradients';
  const title = 'Gradients in adults and children';
  const SAMPLES: Record<string, (s: RealSubject) => boolean> = {
    adults: isAdult,
    c35: (s) => isChild(s) && s.age < 6,
    c68: (s) => isChild(s) && s.age >= 6 && s.age < 9,
    c912: (s) => isChild(s) && s.age >= 9,
  };
  let zCache: number[][] | null = null;
  const zEdges = () =>
    (zCache ??= realGroup().subjects.map((s) =>
      realEdges(realGroup(), realClean(s, '24P+2P')).map((r) => Math.atanh(Math.max(-0.999, Math.min(0.999, r)))),
    ));
  const result = (sample: string, o: { method?: EmbedMethod; sparsity?: number; lowFd?: boolean; align?: boolean } = {}) => {
    const g = realGroup();
    const z = zEdges();
    const method = o.method ?? 'diffusion';
    const sparsity = o.sparsity ?? 0.7;
    const pick = (f: (s: RealSubject) => boolean) =>
      g.subjects.map((s, i) => (f(s) && (!o.lowFd || s.meanFd < 0.25) ? i : -1)).filter((i) => i >= 0);
    const grads = (idx: number[]) => {
      const M = realEdgeMatrix(
        g,
        g.edges.map((_, k) => Math.tanh(idx.reduce((a, i) => a + z[i][k], 0) / idx.length)),
        1,
      );
      const e = embed(M, g.rois.length, { method, sparsity, nComponents: 3 });
      const netSum = (x: Float64Array, net: string) => g.rois.reduce((a, r, i) => a + (r.net === net ? x[i] : 0), 0);
      return { ...e, gradients: e.gradients.map((x, c) => (netSum(x, c === 0 ? 'DefaultMode' : 'Visual') < 0 ? x.map((v) => -v) : x)) };
    };
    const ref = grads(pick(SAMPLES.adults));
    const idx = pick(SAMPLES[sample]);
    const cur = sample === 'adults' ? ref : grads(idx);
    const shown = o.align && sample !== 'adults' ? procrustes(ref.gradients, cur.gradients) : cur.gradients;
    const byNet = (x: ArrayLike<number>) =>
      Object.fromEntries(
        g.nets.map((n) => {
          const ii = g.rois.map((r, i) => (r.net === n ? i : -1)).filter((i) => i >= 0);
          return [n, ii.reduce((a, i) => a + x[i], 0) / ii.length];
        }),
      );
    const r = (a: number, b: number) => Math.abs(pearson(shown[a], ref.gradients[b]));
    return {
      n: idx.length,
      meanFd: idx.reduce((a, i) => a + g.subjects[i].meanFd, 0) / idx.length,
      cur,
      net1: byNet(shown[0]),
      net2: byNet(shown[1]),
      r11: r(0, 0),
      r12: r(0, 1),
      r21: r(1, 0),
      r22: r(1, 1),
    };
  };
  const swapped = (x: ReturnType<typeof result>) => x.r12 > x.r11 && x.r21 > x.r22;

  it(
    title,
    () => {
      const ad = result('adults');
      const c35 = result('c35');
      const c68 = result('c68');
      const c912 = result('c912');
      const al = result('c35', { align: true });
      const sp9 = result('adults', { sparsity: 0.9 });
      const plus = (v: number, d = 2) => `+${num(v, d)}`;
      expectInCaption(
        page,
        title,
        `In the ${ad.n} adults, gradient 1 takes ${share(ad.cur.lambdas[0])} of the first three eigenvalues`,
        `from somatomotor (${num(ad.net1.SomatomotorDorsal)}), visual (${num(ad.net1.Visual)}) and dorsal attention (${num(ad.net1.DorsalAttention)}) regions to frontoparietal (${plus(ad.net1.FrontoParietal)}) and default (${plus(ad.net1.DefaultMode)}) regions`,
        `Gradient 2 separates somatomotor (${num(ad.net2.SomatomotorDorsal, 1)}) from visual (${plus(ad.net2.Visual)}) regions`,
        `children aged 3 to 5 (${c35.n} participants): their gradient 1 runs from somatomotor (${num(c35.net1.SomatomotorDorsal, 1)}) to visual (${plus(c35.net1.Visual)}) regions`,
        `best matches the adults' gradient 2 (|r| = ${num(c35.r12)}), while their gradient 2 best matches the adults' gradient 1 (${num(c35.r21)})`,
        `The same swap appears at 6 to 8 years (${num(c68.r12)} and ${num(c68.r21)}), but children aged 9 to 12 are adult-like (${num(c912.r11)} and ${num(c912.r22)})`,
        `(mean FD ${num(c35.meanFd)} mm at 3 to 5, against ${num(ad.meanFd)} in adults)`,
        `(their gradient 2 matches the adults' gradient 1 at ${num(result('c35', { lowFd: true }).r21)})`,
        `(${num(al.r11)} and ${num(al.r22)} in the 3- to 5-year-olds)`,
        `the first eigenvalue takes ${share(sp9.cur.lambdas[0])}`,
      );
      expect([c35, c68].every(swapped)).toBe(true);
      expect(c912.r11 > c912.r12 && c912.r22 > c912.r21).toBe(true);
      expect(swapped(result('c35', { lowFd: true }))).toBe(true);
      // "The swap also holds with Laplacian eigenmaps and at sparsity 0 to 0.7."
      expect(swapped(result('c35', { method: 'laplacian' }))).toBe(true);
      for (const sparsity of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) expect(swapped(result('c35', { sparsity }))).toBe(true);
      expect(sp9.cur.nGraphComponents).toBe(2); // "falls into two disconnected pieces"
    },
    60_000,
  );
});

describe('connectivity/predictive-modelling', () => {
  // PredictionDemo (setupFor, cvSteps and curveSteps replicated): kernel ridge on the 24P + WM/CSF Fisher-z edges, one
  // 10-fold split (makeFolds seed 1, stratified for the group), λ = 10^logLam (default 1); shuffling permutes the target
  // with seed 7; feature selection keeps the top 20 edges; the learning curve uses 20 random splits (seeds 100–119).
  const page = 'connectivity/predictive-modelling';
  const title = 'Predicting age, group and head motion from 155 real connectomes';
  type Target = 'ageKids' | 'age' | 'group' | 'fd';
  type Features = 'conn' | 'fd' | 'connResid';
  const setupFor = (target: Target, shuffle: boolean) => {
    const s = realGroup().subjects;
    const all = s.map((_, i) => i);
    const idx = target === 'ageKids' ? all.filter((i) => isChild(s[i])) : all;
    let y = s.map((v) => (target === 'group' ? (isAdult(v) ? 1 : -1) : target === 'fd' ? v.meanFd : v.age));
    if (shuffle) {
      const perm = permutation(idx.length, 7);
      const yy = [...y];
      idx.forEach((i, k) => (yy[i] = y[idx[perm[k]]]));
      y = yy;
    }
    return { idx, y, strata: target === 'group' ? y : undefined };
  };
  const cv = (target: Target, features: Features = 'conn', sel: 'all' | 'inside' | 'outside' = 'all', shuffle = false, lambda = 1) => {
    const g = realGroup();
    const c = runSync(connectomeSteps(g, '24P+2P'));
    const { idx, y, strata } = setupFor(target, shuffle);
    const X = features === 'fd' ? g.subjects.map((s) => [s.meanFd]) : c.z;
    const fd = g.subjects.map((s) => [s.meanFd]);
    const fold = makeFolds(idx.length, 10, 1, strata ? idx.map((i) => strata[i]) : undefined);
    const yy = idx.map((i) => y[i]);
    const leaked = sel === 'outside' && features !== 'fd' ? selectFeatures(X, y, idx, 20) : null;
    const pred = new Array(idx.length).fill(0);
    let fullK: Mat | null = null;
    for (let q = 0; q < 10; q++) {
      const train: number[] = [];
      const test: number[] = [];
      fold.forEach((f, k) => (f === q ? test : train).push(k));
      let F = X;
      if (features === 'connResid')
        F = residualizeFeatures(
          X,
          fd,
          train.map((k) => idx[k]),
        );
      let cols: number[] | null = null;
      if (features !== 'fd') {
        if (sel === 'inside')
          cols = selectFeatures(
            F,
            y,
            train.map((k) => idx[k]),
            20,
          );
        else if (leaked) cols = leaked;
      }
      let K: Mat;
      if (!cols && features !== 'connResid') K = fullK ??= linearKernel(idx.map((i) => F[i]));
      else K = linearKernel(idx.map((i) => (cols ? cols.map((j) => F[i][j]) : F[i])));
      kernelRidgePredict(K, yy, train, test, lambda).forEach((v, j) => (pred[test[j]] = v));
    }
    return { pred, truth: yy, r: pearson(pred, yy) };
  };
  const curveAt = (n: number) => {
    const c = runSync(connectomeSteps(realGroup(), '24P+2P'));
    const { idx, y } = setupFor('ageKids', false);
    const K = linearKernel(idx.map((i) => c.z[i]));
    const yy = idx.map((i) => y[i]);
    const rs: number[] = [];
    for (let rep = 0; rep < 20; rep++) {
      const perm = permutation(idx.length, 100 + rep);
      const test = perm.slice(n);
      rs.push(
        pearson(
          kernelRidgePredict(K, yy, perm.slice(0, n), test, 1),
          test.map((i) => yy[i]),
        ),
      );
    }
    rs.sort((a, b) => a - b);
    return { med: (rs[9] + rs[10]) / 2, lo: rs[0], hi: rs[19], nTest: idx.length - n };
  };

  it(
    title,
    () => {
      const kids = cv('ageKids');
      const mae = kids.pred.reduce((s, v, k) => s + Math.abs(v - kids.truth[k]), 0) / kids.pred.length;
      const ym = kids.truth.reduce((a, b) => a + b, 0) / kids.truth.length;
      const r2 = 1 - kids.pred.reduce((s, v, k) => s + (v - kids.truth[k]) ** 2, 0) / kids.truth.reduce((s, v) => s + (v - ym) ** 2, 0);
      const grp = cv('group');
      const c20 = curveAt(20);
      const c100 = curveAt(100);
      expectInCaption(
        page,
        title,
        `predicted with r = ${num(kids.r)} (mean error ${mae.toFixed(1)} years, R² ${num(r2)})`,
        `which includes adults, r = ${num(cv('age').r)}`,
        `with a balanced accuracy of ${num(balancedAccuracy(grp.pred, grp.truth))}`,
        `predict mean FD just as well (r = ${num(cv('fd').r)})`,
        `Mean FD alone predicts age in the whole sample (r = ${num(cv('age', 'fd').r)}) but not in children (r = ${num(cv('ageKids', 'fd').r)})`,
        `barely changes children's age prediction (${num(cv('ageKids', 'connResid').r)}) but lowers it in the whole sample (${num(cv('age', 'connResid').r)})`,
        `Pick the top 20 edges inside each fold: r = ${num(cv('ageKids', 'conn', 'inside').r)}`,
        `all edges give r = ${num(cv('ageKids', 'conn', 'all', true).r)}, edges picked inside each fold r = ${num(cv('ageKids', 'conn', 'inside', true).r)}`,
        `edges picked on everyone before cross-validation give r = ${num(cv('ageKids', 'conn', 'outside', true).r)}`,
        `with 20 training children the median r is ${num(c20.med)} (range ${num(c20.lo)} to ${num(c20.hi)} over 20 random splits)`,
        `with 100, the median is ${num(c100.med)} but the ${c100.nTest} remaining test children give anything from ${num(c100.lo)} to ${num(c100.hi)}`,
        `Raise λ to 100 and the prediction collapses (r = ${num(cv('ageKids', 'conn', 'all', false, 100).r)})`,
        `at 1000 r is negative (${num(cv('ageKids', 'conn', 'all', false, 1000).r)})`,
      );
    },
    60_000,
  );
});

describe('connectivity/dynamic-fc', () => {
  // DynamicFcDemo (prepareSteps and wholeBrainSteps replicated): standardized cleaned series, 19 multivariate
  // phase-randomized surrogates (seeds 1–19); the share of the 780 edges whose windowed SD exceeds every surrogate's,
  // the mean windowed SD in data and surrogates, and r between windowed FD and the mean windowed correlation.
  const page = 'connectivity/dynamic-fc';
  const title = 'Windowed correlations against a stationary null';
  const WHO = { low: 'sub-pixar129', moderate: 'sub-pixar047', high: 'sub-pixar012' };
  const prepCache = new Map<string, { x: Float64Array[]; surr: Float64Array[][] }>();
  const prep = (who: keyof typeof WHO, model: RealModel) => {
    const key = `${who}|${model}`;
    if (!prepCache.has(key)) {
      const s = realGroup().subjects.find((v) => v.id === WHO[who])!;
      const x = standardizeSeries(realClean(s, model));
      prepCache.set(key, { x, surr: Array.from({ length: 19 }, (_, k) => phaseRandomize(x, k + 1)) });
    }
    return prepCache.get(key)!;
  };
  const wholeBrain = (who: keyof typeof WHO, model: RealModel, win: number, withNull = true) => {
    const g = realGroup();
    const p = prep(who, model);
    const fd = g.subjects.find((v) => v.id === WHO[who])!.fd;
    const real = windowedSd(p.x, g.edges, win);
    const nullMax = real.map(() => -Infinity);
    let nullSum = 0;
    if (withNull)
      for (const y of p.surr)
        windowedSd(y, g.edges, win).forEach((v, e) => {
          nullMax[e] = Math.max(nullMax[e], v);
          nullSum += v;
        });
    const meanR = new Array(p.x[0].length - win + 1).fill(0);
    for (const e of g.edges) slidingCorr(p.x[e.i], p.x[e.j], win).forEach((v, w) => (meanR[w] += v / g.edges.length));
    return {
      exceed: share(real.filter((v, e) => v > nullMax[e]).length / real.length),
      sdReal: real.reduce((a, b) => a + b, 0) / real.length,
      sdNull: nullSum / (real.length * p.surr.length),
      fdCoupling: pearson(slidingMean(fd, win), meanR),
    };
  };
  /** How many of the 19 surrogates the visual pair's windowed SD exceeds. */
  const visualRank = (model: RealModel) => {
    const p = prep('moderate', model);
    const sdR = sd(slidingCorr(p.x[33], p.x[39], 30));
    return p.surr.filter((y) => sd(slidingCorr(y[33], y[39], 30)) < sdR).length;
  };

  it(
    title,
    () => {
      const low = wholeBrain('low', '24P+2P', 30);
      const high = wholeBrain('high', '24P+2P', 30);
      const highDrift60 = wholeBrain('high', 'drift', 60, false);
      expectInCaption(
        page,
        title,
        `with 30-volume windows, ${low.exceed} of edges vary more than every surrogate`,
        `the mean SD over windows is ${num(low.sdReal)} in both data and surrogates`,
        `The moderate-motion child is close to chance (${wholeBrain('moderate', '24P+2P', 30).exceed})`,
        `the high-motion child is not (${high.exceed}, with the mean windowed correlation following windowed FD, r = ${num(high.fdCoupling)})`,
        `the moderate-motion child jumps to ${wholeBrain('moderate', 'drift', 30).exceed} of edges`,
        `(r = ${num(wholeBrain('high', 'drift', 30, false).fdCoupling)} at 30 volumes, ${num(highDrift60.fdCoupling)} at 60)`,
        `(${num(wholeBrain('low', '24P+2P', 15, false).sdReal)}, ${num(low.sdReal)} and ${num(wholeBrain('low', '24P+2P', 60, false).sdReal)} in the adult at 15, 30 and 60 volumes)`,
      );
      expect(num(low.sdNull)).toBe(num(low.sdReal));
      expect(visualRank('24P+2P')).toBe(19); // "varies more than all 19 surrogates after denoising"
      expect(visualRank('drift')).toBeLessThan(19); // "but not before"
    },
    60_000,
  );
});

/* ---------------------------------------------------------------- slices: ICA and parcellations */

// useSlices: prepareSlices of the three runs (adult, child moderate, child high) for a cleaning model and, for the
// parcellation demos, grey matter only.
const sliceCache = new Map<string, SliceData>();
const slices = (clean: SliceClean, tissue?: 1): SliceData => {
  const key = `${clean}|${tissue ?? 0}`;
  if (!sliceCache.has(key))
    sliceCache.set(
      key,
      prepareSlices(
        RUN_IDS.map(({ value }) => realRuns()[value]),
        clean,
        tissue,
      ),
    );
  return sliceCache.get(key)!;
};

describe('connectivity/ica-networks', () => {
  // IcaNetworksDemo: slices optionally smoothed (6 mm), concatenated in time, FastICA (spatialIcaSteps, 200 iterations)
  // with seed `seed`; component features; dual regression of each run and the spatial r of its maps with the group maps
  // (median = sorted[floor(n / 2)]). "Run again" matches the maps of seed 2 to those of seed 1.
  const page = 'connectivity/ica-networks';
  const title = 'Group ICA on three real runs';
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const icaCache = new Map<string, { d: SliceData; ica: IcaResult; fd: number[] }>();
  const runIca = (clean: SliceClean, fwhm: 0 | 6, k: number, seed = 1) => {
    const key = `${clean}|${fwhm}|${k}|${seed}`;
    if (!icaCache.has(key)) {
      const raw = slices(clean);
      const d = fwhm ? smoothSlices(raw, 6) : raw;
      const ica = runSync(spatialIcaSteps(concatRuns(d.series), k, seed, 200));
      icaCache.set(key, { d, ica, fd: ica.maps.map((m, c) => componentFeatures(m, ica.timecourses[c], d).fdCorr) });
    }
    return icaCache.get(key)!;
  };
  const motion = (fd: number[]) => fd.filter((r) => r > 0.35); // the 'motion' label of componentFeatures

  it(
    title,
    () => {
      const def = runIca('24P+2P', 6, 10);
      const dualMed = def.d.series.map((s) => num(median(matchMaps(def.ica.maps, dualRegression(s, def.ica.maps).maps).r)));
      const drift = motion(runIca('drift', 6, 10).fd);
      const raw = motion(runIca('drift', 0, 10).fd);
      const stab = matchMaps(runIca('24P+2P', 6, 10, 2).ica.maps, def.ica.maps).r.map(Math.abs);
      expectInCaption(
        page,
        title,
        `concatenated in time (${def.d.series.length * def.d.series[0][0].length} volumes`,
        `PCA keeps ${share(def.ica.pcaRetained)} of the variance and no component follows framewise displacement (|r| ≤ ${num(Math.max(...def.fd))})`,
        `median r of ${dualMed[0]} (adult), ${dualMed[1]} (child, moderate motion) and ${dualMed[2]} (child, high motion)`,
        `two of the ten components follow FD (r ${num(Math.min(...drift))} and ${num(Math.max(...drift))})`,
        `without smoothing, three do (up to ${num(Math.max(...raw))})`,
        `PCA keeps ${share(runIca('24P+2P', 6, 20).ica.pcaRetained)} of the variance`,
        `a median |r| of ${num(median(stab))} to the previous components, but the least stable component matches at only ${num(Math.min(...stab))}`,
      );
      expect(motion(def.fd).length).toBe(0);
      expect(drift.length).toBe(2);
      expect(raw.length).toBe(3);
    },
    120_000,
  );
});

describe('connectivity/parcellations', () => {
  // ParcellationDemo: its exported scoreOne / nullOne on the grey-matter slices (24P + WM/CSF), each run split in halves;
  // the curve averages the three people for k = 10, 20, 40, 80. Defaults: Ward, 40 parcels, the adult, test on the
  // second half.
  const page = 'connectivity/parcellations';
  const title = 'Parcellating real scans';
  const KS = [10, 20, 40, 80];
  const curve = (test: ParcTest, method: ParcMethod | 'null', ks = KS) => {
    const d = slices('24P+2P', 1);
    const halves = d.series.map(splitHalf);
    return ks.map((k) =>
      [0, 1, 2].reduce(
        (a, p) => a + (method === 'null' ? nullOne(d, halves, k, p, test).mean : scoreOne(d, halves, method, k, p, test).testH) / 3,
        0,
      ),
    );
  };
  it(
    title,
    () => {
      const d = slices('24P+2P', 1);
      const halves = d.series.map(splitHalf);
      const s = scoreOne(d, halves, 'ward', 40, 0, 'half');
      const nul = nullOne(d, halves, 40, 0, 'half');
      const ward = curve('half', 'ward');
      const km = curve('half', 'kmeans');
      const nh = curve('half', 'null');
      const kmScores = KS.flatMap((k) => [0, 1, 2].map((p) => scoreOne(d, halves, 'kmeans', k, p, 'half')));
      const f3 = (v: number) => v.toFixed(3);
      // Testing on the other two people is the slowest part: only 40 parcels are checked.
      const [oKm] = curve('others', 'kmeans', [40]);
      const [oNul] = curve('others', 'null', [40]);
      expectInCaption(
        page,
        title,
        `One slice of grey matter (${d.pixels.length} voxels)`,
        `homogeneity is ${num(s.fitH)} on the fitting data and ${f3(s.testH)} on held-out data, against ${f3(nul.mean)} ± ${f3(nul.sd)}`,
        `a gain of +${f3(s.testH - nul.mean)}`,
        `adjusted Rand index of ${num(s.ari)}`,
        `(the null rises from ${f3(nh[0])} at 10 parcels to ${f3(nh[3])} at 80)`,
        `(${f3(km[0])}, against ${f3(ward[0])} for Ward)`,
        `the two meet at 40 (${f3(km[2])} and ${f3(ward[2])}) and Ward is ahead at 80 (${f3(ward[3])} against ${f3(km[3])})`,
        `(${num(Math.min(...kmScores.map((x) => x.spread)), 0)} to ${num(Math.max(...kmScores.map((x) => x.spread)), 0)} mm from their centres)`,
        `(adjusted Rand ${num(Math.min(...kmScores.map((x) => x.ari)))} to ${num(Math.max(...kmScores.map((x) => x.ari)))})`,
        `(${f3(oKm)} against ${f3(oNul)} at 40 parcels)`,
        `(${f3(curve('others', 'ward', [40])[0])} and ${f3(curve('others', 'geometric', [40])[0])})`,
      );
      expect(Math.round(s.spread)).toBe(9); // "parcels are about 9 mm across"
      expect(km[0]).toBeGreaterThan(Math.max(ward[0], curve('half', 'geometric')[0])); // k-means most homogeneous at 10
      expect(oKm).toBeLessThan(oNul); // below the null
    },
    120_000,
  );
});

describe('connectivity/compare-parcellations', () => {
  // ParcellationArenaDemo (arenaSteps replicated): for each person, geometric parcels (seed 1), Ward and k-means on the first
  // half, a group Ward atlas on the other two people's runs; scored on the second half and averaged over the three people.
  const page = 'connectivity/compare-parcellations';
  const title = 'Four parcellations, scored on held-out data';
  type ArenaId = 'geometric' | 'ward' | 'kmeans' | 'group';
  const IDS: ArenaId[] = ['geometric', 'ward', 'kmeans', 'group'];
  const arena = (k: number) => {
    const d = slices('24P+2P', 1);
    const halves = d.series.map(splitHalf);
    const acc = Object.fromEntries(IDS.map((id) => [id, { testH: 0, ari: 0, spread: 0, betweenR: 0, clustering: 0 }])) as Record<
      ArenaId,
      { testH: number; ari: number; spread: number; betweenR: number; clustering: number }
    >;
    let nul = 0;
    const groupLabs: Labels[] = [];
    const geo = geometricParcels(d.pixels, d.nx, k, 1);
    for (let p = 0; p < 3; p++) {
      const [first, second] = halves[p];
      const labs: Record<ArenaId, Labels> = {
        geometric: geo,
        ward: wardParcels(first, d.pixels, d.nx, k),
        kmeans: kmeansParcels(first, k, 1),
        group: wardParcels(concatRuns([0, 1, 2].filter((q) => q !== p).map((q) => d.series[q])), d.pixels, d.nx, k),
      };
      groupLabs.push(labs.group);
      for (const id of IDS) {
        const a = acc[id];
        a.testH += homogeneity(second, labs[id]) / 3;
        a.spread += parcelSpread(labs[id], d.pixels, d.nx) / 3;
        a.betweenR += meanBetweenR(second, labs[id]) / 3;
        const ps = parcelSeries(second, labs[id]);
        a.clustering += clusteringAtDensity(corrMatrix(ps), ps.length, 0.2) / 3;
      }
      acc.ward.ari += adjustedRand(labs.ward, wardParcels(second, d.pixels, d.nx, k)) / 3;
      acc.kmeans.ari += adjustedRand(labs.kmeans, kmeansParcels(second, k, 1)) / 3;
      nul += geometricNull(second, d.pixels, d.nx, k, 20).mean / 3;
    }
    acc.group.ari =
      (adjustedRand(groupLabs[0], groupLabs[1]) + adjustedRand(groupLabs[0], groupLabs[2]) + adjustedRand(groupLabs[1], groupLabs[2])) / 3;
    return { ...acc, nul };
  };
  it(
    title,
    () => {
      const a = arena(40);
      const a20 = arena(20);
      const a80 = arena(80);
      const f3 = (v: number) => v.toFixed(3);
      expectInCaption(
        page,
        title,
        `individual k-means ${f3(a.kmeans.testH)} and individual Ward ${f3(a.ward.testH)}`,
        `geometric parcels with other random starts (${f3(a.nul)})`,
        `gains nothing over that null (${f3(a.group.testH)}), no more than the geometric atlas (${f3(a.geometric.testH)})`,
        `(mean r ${num(a.kmeans.betweenR)} and ${num(a.ward.betweenR)}, against ${num(a.geometric.betweenR)} for the geometric and group parcels)`,
        `k-means parcels are scattered (${num(a.kmeans.spread, 0)} mm from their centres)`,
        `(adjusted Rand ${num(a.kmeans.ari)}, against ${num(a.ward.ari)} between the two halves for individual Ward and ${num(a.group.ari)} between the group atlases)`,
        `${num(a20.kmeans.clustering)} with k-means and ${num(a20.group.clustering)} with the group atlas`,
        `individual Ward pulls ahead (${f3(a80.ward.testH)}, a gain of +${f3(a80.ward.testH - a80.nul)}) of k-means (${f3(a80.kmeans.testH)})`,
      );
      expect(num(a.group.betweenR)).toBe(num(a.geometric.betweenR));
      // "both about 0.05 above" the null
      for (const id of ['kmeans', 'ward'] as const) expect(Math.abs(a[id].testH - a.nul - 0.05)).toBeLessThan(0.01);
    },
    120_000,
  );
});

describe('connectivity/dcm', () => {
  const page = 'connectivity/dcm';

  {
    // DcmAttentionDemo: the session shown is simulateSession(truth, noise, SESSION_SEED), fitted model by model with the
    // model without modulation first and warm starts (= runSession / fitModels); the tally adds tallyScore(truth, noise, k)
    // for k = 0 … N_SIM − 1 (= sessionTally). Defaults: true model forward, noise 0.25.
    const title = 'Which connection does attention modulate?';
    it(
      title,
      () => {
        const ix = (id: DcmModelId) => DCM_MODELS.findIndex((m) => m.id === id);
        const one = runSession({ truth: 'fwd', noise: 0.25, seed: SESSION_SEED });
        const fwd = one.fits[ix('fwd')];
        const k = fwd.params.findIndex((p) => p.key === 'ba21');
        expect(Math.max(...one.F)).toBe(one.F[ix('fwd')]);
        const T = (truth: DcmModelId, noise: number) => sessionTally(truth, noise, DCM_N_SIM);
        const P = (k: number) => pct(k, DCM_N_SIM);
        const base = T('fwd', 0.25);
        const bwd = T('bwd', 0.25);
        const gate = T('gate', 0.25);
        const both = T('both', 0.25);
        const mid = T('fwd', 0.5);
        const high = T('fwd', 1);
        const noisy = runSession({ truth: 'fwd', noise: 1, seed: SESSION_SEED });
        const best = noisy.F.indexOf(Math.max(...noisy.F));
        expect(DCM_MODELS[best].id).toBe('none'); // "the model without modulation has the highest evidence"
        expect(both.wins).toBe(0); // "never wins"
        expect(DCM_N_SIM).toBe(20);
        expectInCaption(
          page,
          title,
          `the true forward model (posterior probability ${num(one.post[ix('fwd')])})`,
          `fits it worse by ${num(one.F[ix('fwd')] - one.F[ix('bwd')], 1)} in log evidence`,
          `attention is ${num(fwd.theta[k])} ± ${num(fwd.sd[k])} (true value ${num(TRUE_ATT.fwd.ba21)})`,
          `Over ${DCM_N_SIM} simulated sessions the true model always has the highest evidence (${P(base.wins)}, mean posterior probability ${num(base.sumPost / base.n)})`,
          `comes in only ${P(base.routeStrong)}`,
          `${P(bwd.routeStrong)} of sessions give strong evidence for its route`,
          `true model best in ${P(gate.wins)}, mean log Bayes factor for its route ${num(gate.sumRouteLogBF / gate.n, 1)}`,
          `never wins (${P(both.wins)})`,
          `still wins in ${P(mid.wins)} of sessions, with strong evidence for its route in ${P(mid.routeStrong)}`,
          `At 1 it wins in ${P(high.wins)}`,
          `highest evidence (posterior probability ${num(noisy.post[best])})`,
        );
        expect(base.wins).toBe(DCM_N_SIM); // "always"
      },
      120_000,
    );
  }

  {
    // DcmRealDemo: the real V1, V5 and SPC series (src/data/dcm-attention.json) rescaled by realAttentionData, the five
    // models fitted by fitReal (model without modulation first, warm starts); each model space compares its own models.
    const title = 'Five models fitted to the real data';
    it(
      title,
      () => {
        const order = ['none', ...DCM_MODELS.map((m) => m.id).filter((id) => id !== 'none')];
        const fit = (id: DcmModelId) => fitReal(order.indexOf(id));
        const F = (id: DcmModelId) => fit(id).F;
        const par = (id: DcmModelId, key: string) => {
          const f = fit(id);
          const k = f.params.findIndex((p) => p.key === key);
          return `${num(f.theta[k])} ± ${num(f.sd[k])}`;
        };
        const space = (id: string) => {
          const ms = REAL_SPACES.find((s) => s.id === id)!.models;
          const Fs = ms.map(F);
          const best = Fs.indexOf(Math.max(...Fs));
          return { winner: ms[best], post: posteriorProbs(Fs)[best], margin: Fs[best] - Math.max(...Fs.filter((_, k) => k !== best)) };
        };
        const s1 = space('bwd');
        const s2 = space('fb');
        const s3 = space('gate');
        const s4 = space('all');
        expect([s1.winner, s2.winner, s3.winner, s4.winner]).toEqual(['bwd', 'fwd', 'fwd', 'both']);
        const Y = realAttentionData(dcmReal.y).map(removeConfounds);
        const r2 = (r: number) => DCM_MODELS.map((m) => Math.round(100 * rSquared(Y[r], fit(m.id).fit[r])));
        const range = (r: number) => `${Math.min(...r2(r))}–${Math.max(...r2(r))} %`;
        expect(F('gate')).toBeLessThan(F('fwd'));
        expectInCaption(
          page,
          title,
          `(posterior probability ${num(s1.post)}, log Bayes factor ${num(s1.margin, 1)})`,
          `beats the backward one by ${num(s2.margin, 1)} in log evidence, a Bayes factor of about ${(Math.round(Math.exp(s2.margin) / 100) * 100).toLocaleString('en-US')}`,
          `increasing V1 → V5 by ${par('fwd', 'ba21')}`,
          `the gating model is ${num(F('fwd') - F('gate'), 1)} worse`,
          `its gating effect is negative (${par('gate', 'd21')})`,
          `wins by ${num(s4.margin, 1)}`,
          `(${par('both', 'ba21')} on V1 → V5, ${par('both', 'ba23')} on SPC → V5)`,
          `posterior correlation of ${num(posteriorCorr(fit('both'), 'ba21', 'ba23'))}`,
          `${range(0)} of the variance of V1, ${range(1)} of V5 and ${range(2)} of SPC`,
        );
        // Haemodynamics estimated (fitReal(i, 'estimated')).
        const efit = (id: DcmModelId) => fitReal(order.indexOf(id), 'estimated');
        const eF = (id: DcmModelId) => efit(id).F;
        const epar = (id: DcmModelId, key: string) => {
          const f = efit(id);
          const k = f.params.findIndex((p) => p.key === key);
          return { v: f.theta[k], text: `${num(f.theta[k])} ± ${num(f.sd[k])}` };
        };
        const transitV1 = DCM_MODELS.map((m) => SPM_HEMO.tau * Math.exp(epar(m.id, 'tt1').v));
        const eBest = Math.max(...DCM_MODELS.map((m) => eF(m.id)));
        expect(eF('both')).toBe(eBest);
        expect(Math.max(eF('fwd'), eF('bwd'), eF('none'), eF('gate'))).toBe(eF('fwd'));
        expectInCaption(
          page,
          title,
          `V1's transit time shortens from 2 s to ${num(Math.min(...transitV1))}–${num(Math.max(...transitV1))} s, depending on the model`,
          `(log Bayes factor ${num(eF('bwd') - eF('none'), 1)})`,
          `forward beats backward by ${num(eF('fwd') - eF('bwd'), 1)}`,
          `gating still loses to forward (by ${num(eF('fwd') - eF('gate'), 1)}) with a negative effect (${epar('gate', 'd21').text})`,
          `still wins (by ${num(eF('both') - eF('fwd'), 1)})`,
        );
        // Fitted with SPM12: the precomputed results (src/data/dcm-attention-spm12.json) through viewsOfSpm.
        const spm = viewsOfSpm(dcmSpm12 as unknown as Spm12Results);
        const sv = (id: DcmModelId) => spm.find((v) => v.model === id)!;
        const sF = (id: DcmModelId) => sv(id).F;
        const satt = (id: DcmModelId, key: string) => {
          const p = sv(id).attention.find((q) => q.key === key)!;
          return `${num(p.value)} ± ${num(p.sd)}`;
        };
        const spaceWinner = (id: string) => {
          const ms = REAL_SPACES.find((s) => s.id === id)!.models;
          return ms.reduce((a, b) => (sF(b) > sF(a) ? b : a));
        };
        expect(['bwd', 'fb', 'gate', 'all'].map(spaceWinner)).toEqual(['none', 'none', 'gate', 'both']);
        expectInCaption(
          page,
          title,
          `the model without modulation beats backward (by ${num(sF('none') - sF('bwd'), 1)}) and forward (by ${num(sF('none') - sF('fwd'), 1)})`,
          `the gating model the winner (by ${num(sF('gate') - sF('none'), 1)})`,
          `has not moved from its prior (${satt('gate', 'd21')})`,
          `wins (by ${num(sF('both') - sF('gate'), 1)}), with effects of ${satt('both', 'ba21')} and ${satt('both', 'ba23')} and a posterior correlation of ${num(sv('both').corr!)}`,
        );
        // The same SPM12 numbers in the classic result box ("Re-analysed on this page").
        const mdx = readFileSync(new URL('../../../../content/topics/connectivity/dcm.mdx', import.meta.url), 'utf8').replace(/\s+/g, ' ');
        for (const f of [
          `forward modulation beats backward (by ${num(sF('fwd') - sF('bwd'), 1)} in log evidence)`,
          `the highest evidence (${num(sF('gate') - sF('none'), 1)} above the next)`,
          `stays at its prior (${satt('gate', 'd21')})`,
          `that model wins (by ${num(sF('both') - sF('gate'), 1)})`,
          `(posterior correlation ${num(sv('both').corr!)})`,
        ])
          expect(mdx).toContain(f);
        expect(sF('none')).toBeGreaterThan(Math.max(sF('fwd'), sF('bwd'))); // "the model without any attentional modulation beats both"
        // The restarts quoted in the text: gains and losses relative to SPM's default start.
        const st = (id: DcmModelId) => (dcmSpm12 as unknown as Spm12Results).models[id].Fstarts as number[];
        expect(Math.round(st('bwd')[1] - st('bwd')[0])).toBe(248);
        expect(Math.round(st('fwd')[0] - st('fwd')[1])).toBe(9);
        expect(Math.round(st('both')[0] - st('both')[1])).toBe(18);
        // SPM12's fits, in the page's units, explain the data about as well as this page's.
        for (const id of ['none', 'both'] as DcmModelId[])
          for (let r = 0; r < 3; r++) expect(Math.abs(rSquared(Y[r], sv(id).fit[r]) - rSquared(Y[r], fit(id).fit[r]))).toBeLessThan(0.1);
      },
      120_000,
    );
  }

  {
    // DcmGroupBmsDemo: participants groupMember(k, n, nFwd, noise, outlier) for k = 0 … n − 1, plus k = n for the extra
    // participant; ffxBms and rfxBms of their log evidences (forward, backward). Defaults: 16 participants, 75 % forward,
    // noise 0.5, no extra participant.
    const title = 'From single subjects to a group';
    it(
      title,
      () => {
        const group = (n: number, share: number, outlier: boolean) => {
          const nFwd = Math.round(share * n);
          const subs = Array.from({ length: n + (outlier ? 1 : 0) }, (_, k) => groupMember(k, n, nFwd, 0.5, outlier));
          const lme = subs.map((s) => s.F);
          return { subs, nFwd, ffx: ffxBms(lme), rfx: rfxBms(lme) };
        };
        const g = group(16, 0.75, false);
        const lbf = g.subs.map((s) => s.F[0] - s.F[1]);
        const o = group(16, 0.75, true);
        const half = group(16, 0.5, false);
        const all = group(16, 1, false);
        expectInCaption(
          page,
          title,
          `${g.nFwd} of them with the forward model`,
          `${lbf.filter((v) => v > 0).length} of 16 favour forward, only one by more than 3`,
          `group log Bayes factor of ${num(g.ffx.sumF[0] - g.ffx.sumF[1], 1)} for forward`,
          `expected frequency of ${num(g.rfx.r[0])} and an exceedance probability of ${num(g.rfx.xp[0], 3)} (protected ${num(g.rfx.pxp[0], 3)}, with a Bayesian omnibus risk of ${num(g.rfx.bor, 3)})`,
          `its log Bayes factor of ${num(o.subs[16].F[0] - o.subs[16].F[1], 1)} outweighs`,
          `(group log Bayes factor ${num(o.ffx.sumF[0] - o.ffx.sumF[1], 1)})`,
          `(expected frequency ${num(o.rfx.r[0])}, exceedance probability ${num(o.rfx.xp[0], 3)})`,
          `expected frequency of ${num(half.rfx.r[0])} and an exceedance probability of ${num(half.rfx.xp[0], 3)}`,
          `(posterior probability of forward ${num(half.ffx.post[0], 3)})`,
          `the omnibus risk falls to ${num(all.rfx.bor, 3)}`,
        );
        expect(lbf.filter((v) => Math.abs(v) > 3).length).toBe(1);
        expect(o.ffx.sumF[0]).toBeLessThan(o.ffx.sumF[1]); // fixed effects favour backward with the extra participant
        expect(o.rfx.r[0]).toBeGreaterThan(0.5); // random effects still favour forward
      },
      120_000,
    );
  }
});
