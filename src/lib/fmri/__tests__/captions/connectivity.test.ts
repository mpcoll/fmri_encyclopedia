/**
 * Caption tests, connectivity section: each demo's key caption numbers recomputed with the same library calls,
 * seeds and settings as the component (see helpers.ts for the approach).
 */
import { describe, it } from 'vitest';
import { makeDeconvolver, ppiTest, scenarioDesign, simulateCoupling, type DesignKind, type PpiMethod } from '../../conn-task';
import { expectInCaption, num, pct } from './helpers';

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

  it(title, () => {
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
  }, 120_000);
});
