/**
 * Caption tests, analysis section: each demo's key caption numbers recomputed with the same library calls,
 * seeds and settings as the component (see helpers.ts for the approach). Where a computation lives only inside
 * the component, the few lines are replicated here and marked as such.
 *
 * Not covered (captions without computed numbers): the three decision guides ("Which classifier and scheme?",
 * "Which HRF model?", "Which single-trial estimator?"), encoding-models, functional-alignment, naturalistic and rsa.
 */
import { describe, expect, it } from 'vitest';
import { arPlusWhite, contrast, fContrast, meanSd, nullFalsePositives, orthogonalize, vif } from '../../analysis-glm';
import {
  adaptedResponse,
  canonical,
  centre,
  estimate,
  hrfArena,
  hrfDesign,
  kernelRegressor,
  learningTask,
  prepareModels,
  rescorlaWagner,
  roiSimulation,
  truePeak,
  trueResponse,
  type AdaptModel,
} from '../../analysis-hrf';
import {
  CLASSIFIERS,
  binomialThreshold,
  crossValidate,
  scoreTrials,
  simulatePatterns,
  simulateTrials,
  tunedAccuracy,
  type ClassifierName,
  type PatternData,
  type SignalKind,
  type TrialEstimator,
} from '../../analysis-mvpa';
import { SL_N, binomialThreshold as slBinomialThreshold, discOffsets, searchlight, searchlightScene } from '../../analysis-rep';
import { assignConditions, constant, corr, cosineDrift, eventOnsets, gram, invert, ols, regressor, rng, type Column } from '../../glm';
import { normCdf, tCdf } from '../../stats';
import { expectInCaption, num, pct } from './helpers';

/** Rounded percentage as the demos' readouts write it (Math.round(100 · x)), without the unit. */
const p100 = (x: number) => Math.round(100 * x);
/** Range of rounded percentages, as captions write it: "86–89 %". */
const range = (xs: number[]) => `${Math.min(...xs.map(p100))}–${Math.max(...xs.map(p100))} %`;

describe('analysis/adaptation', () => {
  // AdaptationDemo: defaults tuning 30°, strength 0.6, fatigue, no invariant neurons; release scaled between the
  // response to a repeat and to Δ = 180°; half release = first integer Δ (0…90) with release ≥ 0.5.
  const page = 'analysis/adaptation';
  const title = 'What release from adaptation says about tuning';
  const DELTAS = Array.from({ length: 91 }, (_, i) => i);
  const run = (model: AdaptModel, invariant = 0, strength = 0.6) => {
    const o = { tuning: 30, strength, model, invariant };
    const curve = DELTAS.map((d) => adaptedResponse(d, o));
    const r0 = curve[0];
    const rMax = adaptedResponse(180, o);
    return { half: curve.map((v) => (v - r0) / (rMax - r0 || 1)).findIndex((v) => v >= 0.5), rMax };
  };

  it(title, () => {
    const fat = run('fatigue');
    const spec = run('specific');
    const neuronHalf = 30 * Math.sqrt(2 * Math.log(2));
    expect(fat.half / neuronHalf).toBeCloseTo(Math.SQRT2, 1);
    expect(Math.round(fat.half / spec.half)).toBe(3);
    // The strength changes the depth of suppression, not the width of the release.
    expect(run('fatigue', 0, 0.9).half).toBe(fat.half);
    expectInCaption(
      page,
      title,
      `half release at about ${fat.half}° for neurons whose tuning falls to half at ${Math.round(neuronHalf)}°`,
      `half release falls to about ${spec.half}°`,
      // Half of the neurons invariant.
      `recovers only to ${pct(run('fatigue', 0.5).rMax)} under fatigue`,
    );
  });
});

describe('analysis/autocorrelation', () => {
  // AutocorrelationDemo: 200 scans, TR 2, cosine drifts (128 s) + constant; 600 null runs with rng(12) drawn anew
  // for each setting. taskRegressor is replicated from the component.
  const TR = 2;
  const N = 200;
  type Design = 'events' | 'b20' | 'b40' | 'b80';
  const taskRegressor = (d: Design) => {
    if (d === 'events') {
      const { rand } = rng(3);
      const on = eventOnsets({ duration: N * TR - 12, meanSoa: 6, minSoa: 3, jitter: 'uniform', start: 4, rand });
      return regressor(
        on.map((onset) => ({ onset, duration: 1 })),
        TR,
        N,
      );
    }
    const period = d === 'b20' ? 20 : d === 'b40' ? 40 : 80;
    const ev = [];
    for (let t = period / 2; t < N * TR; t += period) ev.push({ onset: t, duration: period / 2 });
    return regressor(ev, TR, N);
  };
  const nuis = [...cosineDrift(N, TR, 1 / 128), constant(N)];
  const fpr = (d: Design, rho: number, white = 0.3) =>
    nullFalsePositives(taskRegressor(d), nuis, { rho, white, nSim: 600, methods: ['ols', 'ar1fixed', 'ar1', 'ar5'], randn: rng(12).randn });
  const page = 'analysis/autocorrelation';
  const title = 'False positives under pure noise';

  it(title, () => {
    const def = fpr('b40', 0.7);
    const ev = fpr('events', 0.7);
    const b80 = fpr('b80', 0.7);
    const b80hi = fpr('b80', 0.9);
    const b80zero = fpr('b80', 0);
    for (const m of ['ols', 'ar1fixed', 'ar1', 'ar5'] as const) {
      expect(Math.abs(ev[m] - 0.05)).toBeLessThan(0.015);
      expect(b80[m]).toBeGreaterThan(def[m]);
      expect(b80hi[m]).toBeGreaterThan(b80[m]);
    }
    expectInCaption(
      page,
      title,
      `OLS calls ${pct(def.ols)} of runs significant`,
      `helps only partly (about ${pct(def.ar1fixed)})`,
      `down to ${range([def.ar1, def.ar5])}`,
      `OLS most (${pct(b80.ols)})`,
      `(OLS ${pct(b80hi.ols)} at 0.9)`,
      `close to 5 %, the fixed φ = 0.2 is conservative (${pct(b80zero.ar1fixed)})`,
      `overshoots (about ${pct(b80zero.ar5)})`,
    );
    expect(Math.abs(b80zero.ols - 0.05)).toBeLessThan(0.015);
    expect(Math.abs(b80zero.ar1 - 0.05)).toBeLessThan(0.015);
  });
});

describe('analysis/compare-classifiers', () => {
  // ClassifierArenaDemo: 10 participants (seeds 200 + i) and 10 null participants (seeds 400 + i), 8 runs × 8 trials,
  // trial autocorrelation 0.5, 5 informative voxels for 'sparse' (strength × 3); defaults: distributed, 0.3, 100 voxels.
  const arena = (o: {
    signal?: Exclude<SignalKind, 'none'>;
    noiseCorr?: number;
    scheme?: 'run' | 'kfold';
    order?: 'random' | 'blocked';
  }) => {
    const { signal = 'distributed', noiseCorr = 0, scheme = 'run', order = 'random' } = o;
    const strength = 0.3;
    const common = { nRuns: 8, trialsPerRun: 8, nVox: 100, noiseCorr, order, trialAutocorr: 0.5, nInformative: 5 };
    const sets = Array.from({ length: 10 }, (_, i) =>
      simulatePatterns({ ...common, signal, strength: signal === 'sparse' ? 3 * strength : strength, seed: 200 + i }),
    );
    const nulls = Array.from({ length: 10 }, (_, i) => simulatePatterns({ ...common, signal: 'none', seed: 400 + i }));
    const thr = binomialThreshold(64);
    const out = {} as Record<ClassifierName, { mean: number; sd: number; nullMean: number; nullSig: number }>;
    for (const c of CLASSIFIERS) {
      const a = sets.map((d) => crossValidate(d, c.id, scheme).accuracy);
      const nul = nulls.map((d) => crossValidate(d, c.id, scheme));
      const m = a.reduce((p, v) => p + v, 0) / a.length;
      const sd = Math.sqrt(a.reduce((p, v) => p + (v - m) ** 2, 0) / (a.length - 1));
      out[c.id] = {
        mean: m,
        sd,
        nullMean: nul.reduce((p, x) => p + x.accuracy, 0) / 10,
        nullSig: nul.filter((x) => x.correct >= thr).length / 10,
      };
    }
    return out;
  };
  const page = 'analysis/compare-classifiers';
  const title = 'Six classifiers, the same participants';

  it(
    title,
    () => {
      const def = arena({});
      const nc = arena({ noiseCorr: 0.5 });
      const sp = arena({ signal: 'sparse' });
      const mean = arena({ signal: 'mean' });
      const kb = arena({ scheme: 'kfold', order: 'blocked' });
      const kr = arena({ scheme: 'kfold' });
      const linear: ClassifierName[] = ['correlation', 'lda', 'svm', 'rbf'];
      const all = CLASSIFIERS.map((c) => c.id);
      const notCorr = all.filter((c) => c !== 'correlation');
      for (const c of linear) expect([4, 5]).toContain(Math.round(100 * def[c].sd));
      for (const c of all) expect(def[c].nullSig).toBeLessThanOrEqual(0.2);
      expect(Math.min(...all.map((c) => kb[c].nullSig))).toBeGreaterThanOrEqual(0.9);
      expect(Math.max(sp.correlation.mean, sp.lda.mean)).toBe(Math.max(...all.map((c) => sp[c].mean)));
      expectInCaption(
        page,
        title,
        `decode at ${range(linear.map((c) => def[c].mean))}, naive Bayes and k-nearest neighbours at ${pct(def.gnb.mean)}`,
        `rise to ${range(['correlation', 'lda', 'svm'].map((c) => nc[c as ClassifierName].mean))}`,
        `naive Bayes falls to ${pct(nc.gnb.mean)}`,
        `lead (${range([sp.correlation.mean, sp.lda.mean])})`,
        `at chance (${pct(mean.correlation.mean)}) while the others decode at ${range(notCorr.map((c) => mean[c].mean))}`,
        `pure noise at ${range(all.map((c) => kb[c].nullMean))}`,
        `below chance (${range(all.map((c) => kr[c].nullMean))})`,
      );
      expect(p100(def.knn.mean)).toBe(p100(def.gnb.mean));
    },
    60_000,
  );
});

describe('analysis/compare-hrf', () => {
  // HrfArenaDemo: hrfArena with defaults shift 0, width 1, latency SD 0.5 s, effect 0.6.
  const page = 'analysis/compare-hrf';
  const title = 'Five ways to model the HRF';
  const arena = (o: { shift?: number; shiftSd?: number; amp?: number }) =>
    Object.fromEntries(hrfArena({ shift: 0, width: 1, shiftSd: 0.5, amp: 0.6, ...o }).map((r) => [r.id, r]));

  it(title, () => {
    const def = arena({});
    const late = arena({ shift: 2 });
    const early = arena({ shift: -2 });
    const varied = arena({ shiftSd: 1.5 });
    const none = arena({ amp: 0 });
    const ids = ['canonical', 'td', 'tdBoost', 'tdd', 'fir'];
    // Every model within about 6 % of the true amplitude at the defaults.
    expect(Math.round(100 * Math.max(...ids.map((id) => Math.abs(def[id].bias - 1))))).toBeLessThanOrEqual(6);
    // A 2-s shift: canonical about 70 %; the derivative model helps late, hurts early; boosted over/undershoots.
    expect(Math.round(10 * late.canonical.bias)).toBe(7);
    expect(late.td.bias).toBeGreaterThan(late.canonical.bias);
    expect(early.td.bias).toBeLessThan(early.canonical.bias);
    expect(late.tdBoost.bias).toBeGreaterThan(1);
    expect(early.tdBoost.bias).toBeLessThan(1);
    for (const id of ['tdd', 'fir']) for (const r of [late, early]) expect(Math.abs(r[id].bias - 1)).toBeLessThan(0.06);
    // More latency variability: canonical group t falls, flexible models hold.
    expect(varied.canonical.groupT).toBeLessThan(0.8 * def.canonical.groupT);
    for (const id of ['tdd', 'fir']) expect(varied[id].groupT).toBeGreaterThan(0.95 * def[id].groupT);
    // No effect: canonical and derivative average zero, tdd and FIR are significant in every group.
    expect(Math.abs(none.canonical.bias)).toBeLessThan(0.02);
    expect(Math.abs(none.td.bias)).toBeLessThan(0.02);
    expect(none.tdd.groupPower).toBe(1);
    expect(none.fir.groupPower).toBe(1);
    expectInCaption(page, title, `most often: ${pct(def.canonical.power)}, against ${pct(def.fir.power)} for FIR`);
  });
});

describe('analysis/compare-single-trial', () => {
  // SingleTrialArenaDemo: seeds 11–13, jitter = SOA / 2, pattern 0.5; defaults SOA 3 s, variability 0.5, noise 0.8.
  const page = 'analysis/compare-single-trial';
  const title = 'Four estimators, one data set';
  const run = (soa = 3, trialVar = 0.5) => {
    const sims = [11, 12, 13].map((seed) => simulateTrials({ soa, jitter: soa / 2, trialVar, noise: 0.8, pattern: 0.5, seed }));
    const out = {} as Record<TrialEstimator, { r: number; nb: number; dec: number }>;
    for (const id of ['lsa', 'lss', 'lss2', 'ridge'] as TrialEstimator[]) {
      const s = sims.map((sim) => scoreTrials(sim, id));
      const m = (f: (x: (typeof s)[number]) => number) => s.reduce((a, x) => a + f(x), 0) / s.length;
      out[id] = { r: m((x) => x.r), nb: m((x) => x.neighbour), dec: m((x) => x.decoding) };
    }
    return out;
  };

  it(title, () => {
    const def = run();
    const fast = run(2);
    const varied = run(3, 2);
    expect(def.lsa.nb).toBeLessThan(0);
    expect(def.lss.nb).toBeGreaterThan(0);
    expect(def.lss2.dec).toBe(Math.max(def.lsa.dec, def.lss.dec, def.lss2.dec, def.ridge.dec));
    for (const id of ['lsa', 'lss', 'lss2', 'ridge'] as TrialEstimator[]) expect(varied[id].dec).toBeLessThan(def[id].dec);
    expectInCaption(
      page,
      title,
      `(r ≈ ${num(def.lss.r)}–${num(def.lss2.r)}, against ${num(def.lsa.r)} for LSA)`,
      `decodes best (${pct(def.lss2.dec)}, against ${pct(def.lss.dec)} for LSS)`,
      `drops to about ${num(fast.lsa.r)} and its decoding to about ${pct(fast.lsa.dec)}`,
      `still decodes at about ${pct(fast.lss2.dec)}`,
      `(r ≈ ${num(varied.lsa.r)}–${num(varied.ridge.r)}, against ${num(varied.lss.r)} for LSS)`,
    );
  });
});

describe('analysis/contrasts', () => {
  it('One voxel, six contrasts', () => {
    // ContrastsDemo (design and noise replicated from the component): 240 scans, TR 2, onsets rng(31), noise
    // AR(0.5) + white from rng(83), noise level 0.5; true effects 1.0, 0.5, 0.4.
    const TR = 2;
    const N = 240;
    const { rand } = rng(31);
    const on = eventOnsets({ duration: N * TR - 20, meanSoa: 7, minSoa: 4, jitter: 'uniform', start: 6, rand });
    const cond = assignConditions(on.length, 3, rand);
    const reg = [0, 1, 2].map((c) =>
      regressor(
        on.filter((_, i) => cond[i] === c).map((onset) => ({ onset, duration: 2 })),
        TR,
        N,
      ),
    );
    const e = arPlusWhite(N, 0.5, 0.8, 0.6, rng(83).randn);
    const X = [...reg, ...cosineDrift(N, TR, 1 / 128), constant(N)];
    const pad = (c: number[]) => [...c, ...Array(X.length - c.length).fill(0)];
    const analyse = (b: number[]) => {
      const fit = ols(
        X,
        Float64Array.from({ length: N }, (_, i) => 100 + b[0] * reg[0][i] + b[1] * reg[1][i] + b[2] * reg[2][i] + 0.5 * e[i]),
      );
      const t = (c: number[]) => {
        const r = contrast(fit, pad(c));
        return { t: r.t, p: 1 - tCdf(r.t, fit.df) };
      };
      return {
        base: t([1, 0, 0]),
        diffs: [t([1, -1, 0]), t([1, -0.5, -0.5]), t([1, 0, -1])],
        fAny: fContrast(
          fit,
          [
            [1, -1, 0],
            [0, 1, -1],
          ].map(pad),
        ),
        fAll: fContrast(
          fit,
          [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
          ].map(pad),
        ),
      };
    };
    const def = analyse([1, 0.5, 0.4]);
    const equal = analyse([0.5, 0.5, 0.5]);
    // 'about 4': the three difference contrasts give t = 3.7, 4.6 and 4.1.
    for (const d of def.diffs) {
      expect(Math.abs(d.t - 4)).toBeLessThan(0.75);
      expect(d.p).toBeLessThan(0.05);
    }
    expect(def.fAny.p).toBeLessThan(0.05);
    expect(def.fAll.F).toBeGreaterThan(def.fAny.F);
    for (const d of equal.diffs) expect(d.p).toBeGreaterThan(0.05);
    expect(equal.fAny.p).toBeGreaterThan(0.05);
    expect(equal.base.p).toBeLessThan(0.05);
    expect(equal.fAll.p).toBeLessThan(0.05);
    expectInCaption(
      'analysis/contrasts',
      'One voxel, six contrasts',
      `largest t (about ${Math.round(def.base.t)})`,
      `significant (t about 4)`,
    );
  });

  it('Conjunction: which null?', () => {
    // ConjunctionDemo (replicated from the component, which exports no helper): a 60 × 40 grid of z pairs from
    // rng(4242); thresholds by bisection on the normal CDF; global null u = Φ⁻¹(1 − √α), conjunction null Φ⁻¹(1 − α).
    const W = 60;
    const H = 40;
    const region = (x: number, y: number) => {
      if (!(y >= 8 && y < 32)) return 'none';
      if (x >= 4 && x < 20) return 'A';
      if (x >= 22 && x < 38) return 'both';
      if (x >= 40 && x < 56) return 'B';
      return 'none';
    };
    const normQuantile = (p: number) => {
      let lo = -10;
      let hi = 10;
      for (let i = 0; i < 80; i++) {
        const m = (lo + hi) / 2;
        if (normCdf(m) < p) lo = m;
        else hi = m;
      }
      return (lo + hi) / 2;
    };
    const { randn } = rng(4242);
    const z = Array.from({ length: W * H }, () => [randn(), randn()]);
    const run = (effect: number, a: number) => {
      const uCN = normQuantile(1 - a);
      const uGN = normQuantile(1 - Math.sqrt(a));
      const count: Record<string, number[]> = { A: [0, 0, 0], B: [0, 0, 0], both: [0, 0, 0], none: [0, 0, 0] };
      for (let i = 0; i < W * H; i++) {
        const r = region(i % W, Math.floor(i / W));
        const m = Math.min(z[i][0] + (r === 'A' || r === 'both' ? effect : 0), z[i][1] + (r === 'B' || r === 'both' ? effect : 0));
        count[r][0]++;
        if (m > uGN) count[r][1]++;
        if (m > uCN) count[r][2]++;
      }
      const single = (k: number) => (count.A[k] + count.B[k]) / (count.A[0] + count.B[0]);
      return { uCN, uGN, gn: single(1), cn: single(2), bothGn: count.both[1] / count.both[0], bothCn: count.both[2] / count.both[0] };
    };
    const def = run(4, 0.001);
    const lib = run(4, 0.05);
    const big = run(6, 0.001);
    expect(def.gn / 0.001).toBeGreaterThan(30);
    expect(Math.round(100 * big.bothGn)).toBe(100);
    expect(Math.round(100 * big.bothCn)).toBe(100);
    expect(run(3, 0.001).bothGn).toBeGreaterThan(run(3, 0.001).bothCn);
    expectInCaption(
      'analysis/contrasts',
      'Conjunction: which null?',
      `minimum statistic is about ${num(def.uGN)} instead of ${num(def.uCN)}`,
      `between ${Math.floor(100 * def.gn)} and ${Math.floor(100 * def.gn) + 1} % of the voxels`,
      `near ${num(100 * def.cn, 1)} %`,
    );
    expect(lib.gn).toBeGreaterThan(0.2);
    expect(lib.gn).toBeLessThan(0.25);
  });
});

describe('analysis/cross-validation', () => {
  // CrossValidationDemo: 30 data sets (seeds 100 + i), 8 runs × 10 trials, 200 voxels, trial autocorrelation 0.5;
  // accuracyFor replicated from the component; the readout's 'middle 95 %' of 30 values is their min and max.
  const KS = [10, 25, 50, 100, 200];
  type Scheme = 'loro' | 'kfold' | 'selAll' | 'selTrain' | 'tuneTest' | 'nested';
  const accuracyFor = (d: PatternData, s: Scheme) => {
    if (s === 'loro') return crossValidate(d, 'correlation', 'run').accuracy;
    if (s === 'kfold') return crossValidate(d, 'correlation', 'kfold').accuracy;
    if (s === 'selAll') return crossValidate(d, 'correlation', 'run', { select: { k: 25, where: 'all' } }).accuracy;
    if (s === 'selTrain') return crossValidate(d, 'correlation', 'run', { select: { k: 25, where: 'train' } }).accuracy;
    return tunedAccuracy(d, KS, s === 'tuneTest' ? 'test' : 'nested').accuracy;
  };
  const thr = binomialThreshold(80) / 80;
  const run = (effect: number, order: 'random' | 'blocked') => {
    const sets = Array.from({ length: 30 }, (_, i) =>
      simulatePatterns({
        nRuns: 8,
        trialsPerRun: 10,
        nVox: 200,
        signal: effect ? 'distributed' : 'none',
        strength: effect,
        order,
        trialAutocorr: 0.5,
        seed: 100 + i,
      }),
    );
    return (s: Scheme) => {
      const acc = sets.map((d) => accuracyFor(d, s));
      return { acc, mean: acc.reduce((a, b) => a + b, 0) / acc.length, sig: acc.filter((a) => a >= thr).length / acc.length };
    };
  };
  const page = 'analysis/cross-validation';
  const title = 'Six ways to estimate accuracy';

  it(
    title,
    () => {
      const nullR = run(0, 'random');
      const nullB = run(0, 'blocked');
      const eff = run(0.15, 'random');
      const loro = nullR('loro');
      const selAll = nullR('selAll');
      const nested = nullR('nested');
      expect(selAll.sig).toBe(1);
      expect(loro.sig).toBeLessThan(0.1);
      expect(Math.abs(nullR('selTrain').mean - 0.5)).toBeLessThan(0.03);
      expect(Math.abs(nested.mean - 0.5)).toBeLessThan(0.03);
      expect(Math.abs(nullB('loro').mean - 0.5)).toBeLessThan(0.03);
      const effLoro = eff('loro');
      expect(effLoro.sig).toBe(1);
      expect(eff('selTrain').mean).toBeLessThan(effLoro.mean);
      expectInCaption(
        page,
        title,
        `(mean ${pct(loro.mean)}, a few percent`,
        `range from about ${p100(Math.min(...loro.acc))} to ${pct(Math.max(...loro.acc))}`,
        `all the data first gives ${pct(selAll.mean)}`,
        `raises the mean to ${pct(nullR('tuneTest').mean)} and the false-positive rate to about ${pct(nullR('tuneTest').sig)}`,
        `below chance (${pct(nullR('kfold').mean)})`,
        `reaches ${pct(nullB('kfold').mean)} on pure noise`,
        `let about ${pct(nullB('loro').sig)} of null data sets pass`,
      );
    },
    60_000,
  );
});

describe('analysis/decoding', () => {
  // DecodingDemo, top panel (replicated from the component): 10 runs × 20 trials of two voxels from rng(21),
  // LDA leaving one run out; 'expected' accuracies from the Mahalanobis distance with the component's
  // Abramowitz–Stegun normal CDF. Bottom panel: simulatePatterns seeds 1–3, 8 runs, strength 0.25, LDA.
  const asNormCdf = (z: number) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989423 * Math.exp((-z * z) / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  };
  const tTest = (a: number[], b: number[]) => {
    const m = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
    const va = a.reduce((s, v) => s + (v - m(a)) ** 2, 0) / (a.length - 1);
    const vb = b.reduce((s, v) => s + (v - m(b)) ** 2, 0) / (b.length - 1);
    return (m(b) - m(a)) / Math.sqrt(va / a.length + vb / b.length);
  };
  const two = (rho: number, dir: 'opposite' | 'same', d = 0.6) => {
    const { randn } = rng(21);
    const X: number[][] = [];
    const y: number[] = [];
    const run: number[] = [];
    const delta = [d, dir === 'opposite' ? -d : d];
    for (let r = 0; r < 10; r++)
      for (let k = 0; k < 20; k++) {
        const c = k % 2;
        const g = randn();
        const e = [
          Math.sqrt(1 - Math.abs(rho)) * randn() + Math.sqrt(Math.abs(rho)) * g,
          Math.sqrt(1 - Math.abs(rho)) * randn() + Math.sign(rho) * Math.sqrt(Math.abs(rho)) * g,
        ];
        X.push(e.map((v, j) => v + (c ? 0.5 : -0.5) * delta[j]));
        y.push(c);
        run.push(r);
      }
    const data: PatternData = { X, y, run };
    const only = (j: number): PatternData => ({ ...data, X: X.map((x) => [x[j]]) });
    const acc = [
      crossValidate(only(0), 'lda', 'run').accuracy,
      crossValidate(only(1), 'lda', 'run').accuracy,
      crossValidate(data, 'lda', 'run').accuracy,
    ];
    const maha = Math.sqrt((delta[0] ** 2 + delta[1] ** 2 - 2 * rho * delta[0] * delta[1]) / (1 - rho * rho));
    const expected = [asNormCdf(Math.abs(delta[0]) / 2), asNormCdf(Math.abs(delta[1]) / 2), asNormCdf(maha / 2)];
    const roi = X.map((x) => (x[0] + x[1]) / 2);
    return {
      acc,
      expected,
      tRoi: tTest(
        roi.filter((_, i) => !y[i]),
        roi.filter((_, i) => y[i]),
      ),
    };
  };
  const VCOUNTS = [1, 2, 5, 10, 20, 50, 100, 200];
  const many = (nPer: number) => {
    const sets = [1, 2, 3].map((seed) =>
      simulatePatterns({ nRuns: 8, trialsPerRun: nPer, nVox: 200, signal: 'distributed', strength: 0.25, seed }),
    );
    const curve = VCOUNTS.map(
      (V) =>
        sets.reduce((a, ds) => a + crossValidate({ ...ds, X: ds.X.map((x) => x.slice(0, V)) }, 'lda', 'run').accuracy, 0) / sets.length,
    );
    const ds = sets[0];
    const roi = ds.X.map((x) => x.reduce((p, v) => p + v, 0) / x.length);
    return {
      curve,
      thr: binomialThreshold(8 * nPer) / (8 * nPer),
      tRoi: tTest(
        roi.filter((_, i) => !ds.y[i]),
        roi.filter((_, i) => ds.y[i]),
      ),
    };
  };
  const page = 'analysis/decoding';
  const title = 'Information in patterns';

  it(title, () => {
    const opp = two(0.8, 'opposite');
    const same = two(0.8, 'same');
    const indep = two(0, 'opposite');
    const m10 = many(10);
    const m16 = many(16);
    expect(Math.abs(opp.tRoi)).toBeLessThan(2);
    expect(Math.abs(m10.tRoi)).toBeLessThan(2);
    expect(m10.curve[VCOUNTS.indexOf(10)]).toBeLessThan(m10.thr);
    for (let i = 1; i < VCOUNTS.length; i++) expect(m16.curve[i]).toBeGreaterThan(m10.curve[i]);
    expectInCaption(
      page,
      title,
      `alone decodes at about ${p100((opp.acc[0] + opp.acc[1]) / 2)} %, both together at about ${pct(opp.acc[2])}`,
      `gains nothing (about ${pct(same.acc[2])})`,
      `clearly (t ≈ ${Math.round(same.tRoi)})`,
      `(expected ${pct(indep.expected[0])} alone, ${pct(indep.expected[2])} together)`,
      `Ten voxels decode at about ${pct(m10.curve[VCOUNTS.indexOf(10)])}`,
      `200 voxels reach about ${pct(m10.curve[VCOUNTS.length - 1])}`,
      `(200 voxels: ${pct(m16.curve[VCOUNTS.length - 1])})`,
    );
  });
});

describe('analysis/design-matrix', () => {
  // DesignMatrixDemo (trials() and the simulation replicated from the component): 24 cue–target trials from rng(7),
  // 300 runs with noise seeds 1000 + s, data generated with both betas = 1.
  const TR = 2;
  const N = 240;
  const N_TRIALS = 24;
  const trials = (cti: number, fix: 'none' | 'jitter' | 'catch') => {
    const { rand } = rng(7);
    const soa = (N * TR - 30) / N_TRIALS;
    const cue: number[] = [];
    const target: number[] = [];
    for (let k = 0; k < N_TRIALS; k++) {
      const t0 = 8 + k * soa + (rand() - 0.5) * 4;
      cue.push(t0);
      const isCatch = fix === 'catch' && k % 3 === 1;
      const d = fix === 'jitter' ? cti + 6 * rand() : cti;
      if (!isCatch) target.push(t0 + d);
    }
    return { cue, target };
  };
  const run = (cti: number, fix: 'none' | 'jitter' | 'catch' = 'none', orthTarget = false) => {
    const tri = trials(cti, fix);
    const cueR = regressor(
      tri.cue.map((onset) => ({ onset, duration: 0.5 })),
      TR,
      N,
    );
    const tgtR = regressor(
      tri.target.map((onset) => ({ onset, duration: 0.5 })),
      TR,
      N,
    );
    const nuis = [...cosineDrift(N, TR, 1 / 128), constant(N)];
    const signal = Float64Array.from(cueR, (v, i) => v + tgtR[i]);
    const X = [cueR, orthTarget ? orthogonalize(tgtR, [cueR, ...nuis]) : tgtR, ...nuis];
    const inv = invert(gram(X))!;
    const est: { x: number; y: number }[] = [];
    for (let s = 0; s < 300; s++) {
      const e = arPlusWhite(N, 0.6, 0.12, 0.1, rng(1000 + s).randn);
      const f = ols(
        X,
        Float64Array.from(signal, (v, i) => v + e[i]),
        inv,
      );
      est.push({ x: f.beta[0], y: f.beta[1] });
    }
    return {
      r: corr(cueR, tgtR),
      vif: vif([cueR, tgtR, ...nuis], 0),
      bx: meanSd(est.map((p) => p.x)),
      by: meanSd(est.map((p) => p.y)),
      rEst: corr(
        est.map((p) => p.x),
        est.map((p) => p.y),
      ),
    };
  };
  const page = 'analysis/design-matrix';
  const title = 'Cue, target and collinearity';

  it(title, () => {
    const def = run(1);
    const four = run(4);
    const orth = run(1, 'none', true);
    expect(Math.round(def.bx.sd / four.bx.sd)).toBe(2);
    expect(Math.round(def.by.sd / four.by.sd)).toBe(2);
    expect(run(8).r).toBeLessThan(0);
    expect(Math.abs(run(1, 'jitter').r)).toBeLessThan(0.1);
    expect(orth.by.mean).toBeCloseTo(def.by.mean, 10);
    expect(Math.round(orth.bx.mean)).toBe(2);
    const cat = run(1, 'catch');
    expect(cat.bx.sd).toBeLessThan(def.bx.sd);
    expect(cat.by.sd).toBeLessThan(def.by.sd);
    expectInCaption(
      page,
      title,
      `(correlation ${num(def.r)}, variance inflation factor ${num(def.vif, 1)})`,
      `(their correlation is ${num(def.rEst)})`,
      `the correlation drops to ${num(cat.r)}`,
    );
  });
});

describe('analysis/glm-intro', () => {
  it('Fitting one voxel', () => {
    // GlmIntroDemo (design and noise replicated from the component): seed 1, faces 1.2, houses 0.5, noise 0.6.
    // The caption has no numbers; this checks its one quantitative claim, that dropping the drift regressors makes
    // the residual SD and the standard errors grow by more than half.
    const TR = 2;
    const N = 200;
    const { rand } = rng(21);
    const onsets = eventOnsets({ duration: N * TR - 24, meanSoa: 10, minSoa: 6, jitter: 'uniform', start: 6, rand });
    const cond = assignConditions(onsets.length, 2, rand);
    const ev = (c: number) => onsets.filter((_, i) => cond[i] === c).map((onset) => ({ onset, duration: 4 }));
    const faces = regressor(ev(0), TR, N);
    const houses = regressor(ev(1), TR, N);
    const e = arPlusWhite(N, 0.7, 1, 0.6, rng(101).randn).map((v) => v / Math.sqrt(1.36));
    const slow = Float64Array.from({ length: N }, (_, i) => 1.4 * Math.sin((2 * Math.PI * i) / N + 0.5) + 0.9 * (i / N));
    const y = Float64Array.from({ length: N }, (_, i) => 100 + 1.2 * faces[i] + 0.5 * houses[i] + slow[i] + 0.6 * e[i]);
    const fitWith = (drift: boolean) => {
      const X: Column[] = [faces, houses, ...(drift ? cosineDrift(N, TR, 1 / 128) : []), constant(N)];
      const f = ols(X, y);
      const c = (j: number) =>
        contrast(
          f,
          X.map((_, k) => (k === j ? 1 : 0)),
        );
      return { sd: Math.sqrt(f.sigma2), se: [c(0).se, c(1).se], t: [c(0).t, c(1).t] };
    };
    const a = fitWith(true);
    const b = fitWith(false);
    expect(b.sd / a.sd).toBeGreaterThan(1.5);
    for (const j of [0, 1]) {
      expect(b.se[j] / a.se[j]).toBeGreaterThan(1.5);
      expect(b.t[j]).toBeLessThan(a.t[j]);
    }
  });
});

describe('analysis/hrf-modeling', () => {
  // HrfModelingDemo: default latency shift 1.5 s, width 1, noise-free data; 'captured' replicated from the component.
  const design = hrfDesign();
  const pms = prepareModels(design);
  const run = (shift: number, width = 1) => {
    const tp = truePeak(shift, width);
    const clean = kernelRegressor(design.events, design.tr, design.nScans, trueResponse(shift, width)).map((v) => v / tp.value);
    let m = 0;
    clean.forEach((v) => (m += v / clean.length));
    const ss = clean.reduce((a, v) => a + (v - m) ** 2, 0);
    return Object.fromEntries(
      ['canonical', 'td', 'tdd', 'fir'].map((id) => {
        const pm = pms.find((p) => p.model.id === id)!;
        const f = ols(pm.X, clean, pm.inv);
        return [id, { amp: estimate(pm, clean, design.tr).amplitude, captured: 1 - (f.sigma2 * f.df) / ss }];
      }),
    );
  };
  const page = 'analysis/hrf-modeling';
  const title = 'Fitting a delayed response with four models';

  it(title, () => {
    const def = run(1.5);
    expect(Math.round(3 * (1 - def.canonical.captured))).toBe(1);
    expect(def.td.amp).toBeGreaterThan(0.9);
    for (const shift of [-3, 3]) {
      const r = run(shift);
      expect(r.td.amp).toBeLessThan(0.75);
      expect(r.tdd.amp).toBeGreaterThan(0.85);
      expect(r.fir.amp).toBeGreaterThan(0.9);
    }
    const wide = run(1.5, 1.6);
    expect(wide.tdd.captured).toBeGreaterThan(wide.td.captured);
    expect(Math.max(wide.canonical.captured, wide.td.captured, wide.tdd.captured)).toBeLessThan(0.9);
    expectInCaption(page, title, `underestimates its amplitude (${pct(def.canonical.amp)})`);
  });
});

describe('analysis/model-based', () => {
  // ModelBasedDemo: learningTask(), Rescorla–Wagner with true learning rate 0.3, AMP 1.05; expectedT replicated
  // from the component (t of column j for noise-free data and unit noise).
  const ALPHAS = Array.from({ length: 39 }, (_, i) => 0.05 + i * 0.025);
  const expectedT = (X: Column[], y: ArrayLike<number>, j: number) => {
    const inv = invert(gram(X))!;
    const f = ols(X, y, inv);
    return f.beta[j] / Math.sqrt(inv[j][j]);
  };
  const task = learningTask();
  const reg = (onsets: number[], amps?: number[]) =>
    kernelRegressor(
      onsets.map((o, i) => ({ onset: o, duration: 1, amplitude: amps ? amps[i] : 1 })),
      task.tr,
      task.nScans,
      canonical,
    );
  const cue = reg(task.cue);
  const out = reg(task.outcome);
  const one = new Float64Array(task.nScans).fill(1);
  const run = (code: 'pe' | 'reward') => {
    const t = rescorlaWagner(task.reward, 0.3);
    const sig = code === 'pe' ? reg(task.outcome, t.pe) : reg(task.outcome, task.reward);
    const y = sig.map((v, i) => 1.05 * v + 0.3 * cue[i] + 0.3 * out[i]);
    const tCurve = ALPHAS.map((a) => expectedT([cue, out, reg(task.outcome, centre(rescorlaWagner(task.reward, a).pe)), one], y, 2));
    const X = [cue, out, reg(task.outcome, centre(task.reward)), reg(task.outcome, centre(t.V)), one];
    return {
      tCurve,
      best: ALPHAS[tCurve.reduce((k, v, i) => (v > tCurve[k] ? i : k), 0)],
      tReward: expectedT([cue, out, reg(task.outcome, centre(task.reward)), one], y, 2),
      decomp: { r: expectedT(X, y, 2), v: expectedT(X, y, 3) },
      corr: corr(centre(t.pe), centre(task.reward)),
    };
  };
  const page = 'analysis/model-based';
  const title = 'A prediction-error regressor and what it can and cannot tell';

  it(title, () => {
    const pe = run('pe');
    const rew = run('reward');
    expect(pe.best).toBeCloseTo(0.3, 10);
    expect(rew.best).toBe(ALPHAS[0]);
    expect(Math.min(...rew.tCurve)).toBeGreaterThan(3.5);
    expect(pe.tReward).toBeGreaterThan(3.5);
    expect(pe.decomp.r).toBeGreaterThan(3);
    expect(pe.decomp.v).toBeLessThan(-3);
    expect(rew.decomp.r).toBeGreaterThan(3);
    expect(Math.abs(rew.decomp.v)).toBeLessThan(1);
    // Learning rates 0.1 (index 2) to 0.8 (index 30).
    const span = pe.tCurve.slice(2, 31);
    expectInCaption(
      page,
      title,
      `(about ${num(Math.min(...span), 1)} to ${num(Math.max(...span), 1)})`,
      `correlate at about ${num(pe.corr, 1)}`,
    );
  });
});

describe('analysis/parametric-modulation', () => {
  // ParametricModDemo (trials and simulation replicated from the component): 48 trials from rng(17), 200 runs with
  // noise seeds 500 + s; mean t = mean β / mean SE. Defaults: main 1, difficulty effect 0, RT effect 2.
  const TR = 2;
  const N = 240;
  const N_TRIALS = 48;
  const { rand, randn } = rng(17);
  const onsets: number[] = [];
  let t = 6;
  for (let k = 0; k < N_TRIALS; k++) {
    onsets.push(t);
    t += 6 + rand() * 4;
  }
  const diff = onsets.map((_, k) => 1 + (k % 5));
  for (let i = diff.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [diff[i], diff[j]] = [diff[j], diff[i]];
  }
  const rt = diff.map((d) => 0.55 + 0.15 * d + 0.17 * randn());
  const nuis = [...cosineDrift(N, TR, 1 / 128), constant(N)];
  const md = diff.reduce((a, b) => a + b, 0) / N_TRIALS;
  const mr = rt.reduce((a, b) => a + b, 0) / N_TRIALS;
  const mk = (amp: (k: number) => number) =>
    regressor(
      onsets.map((onset, k) => ({ onset, duration: 1, amplitude: amp(k) })),
      TR,
      N,
    );
  const regs = { main: mk(() => 1), diffRaw: mk((k) => diff[k]), diffC: mk((k) => diff[k] - md), rtC: mk((k) => rt[k] - mr) };
  type Model = 'uncentered' | 'centered' | 'both' | 'serial';
  const fit = (model: Model, sDiff = 0, sRt = 2) => {
    const X =
      model === 'uncentered'
        ? [regs.main, regs.diffRaw]
        : model === 'centered'
          ? [regs.main, regs.diffC]
          : model === 'both'
            ? [regs.main, regs.diffC, regs.rtC]
            : [regs.main, regs.diffC, orthogonalize(regs.rtC, [regs.main, regs.diffC])];
    const signal = Float64Array.from(regs.main, (v, i) => v + sDiff * regs.diffC[i] + sRt * regs.rtC[i]);
    const full = [...X, ...nuis];
    const inv = invert(gram(full))!;
    const est: number[][] = X.map(() => []);
    const seSum = X.map(() => 0);
    for (let s = 0; s < 200; s++) {
      const e = arPlusWhite(N, 0.5, 0.25, 0.2, rng(500 + s).randn);
      const f = ols(
        full,
        Float64Array.from(signal, (v, i) => 100 + v + e[i]),
        inv,
      );
      X.forEach((_, j) => {
        est[j].push(f.beta[j]);
        seSum[j] +=
          contrast(
            f,
            full.map((__, k) => (k === j ? 1 : 0)),
          ).se / 200;
      });
    }
    return est.map((v, j) => ({ b: meanSd(v).mean, t: meanSd(v).mean / seSum[j] }));
  };
  const page = 'analysis/parametric-modulation';
  const title = 'Difficulty, reaction time and orthogonalization';

  it(title, () => {
    const raw = fit('uncentered');
    const cen = fit('centered');
    const both = fit('both');
    const ser = fit('serial');
    const jointD = fit('both', 0.5, 0);
    const cenD = fit('centered', 0.5, 0);
    expect(Math.round(cen[0].b)).toBe(1);
    expect(num(cen[1].b)).toBe(num(raw[1].b));
    expect(Math.round(cen[1].t)).toBe(4);
    expect(Math.round(both[2].b)).toBe(2);
    expect(Math.abs(both[1].b)).toBeLessThan(0.05);
    expect(ser[2].b).toBeCloseTo(both[2].b, 10);
    for (const m of ['uncentered', 'centered', 'both', 'serial'] as Model[]) expect(Math.abs(fit(m, 0.5, 0)[1].b - 0.5)).toBeLessThan(0.05);
    expectInCaption(
      page,
      title,
      `(correlation ${num(corr(diff, rt))} across trials)`,
      `correlate at ${num(corr(regs.main, regs.diffRaw))}`,
      `drops to about ${num(raw[0].b)}`,
      `at about ${num(cen[1].b)} with a mean t near 4`,
      `all the shared variance again (about ${num(ser[1].b)})`,
      `(mean t ${num(jointD[1].t, 1)} instead of ${num(cenD[1].t, 1)})`,
    );
  });
});

describe('analysis/roi-analysis', () => {
  it('Circular and independent ROIs', () => {
    // RoiDemo: roiSimulation with defaults (effect 0.3, 20 voxels in the functional ROIs).
    const res = (effect: number, topN = 20) => Object.fromEntries(roiSimulation({ effect, topN }).results.map((r) => [r.method, r]));
    const def = res(0.3);
    const nul = res(0);
    expect(Math.round((5 * def.anatomical.estimate) / 0.3)).toBe(1);
    expect(Math.round(4 * def.anatomical.significant)).toBe(1);
    expect(def.circular.significant).toBe(1);
    expect(nul.circular.significant).toBe(1);
    for (const m of ['anatomical', 'localizer']) expect(Math.abs(nul[m].significant - 0.05)).toBeLessThan(0.025);
    expect(Math.round(10 * nul.loso.significant)).toBe(1);
    const big = res(0.3, 80);
    expect(big.circular.estimate).toBeLessThan(def.circular.estimate);
    expect(big.circular.estimate).toBeGreaterThan(0.3);
    expectInCaption(
      'analysis/roi-analysis',
      'Circular and independent ROIs',
      `reports ${num(def.circular.estimate)} for a true effect of 0.3`,
      `still reports about ${num(nul.circular.estimate, 1)}`,
      `about ${pct(Math.round(10 * nul.loso.significant) / 10)} of null studies significant with 20 voxels`,
    );
  });

  it('Percent signal change depends on the scaling', () => {
    // RoiPscDemo (computation replicated from the component): noise-free signal, baseline 800, 1 % sustained activity.
    const TR = 2;
    const N = 150;
    const psc = (dur: number, soa: number) => {
      const s = Math.max(soa, dur + 1);
      const events = [];
      for (let t = 10; t < N * TR - 30; t += s) events.push({ onset: t, duration: dur });
      const x = regressor(events, TR, N);
      const iso = Math.max(...regressor([{ onset: 10, duration: dur }], TR, 40));
      const fit = ols(
        [x, constant(N)],
        Float64Array.from(x, (v) => 800 * (1 + v / 100)),
      );
      const [beta, base] = fit.beta;
      return { naive: (100 * beta) / base, byMax: (100 * beta * Math.max(...x)) / base, byIso: (100 * beta * iso) / base, trueIso: iso };
    };
    const ev = psc(1, 12);
    const block = psc(20, 12);
    const dense = psc(1, 4);
    for (const r of [ev, block, dense]) expect(r.byIso).toBeCloseTo(r.trueIso, 6);
    expectInCaption(
      'analysis/roi-analysis',
      'Percent signal change depends on the scaling',
      `baseline says ${num(ev.naive, 0)} %, while the response to one event is ${num(ev.trueIso)} %`,
      `it says ${num(block.naive, 0)} % while the block response peaks at ${num(block.trueIso, 1)} %`,
      `(${num(dense.byMax)} % with an event every 4 s)`,
    );
  });
});

describe('analysis/searchlight', () => {
  // SearchlightDemo: searchlightScene(), 6 runs, defaults radius 2, 4 trials, no smoothing; the assignment of
  // significant centres to the nearest informative region is replicated from the component.
  const N = SL_N;
  const scene = searchlightScene();
  const info = scene.regions.flatMap((g) => g.cells.map((c) => ({ c, key: g.key })));
  const run = (radius: number, trials = 4) => {
    const res = searchlight(scene.diff, { radius, trials, runs: 6, noiseSmooth: 0 });
    const thr = slBinomialThreshold(res.nTest, 0.5, 0.001) / res.nTest;
    const sig = Array.from(res.acc, (a) => a >= thr);
    const counts: Record<string, number> = { fine: 0, single: 0, broad: 0, uniform: 0, none: 0 };
    sig.forEach((s, i) => {
      if (!s) return;
      const x = i % N;
      const y = Math.floor(i / N);
      let best = Infinity;
      let key = 'none';
      for (const p of info) {
        const d = Math.hypot((p.c % N) - x, Math.floor(p.c / N) - y);
        if (d < best) {
          best = d;
          key = p.key;
        }
      }
      counts[best <= radius + 1 ? key : 'none']++;
    });
    return { counts, broadHit: scene.regions.find((g) => g.key === 'broad')!.cells.filter((c) => sig[c]).length };
  };
  // Pure-noise false-positive rate of the binomial threshold, over 20 noise seeds (the caption's parenthesis).
  const nullRate = (radius: number, trials: number) => {
    let k = 0;
    for (let seed = 11; seed < 31; seed++) {
      const res = searchlight(new Float64Array(N * N), { radius, trials, runs: 6, seed });
      const thr = slBinomialThreshold(res.nTest, 0.5, 0.001) / res.nTest;
      k += Array.from(res.acc).filter((a) => a >= thr).length;
    }
    return k / (20 * N * N);
  };
  const page = 'analysis/searchlight';
  const title = 'One map, four kinds of information';

  it(
    title,
    () => {
      const r = [1, 2, 3].map((radius) => run(radius));
      r.forEach((x, i) => expect(x.counts.single).toBe(discOffsets(i + 1).length));
      expect(r[1].counts.fine).toBeGreaterThan(16);
      expect(r[2].counts.fine).toBeGreaterThan(16);
      expect(r[1].counts.uniform).toBeGreaterThan(0);
      const many = run(2, 10);
      expect(many.counts.none).toBeGreaterThan(0);
      for (const radius of [1, 2, 3]) {
        const ratio = nullRate(radius, 10) / 0.001;
        expect(ratio).toBeGreaterThanOrEqual(2);
        expect(ratio).toBeLessThanOrEqual(4);
      }
      expectInCaption(
        page,
        title,
        `(${[1, 2, 3]
          .map((k) => discOffsets(k).length)
          .join(', ')
          .replace(/, (\d+)$/, ' or $1')} for radii 1–3)`,
        `(${r[0].broadHit} of 100 voxels at radius 1, ${r[2].broadHit} at radius 3)`,
      );
    },
    60_000,
  );
});

describe('analysis/single-trial', () => {
  // SingleTrialDemo: seeds 3–5, jitter = SOA / 2, pattern 0.5; defaults SOA 3 s, variability 0.5, noise 0.8.
  const run = (soa = 3, trialVar = 0.5, noise = 0.8) => {
    const sims = [3, 4, 5].map((seed) => simulateTrials({ soa, jitter: soa / 2, trialVar, noise, pattern: 0.5, seed }));
    const out = {} as Record<TrialEstimator, { r: number; nb: number }>;
    for (const id of ['lsa', 'lss', 'ridge'] as TrialEstimator[]) {
      const s = sims.map((sim) => scoreTrials(sim, id));
      out[id] = { r: s.reduce((a, x) => a + x.r, 0) / 3, nb: s.reduce((a, x) => a + x.neighbour, 0) / 3 };
    }
    return { ...out, coll: sims.reduce((a, s) => a + s.neighbourCollinearity, 0) / 3 };
  };
  const page = 'analysis/single-trial';
  const title = 'Single-trial estimates in a rapid design';
  const signed = (x: number) => (x > 0 ? `+${num(x)}` : num(x));

  it(title, () => {
    const def = run();
    const fast = run(2);
    expect(fast.lss.r).toBeGreaterThan(fast.lsa.r);
    for (const alt of [run(3, 2), run(3, 0.5, 0.3)]) expect(alt.lsa.r).toBeGreaterThan(alt.lss.r);
    expectInCaption(
      page,
      title,
      `correlate at about ${num(def.coll)}`,
      `(r ≈ ${num(def.lsa.r)}) and the errors of neighbouring trials are anticorrelated (about ${num(def.lsa.nb)})`,
      `more closely (r ≈ ${num(def.lss.r)}) but its neighbouring errors are positively correlated (about ${signed(def.lss.nb)})`,
      `(r ≈ ${num(def.ridge.r)}, neighbouring errors about ${num(def.ridge.nb)})`,
      `LSA collapses (r ≈ ${num(fast.lsa.r)})`,
    );
  });
});
