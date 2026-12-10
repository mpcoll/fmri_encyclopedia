/**
 * Experimental design families and their efficiency, for the design demos.
 * Detection power: efficiency of a contrast on canonical-HRF regressors.
 * Estimation efficiency: efficiency of a finite impulse response (FIR) model of the response
 * to condition A, with the stimulus discretized into scan-sized bins (Liu et al., 2001).
 */
import { constant, cosineDrift, efficiency, efficiencyMany, eventOnsets, regressor, type Column, type JitterKind } from './glm';
import type { StimEvent } from './hrf';

export interface Ev extends StimEvent {
  cond: number;
}

export type DesignSpec =
  /** Blocks of brief trials (every trialSoa seconds), alternating with rest; two conditions alternate. */
  | { kind: 'block'; blockLen: number; restLen: number; nCond: 1 | 2; trialSoa?: number; eventDur?: number }
  | { kind: 'event'; meanSoa: number; minSoa: number; jitter: JitterKind; nullFrac: number; nCond: 1 | 2; eventDur?: number };

/** Events of a design lasting `duration` seconds. Conditions are numbered from 0; null events are dropped. */
export function makeEvents(spec: DesignSpec, duration: number, rand: () => number, start = 0): Ev[] {
  if (spec.kind === 'block') {
    const out: Ev[] = [];
    const period = spec.nCond === 2 ? 2 * (spec.blockLen + spec.restLen) : spec.blockLen + spec.restLen;
    for (let t = start; t < duration; t += period) {
      const soa = spec.trialSoa ?? 2;
      const fill = (b: number, cond: number) => {
        for (let u = b; u < Math.min(duration, b + spec.blockLen - 1e-9); u += soa) out.push({ onset: u, duration: spec.eventDur ?? 1, cond });
      };
      fill(t, 0);
      if (spec.nCond === 2) fill(t + spec.blockLen + spec.restLen, 1);
    }
    return out;
  }
  const on = eventOnsets({ duration, meanSoa: spec.meanSoa, minSoa: spec.minSoa, jitter: spec.jitter, start, rand });
  const out: Ev[] = [];
  // Conditions in balanced, shuffled order; a fraction of slots become null events (no stimulus).
  const nCond = spec.nCond;
  const labels = on.map((_, i) => i);
  for (let i = labels.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [labels[i], labels[j]] = [labels[j], labels[i]];
  }
  const nNull = Math.round(spec.nullFrac * on.length);
  on.forEach((o, i) => {
    const rank = labels[i];
    if (rank < nNull) return;
    out.push({ onset: o, duration: spec.eventDur ?? 1, cond: rank % nCond });
  });
  return out;
}

/** Fraction of each scan interval [iTR, (i+1)TR) covered by events of condition `cond`. */
export function stimulusBins(events: Ev[], cond: number, tr: number, nScans: number): Column {
  const s = new Float64Array(nScans);
  for (const e of events) {
    if (e.cond !== cond) continue;
    const a = e.onset;
    const b = e.onset + Math.max(e.duration, 1e-3);
    for (let i = Math.floor(a / tr); i <= Math.min(nScans - 1, Math.floor((b - 1e-9) / tr)); i++) {
      const lo = Math.max(a, i * tr);
      const hi = Math.min(b, (i + 1) * tr);
      if (hi > lo) s[i] += e.duration < 1e-3 ? 1 : (hi - lo) / Math.min(tr, e.duration);
    }
  }
  return s;
}

function shifted(s: Column, d: number): Column {
  const c = new Float64Array(s.length);
  for (let i = d; i < s.length; i++) c[i] = s[i - d];
  return c;
}

export interface Scores {
  /** Detection efficiency of the contrast (A vs baseline, or A − B). */
  detection: number;
  /** Estimation efficiency of the FIR response to A. */
  estimation: number;
}

export function nuisance(nScans: number, tr: number, highPass = 1 / 128): Column[] {
  return [...cosineDrift(nScans, tr, highPass), constant(nScans)];
}

/** Detection and estimation efficiency of a set of events. */
export function scoreDesign(events: Ev[], nCond: number, contrast: 'a' | 'a-b', tr: number, nScans: number, firDelays = 12, highPass = 1 / 128): Scores {
  const nuis = nuisance(nScans, tr, highPass);
  const regs = Array.from({ length: nCond }, (_, c) => regressor(events.filter((e) => e.cond === c), tr, nScans));
  const cvec = [...regs.map((_, c) => (c === 0 ? 1 : contrast === 'a-b' && c === 1 ? -1 : 0)), ...nuis.map(() => 0)];
  const detection = efficiency([...regs, ...nuis], cvec);
  const fir: Column[] = [];
  for (let c = 0; c < nCond; c++) {
    const s = stimulusBins(events, c, tr, nScans);
    for (let d = 0; d < firDelays; d++) fir.push(shifted(s, d));
  }
  const p = fir.length + nuis.length;
  const cs = Array.from({ length: firDelays }, (_, d) => {
    const v = new Array(p).fill(0);
    v[d] = 1;
    if (contrast === 'a-b' && nCond === 2) v[firDelays + d] = -1;
    return v;
  });
  const estimation = efficiencyMany([...fir, ...nuis], cs);
  return { detection, estimation };
}
