/**
 * Power, replication and the winner's curse by subsampling real maps: treat the full ds000228 sample as the
 * population, draw pairs of disjoint samples of n participants (discovery and replication), test every vertex in
 * each, and compare with the full-sample effect sizes. Two effects: a within-person map contrast (strong effects)
 * and the correlation of intersubject correlation with age in children (a brain–behaviour-style association).
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider } from '../ui';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { Progress, Scatter, useSteps, type Steps } from '../connectivity/NetParts';
import { useSurfaceMaps, VaLoading, Legend, pct, f2 } from './VaParts';
import { rng } from '../../../lib/fmri/glm';
import { tQuantile } from '../../../lib/fmri/stats';
import { rowsWhere, type SurfData } from '../../../lib/fmri/realsurface';
import { centreRows, criticalR, median, oneSampleD, sample, vertexCorr } from '../../../lib/fmri/group-validity';

type Mode = 'contrast' | 'age';
type Thr = 'p05' | 'p001' | 'bonf';
const REPS = 100;
const CURVE_REPS = 40;
const MODES: Record<Mode, { label: string; unit: string; nMin: number; nMax: number; bins: [number, number][]; grid: number[] }> = {
  contrast: {
    label: 'Seed map contrast (one-sample)',
    unit: 'd',
    nMin: 10,
    nMax: 75,
    bins: [
      [0.2, 0.35],
      [0.45, 0.6],
      [0.75, 0.9],
    ],
    grid: [10, 15, 20, 30, 40, 50, 60, 75],
  },
  age: {
    label: 'ISC × age in children (correlation)',
    unit: 'r',
    nMin: 16,
    nMax: 60,
    bins: [
      [0.1, 0.2],
      [0.2, 0.3],
      [0.35, 0.5],
    ],
    grid: [16, 20, 25, 30, 40, 50, 60],
  },
};
const BIN_COLORS = ['var(--c-math)', 'var(--c-decide)', 'var(--accent)'];

interface Setup {
  pool: number[];
  /** Participants × vertices data the test runs on, and the score for correlations. */
  Y: Float32Array;
  x: number[];
  /** Full-pool effect size per vertex. */
  ref: Float64Array;
}

function setupFor(s: SurfData, seed: Float32Array, isc: Float32Array, mode: Mode): Setup {
  if (mode === 'contrast') {
    const pool = s.meta.participants.map((_, i) => i);
    const Y = centreRows(seed, s.nV);
    return { pool, Y, x: [], ref: oneSampleD(Y, s.nV, pool).d };
  }
  const pool = rowsWhere(s, (p) => p.group === 'child');
  const x = s.meta.participants.map((p) => p.age);
  return {
    pool,
    Y: isc,
    x,
    ref: vertexCorr(
      isc,
      s.nV,
      pool,
      pool.map((i) => x[i]),
    ),
  };
}

/** Effect estimate and significance at every vertex for one sample. */
function testSample(st: Setup, nV: number, rows: number[], mode: Mode, alpha: number): { est: Float64Array; sig: Int8Array } {
  const n = rows.length;
  const sig = new Int8Array(nV);
  if (mode === 'contrast') {
    const { d, t } = oneSampleD(st.Y, nV, rows);
    const tc = tQuantile(1 - alpha / 2, n - 1);
    for (let v = 0; v < nV; v++) sig[v] = t[v] > tc ? 1 : t[v] < -tc ? -1 : 0;
    return { est: d, sig };
  }
  const r = vertexCorr(
    st.Y,
    nV,
    rows,
    rows.map((i) => st.x[i]),
  );
  const rc = criticalR(n, alpha);
  for (let v = 0; v < nV; v++) sig[v] = r[v] > rc ? 1 : r[v] < -rc ? -1 : 0;
  return { est: r, sig };
}

const alphaOf = (thr: Thr, nV: number) => (thr === 'p05' ? 0.05 : thr === 'p001' ? 0.001 : 0.05 / nV);

interface Result {
  power: Float64Array;
  binPower: number[];
  replication: number;
  inflation: number;
  nSigMedian: number;
  example: { ref: number[]; est: number[]; sig: boolean[] };
}

function runSteps(st: Setup, nV: number, mode: Mode, thr: Thr, n: number, bins: [number, number][]): Steps<Result> {
  return (function* () {
    const { rand } = rng(77 + n);
    const alpha = alphaOf(thr, nV);
    const count = new Float64Array(nV);
    let repNum = 0,
      repDen = 0;
    const ratios: number[] = [];
    const nSig: number[] = [];
    let example: Result['example'] = { ref: [], est: [], sig: [] };
    for (let k = 0; k < REPS; k++) {
      const both = sample(st.pool, 2 * n, rand);
      const D = testSample(st, nV, both.slice(0, n), mode, alpha);
      const R = testSample(st, nV, both.slice(n), mode, alpha);
      let sEst = 0,
        sRef = 0,
        ns = 0;
      for (let v = 0; v < nV; v++) {
        if (!D.sig[v]) continue;
        count[v]++;
        ns++;
        repDen++;
        if (R.sig[v] === D.sig[v]) repNum++;
        sEst += Math.abs(D.est[v]);
        sRef += D.sig[v] * st.ref[v];
      }
      nSig.push(ns);
      if (ns) ratios.push(sEst / Math.max(sRef, 1e-9));
      if (k === 0) {
        example = { ref: [], est: [], sig: [] };
        for (let v = 0; v < nV; v += 3) {
          example.ref.push(st.ref[v]);
          example.est.push(D.est[v]);
          example.sig.push(D.sig[v] !== 0);
        }
      }
      if (k % 10 === 9) yield (k + 1) / REPS;
    }
    const power = count.map((c) => c / REPS);
    const binPower = bins.map(([lo, hi]) => {
      let s = 0,
        m = 0;
      for (let v = 0; v < nV; v++)
        if (Math.abs(st.ref[v]) >= lo && Math.abs(st.ref[v]) < hi) {
          s += power[v];
          m++;
        }
      return m ? s / m : NaN;
    });
    return {
      power,
      binPower,
      replication: repDen ? repNum / repDen : NaN,
      inflation: ratios.length ? median(ratios) : NaN,
      nSigMedian: median(nSig),
      example,
    };
  })();
}

function curveSteps(st: Setup, nV: number, mode: Mode, thr: Thr): Steps<{ n: number[]; bins: number[][]; repl: number[] }> {
  return (function* () {
    const { grid, bins } = MODES[mode];
    const alpha = alphaOf(thr, nV);
    const out = { n: [] as number[], bins: bins.map(() => [] as number[]), repl: [] as number[] };
    const members = bins.map(([lo, hi]) => {
      const m: number[] = [];
      for (let v = 0; v < nV; v++) if (Math.abs(st.ref[v]) >= lo && Math.abs(st.ref[v]) < hi) m.push(v);
      return m;
    });
    for (const [g, n] of grid.entries()) {
      const { rand } = rng(500 + n);
      const hits = bins.map(() => 0);
      let rn = 0,
        rd = 0;
      for (let k = 0; k < CURVE_REPS; k++) {
        const both = sample(st.pool, 2 * n, rand);
        const D = testSample(st, nV, both.slice(0, n), mode, alpha);
        const R = testSample(st, nV, both.slice(n), mode, alpha);
        members.forEach((m, b) => m.forEach((v) => (hits[b] += D.sig[v] !== 0 ? 1 : 0)));
        for (let v = 0; v < nV; v++)
          if (D.sig[v]) {
            rd++;
            if (R.sig[v] === D.sig[v]) rn++;
          }
      }
      out.n.push(n);
      members.forEach((m, b) => out.bins[b].push(m.length ? hits[b] / (m.length * CURVE_REPS) : NaN));
      out.repl.push(rd ? rn / rd : NaN);
      yield (g + 1) / grid.length;
    }
    return out;
  })();
}

export default function VaPowerDemo() {
  const { s, maps, error } = useSurfaceMaps(['seed', 'isc']);
  const [mode, setMode] = useState<Mode>('contrast');
  const [thr, setThr] = useState<Thr>('p001');
  const [nByMode, setNByMode] = useState<Record<Mode, number>>({ contrast: 20, age: 30 });
  const n = nByMode[mode];
  const M = MODES[mode];
  const st = useMemo(() => (s && maps ? setupFor(s, maps.seed, maps.isc, mode) : null), [s, maps, mode]);
  const res = useSteps(st && s ? `va-power|${mode}|${thr}|${n}` : null, () => runSteps(st!, s!.nV, mode, thr, n, M.bins));
  const curve = useSteps(st && s ? `va-curve|${mode}|${thr}` : null, () => curveSteps(st!, s!.nV, mode, thr));

  if (!s || !maps || !st) return <VaLoading error={error} />;
  const r = res.value;
  const binLabel = (b: [number, number]) => `|${M.unit}| ${b[0]}–${b[1]}`;
  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Effect"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'contrast', label: MODES.contrast.label },
            { value: 'age', label: MODES.age.label },
          ]}
        />
        <Segmented
          label="Threshold per vertex"
          value={thr}
          onChange={setThr}
          options={[
            { value: 'p05', label: 'p < 0.05' },
            { value: 'p001', label: 'p < 0.001' },
            { value: 'bonf', label: 'Bonferroni' },
          ]}
        />
        <Slider
          label={mode === 'contrast' ? 'Participants per sample' : 'Children per sample'}
          value={n}
          min={M.nMin}
          max={M.nMax}
          step={1}
          onChange={(v) => setNByMode({ ...nByMode, [mode]: v })}
        />
      </div>
      {!r ? (
        <Progress progress={res.progress} what={`Testing ${REPS} pairs of samples:`} />
      ) : (
        <>
          <div className="demo-row" style={{ marginTop: '0.6rem' }}>
            <div>
              <SurfaceView
                mesh={s.mesh}
                values={r.power}
                scale="positive"
                threshold={0.001}
                vmax={1}
                title={`Detection rate over ${REPS} samples of n = ${n}`}
                viewWidth={170}
              />
              <SurfColorbar vmax={1} scale="positive" label="share of samples significant" />
            </div>
            <div>
              <Scatter
                x={r.example.ref}
                y={r.example.est}
                colors={r.example.sig.map((b) => (b ? 'var(--c-pitfall)' : 'var(--border)'))}
                xLabel={`Full-sample ${M.unit} (reference)`}
                yLabel={`${M.unit} in one sample of ${n}`}
                title="One sample: estimates against the reference"
                identity
                width={360}
                height={280}
              />
              <Legend
                items={[
                  { color: 'var(--c-pitfall)', label: 'significant in this sample' },
                  { color: 'var(--border)', label: 'not significant' },
                ]}
              />
            </div>
          </div>
          <div className="demo-readout">
            {M.bins.map((b, k) => (
              <span key={k}>
                Power for {binLabel(b)}: <b>{pct(r.binPower[k])}</b>
              </span>
            ))}
            <span>
              Significant vertices that are significant again, same sign, in an independent sample: <b>{pct(r.replication)}</b>
            </span>
            <span>
              Effect size at significant vertices relative to the reference: <b>× {f2(r.inflation)}</b>
            </span>
            <span>
              Significant vertices per sample (median): <b>{Math.round(r.nSigMedian)}</b> of {s.nV}
            </span>
          </div>
        </>
      )}
      {curve.value ? (
        <>
          <LinePlot
            x={curve.value.n}
            series={[
              ...M.bins.map((b, k) => ({ y: curve.value!.bins[k], label: `power, ${binLabel(b)}`, color: BIN_COLORS[k] })),
              { y: curve.value.repl, label: 'replication', color: 'var(--text)', dashed: true },
            ]}
            xLabel={mode === 'contrast' ? 'Participants per sample' : 'Children per sample'}
            yLabel="Proportion"
            yDomain={[0, 1]}
            vlines={[{ x: n, label: `n = ${n}` }]}
            height={230}
            title={`Power by effect size, and replication, against sample size (${CURVE_REPS} sample pairs per n)`}
          />
          <Legend
            items={[
              ...M.bins.map((b, k) => ({ color: BIN_COLORS[k], label: `power, ${binLabel(b)}` })),
              { color: 'var(--text)', label: 'replication (dashed)' },
            ]}
          />
        </>
      ) : (
        <Progress progress={curve.progress} what="Power curves:" />
      )}
      <p className="demo-note">
        Reference effects come from all {mode === 'contrast' ? '155 participants' : '122 children'}, which include the subsamples, so they
        are estimates too. Each discovery sample is paired with a disjoint replication sample of the same size.
      </p>
    </div>
  );
}
