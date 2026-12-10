/**
 * Block, slow and rapid event-related designs of equal length on the same simulated voxel:
 * detection power with a canonical-HRF GLM, and the response shape recovered by an FIR model.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider } from '../ui';
import { makeEvents, nuisance, stimulusBins, type DesignSpec, type Ev } from '../../../lib/fmri/designs';
import { ar1Noise, gram, invert, ols, regressor, rng, tStat, type Column } from '../../../lib/fmri/glm';
import { GLOVER_HRF, type HRFParams } from '../../../lib/fmri/hrf';

const TR = 2;
const DUR = 480;
const N = DUR / TR;
const N_SIM = 300;
const FIR = 10;
const RHO = 0.3;
const T_CRIT = 3.1; // ≈ one-sided p < 0.001

type Key = 'block' | 'slow' | 'rapid';
const KEYS: Key[] = ['block', 'slow', 'rapid'];
const NAMES: Record<Key, string> = { block: 'Block (16 s on/off)', slow: 'Slow event-related (12–20 s)', rapid: 'Rapid event-related (random)' };

function events(k: Key): Ev[] {
  const { rand } = rng(5);
  if (k === 'block') return makeEvents({ kind: 'block', blockLen: 16, restLen: 16, nCond: 1 }, DUR, rand, 8);
  if (k === 'slow') {
    const out: Ev[] = [];
    for (let t = 8; t < DUR - 20; t += 12 + 8 * rand()) out.push({ onset: Math.round(t), duration: 1, cond: 0 });
    return out;
  }
  const spec: DesignSpec = { kind: 'event', meanSoa: 2, minSoa: 2, jitter: 'fixed', nullFrac: 0.5, nCond: 1 };
  return makeEvents(spec, DUR, rand, 8);
}

type TrueHRF = 'canonical' | 'late' | 'wide';
const TRUE: Record<TrueHRF, HRFParams> = {
  canonical: GLOVER_HRF,
  late: { ...GLOVER_HRF, delay: 8, undershoot: 14 },
  wide: { ...GLOVER_HRF, dispersion: 1.4, uDispersion: 1.4 },
};

/** Prewhiten a series for AR(1) noise with known rho. */
function whiten(x: ArrayLike<number>): Float64Array {
  const out = new Float64Array(x.length);
  out[0] = Math.sqrt(1 - RHO * RHO) * x[0];
  for (let i = 1; i < x.length; i++) out[i] = x[i] - RHO * x[i - 1];
  return out;
}

function shifted(s: Column, d: number): Column {
  const c = new Float64Array(s.length);
  for (let i = d; i < s.length; i++) c[i] = s[i - d];
  return c;
}

export default function DesignArenaDemo() {
  const [truth, setTruth] = useState<TrueHRF>('canonical');
  const [amp, setAmp] = useState(1);
  const [noise, setNoise] = useState(0.25);

  const designs = useMemo(
    () =>
      KEYS.map((k) => {
        const ev = events(k);
        const nuis = nuisance(N, TR);
        const canon = [regressor(ev, TR, N), ...nuis].map(whiten);
        const s = stimulusBins(ev, 0, TR, N);
        const fir = [...Array.from({ length: FIR }, (_, d) => shifted(s, d)), ...nuis].map(whiten);
        return { k, ev, canon, canonInv: invert(gram(canon)), fir, firInv: invert(gram(fir)), nTrials: ev.length };
      }),
    [],
  );

  const results = useMemo(() => {
    const { randn } = rng(21);
    // True response to one trial, sampled at the FIR delays (for comparison with the FIR estimates).
    const one = regressor([{ onset: 0, duration: 1 }], TR, FIR, TRUE[truth]);
    const trueCurve = Array.from(one, (v) => amp * v);
    return designs.map((d) => {
      const signal = regressor(d.ev, TR, N, TRUE[truth]);
      const ts: number[] = [];
      const firSum = new Float64Array(FIR);
      const firSq = new Float64Array(FIR);
      for (let i = 0; i < N_SIM; i++) {
        const e = ar1Noise(N, RHO, noise, randn);
        const y = whiten(Array.from(signal, (v, j) => amp * v + e[j]));
        if (d.canonInv) ts.push(tStat(ols(d.canon, y, d.canonInv), [1, ...new Array(d.canon.length - 1).fill(0)]));
        if (d.firInv) {
          const b = ols(d.fir, y, d.firInv).beta;
          for (let j = 0; j < FIR; j++) {
            firSum[j] += b[j] / N_SIM;
            firSq[j] += (b[j] * b[j]) / N_SIM;
          }
        }
      }
      const meanT = ts.reduce((s, v) => s + v, 0) / ts.length;
      const power = ts.filter((v) => v > T_CRIT).length / ts.length;
      const sd = Array.from(firSq, (v, j) => Math.sqrt(Math.max(0, v - firSum[j] ** 2)));
      return { k: d.k, meanT, power, firMean: Array.from(firSum), sd, estimable: !!d.firInv, trueCurve, nTrials: d.nTrials };
    });
  }, [designs, truth, amp, noise]);

  const lag = Array.from({ length: FIR }, (_, i) => i * TR);
  const yMax = Math.max(...results.flatMap((r) => (r.estimable ? r.firMean.map((m, j) => m + r.sd[j]) : r.trueCurve))) * 1.1;
  const yMin = Math.min(0, ...results.flatMap((r) => (r.estimable ? r.firMean.map((m, j) => m - r.sd[j]) : [0]))) * 1.1;
  return (
    <div>
      <div className="demo-row three">
        {results.map((r) => (
          <div key={r.k}>
            <LinePlot
              title={NAMES[r.k]}
              x={lag}
              series={
                r.estimable
                  ? [
                      { y: r.trueCurve, color: 'var(--c-classic)', dashed: true },
                      { y: r.firMean.map((m, j) => m + r.sd[j]), color: 'var(--text-muted)', dashed: true },
                      { y: r.firMean.map((m, j) => m - r.sd[j]), color: 'var(--text-muted)', dashed: true },
                      { y: r.firMean, color: 'var(--accent)' },
                    ]
                  : [{ y: r.trueCurve, color: 'var(--c-classic)', dashed: true }]
              }
              xLabel="Time after trial (s)"
              yDomain={[yMin, yMax]}
              width={300}
              height={210}
            />
            <div className="demo-readout" style={{ flexDirection: 'column', gap: '0.1rem' }}>
              <span>
                {r.nTrials} trials · mean t <b>{r.meanT.toFixed(1)}</b>
              </span>
              <span>
                power (t &gt; {T_CRIT}) <b>{Math.round(100 * r.power)} %</b>
              </span>
              <span>{r.estimable ? 'shape recovered by FIR' : 'shape not estimable (periodic timing)'}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>true response to one trial</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>FIR estimate (mean over simulations)</span>
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>± 1 SD across simulations</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="True hemodynamic response"
          options={[
            { value: 'canonical', label: 'Canonical' },
            { value: 'late', label: 'Peaks 2 s later' },
            { value: 'wide', label: 'Wider' },
          ]}
          value={truth}
          onChange={setTruth}
        />
        <Slider label="Effect size (per trial)" min={0.2} max={2} step={0.1} value={amp} onChange={setAmp} />
        <Slider label="Noise SD" min={0.05} max={0.6} step={0.05} value={noise} onChange={setNoise} />
      </div>
      <p className="demo-note">
        Each design lasts 8 minutes (TR 2 s) and uses 1-s trials. The block design packs trials every 2 s into 16-s blocks; the rapid
        design places trials at random on a 2-s grid, half of the slots left empty. Detection uses a GLM with Nilearn's default (Glover)
        HRF, a 128 s high-pass filter and AR(1) prewhitening with the true autocorrelation; {N_SIM} simulated runs per design.
      </p>
    </div>
  );
}
