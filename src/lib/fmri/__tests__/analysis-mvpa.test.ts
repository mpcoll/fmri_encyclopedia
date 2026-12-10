import { describe, expect, it } from 'vitest';
import {
  CLASSIFIERS,
  binomialThreshold,
  crossValidate,
  foldsFor,
  ledoitWolf,
  scoreTrials,
  simulatePatterns,
  simulateTrials,
} from '../analysis-mvpa';

describe('single-trial estimators', () => {
  it('recover the true trial responses without noise at a long SOA', () => {
    const sim = simulateTrials({ soa: 12, noise: 0, trialVar: 1, nRuns: 2, trialsPerRun: 10, nVox: 5 });
    for (const m of ['lsa', 'lss', 'lss2', 'ridge'] as const) expect(scoreTrials(sim, m).r).toBeGreaterThan(0.97);
    expect(scoreTrials(sim, 'lsa').rmse).toBeLessThan(1e-6);
  });

  it('LSA estimates of neighbouring trials are anticorrelated in a rapid design', () => {
    const sim = simulateTrials({ soa: 2, jitter: 1, noise: 1, trialVar: 0.5 });
    expect(scoreTrials(sim, 'lsa').neighbour).toBeLessThan(-0.5);
    expect(scoreTrials(sim, 'lss').neighbour).toBeGreaterThan(0);
  });
});

describe('classifiers and cross-validation', () => {
  it('every classifier decodes a strong distributed pattern', () => {
    const data = simulatePatterns({ signal: 'distributed', strength: 1, nVox: 50 });
    for (const c of CLASSIFIERS) expect(crossValidate(data, c.id, 'run').accuracy).toBeGreaterThan(0.9);
  });

  it('stays near chance without signal under leave-one-run-out', () => {
    let s = 0;
    for (let seed = 1; seed <= 10; seed++) s += crossValidate(simulatePatterns({ signal: 'none', seed }), 'lda', 'run').accuracy;
    expect(Math.abs(s / 10 - 0.5)).toBeLessThan(0.08);
  });

  it('selecting voxels on all the data inflates accuracy on pure noise', () => {
    let leaky = 0;
    let clean = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const d = simulatePatterns({ signal: 'none', nVox: 400, seed });
      leaky += crossValidate(d, 'correlation', 'run', { select: { k: 20, where: 'all' } }).accuracy;
      clean += crossValidate(d, 'correlation', 'run', { select: { k: 20, where: 'train' } }).accuracy;
    }
    expect(leaky / 6).toBeGreaterThan(0.65);
    expect(clean / 6).toBeLessThan(0.6);
  });

  it('builds folds by run and computes the binomial threshold', () => {
    const d = simulatePatterns({ nRuns: 4, trialsPerRun: 6 });
    expect(foldsFor(d, 'run')).toEqual(d.run);
    expect(new Set(foldsFor(d, 'kfold')).size).toBe(4);
    expect(binomialThreshold(80)).toBe(48);
  });

  it('Ledoit-Wolf shrinkage lies between 0 and 1', () => {
    const d = simulatePatterns({ nVox: 60, signal: 'none' });
    const lam = ledoitWolf(d.X);
    expect(lam).toBeGreaterThan(0);
    expect(lam).toBeLessThanOrEqual(1);
  });
});
