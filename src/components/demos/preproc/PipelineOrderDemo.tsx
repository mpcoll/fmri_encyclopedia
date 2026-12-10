/** Order of operations: band-pass filtering and nuisance regression done in sequence or in one model, and the noise each order leaves or reintroduces. */
import { useMemo, useState } from 'react';
import { LinePlot, Slider } from '../ui';
import ArenaBar from './ArenaBar';
import { rng, ar1Noise, type Column } from '../../../lib/fmri/glm';
import { bandPass, binSpectrum, dctSpectrum, stopBandFraction } from '../../../lib/fmri/filtering';
import { makeResidualizer } from '../../../lib/fmri/preproc';

const N = 300;
const TR = 2;
const LO = 0.009;
const HI = 0.08;
const V = 30;

function meanPairCorr(ys: ArrayLike<number>[]): number {
  const z = ys.map((y) => {
    const m = Array.from(y).reduce((a, b) => a + b, 0) / y.length;
    const c = Float64Array.from(y, (v) => v - m);
    const s = Math.sqrt(c.reduce((a, v) => a + v * v, 0)) || 1;
    return c.map((v) => v / s);
  });
  let acc = 0;
  let k = 0;
  for (let i = 0; i < z.length; i++)
    for (let j = i + 1; j < z.length; j++) {
      let d = 0;
      for (let t = 0; t < N; t++) d += z[i][t] * z[j][t];
      acc += d;
      k++;
    }
  return acc / k;
}

const PIPES = [
  { id: 'rf', name: 'Regress, then filter', color: 'var(--c-decide)' },
  { id: 'fr', name: 'Filter, then regress (unfiltered regressors)', color: 'var(--c-pitfall)' },
  { id: 'one', name: 'One model (filter the regressors too)', color: 'var(--accent)' },
] as const;

export default function PipelineOrderDemo() {
  const [k, setK] = useState(9);
  const [strength, setStrength] = useState(1);

  const sim = useMemo(() => {
    const { randn, rand } = rng(41);
    // Nuisance series (motion parameters, tissue signals): broadband, partly shared high-frequency content.
    const shared = ar1Noise(N, 0.2, 1, randn);
    const nuis: Column[] = Array.from({ length: k }, () => {
      const a = ar1Noise(N, 0.5, 1, randn);
      const w = 0.4 + 0.6 * rand();
      return Float64Array.from(a, (v, t) => w * v + (1 - w) * shared[t]);
    });
    // Voxels: independent band-limited neural signals + white noise + nuisance with positive loadings.
    const clean: Float64Array[] = [];
    const ys: Float64Array[] = [];
    for (let v = 0; v < V; v++) {
      const s = bandPass(Float64Array.from({ length: N }, () => randn()), TR, LO, HI).map((x) => x * 2.2);
      const c = Float64Array.from(s, (x) => x + randn());
      const y = Float64Array.from(c);
      nuis.forEach((nj) => {
        const g = (strength * (0.6 + 0.8 * rand())) / Math.sqrt(k);
        for (let t = 0; t < N; t++) y[t] += 1.5 * g * nj[t];
      });
      clean.push(c);
      ys.push(y);
    }
    const ones = new Float64Array(N).fill(1);
    const resN = makeResidualizer([ones, ...nuis]);
    const fN = nuis.map((nj) => bandPass(nj, TR, LO, HI));
    const resFN = makeResidualizer(fN);
    const out = {
      rf: ys.map((y) => bandPass(resN(y), TR, LO, HI)),
      fr: ys.map((y) => resN(bandPass(y, TR, LO, HI))),
      one: ys.map((y) => resFN(bandPass(y, TR, LO, HI))),
    };
    const ref = meanPairCorr(clean.map((c) => bandPass(c, TR, LO, HI)));
    const none = meanPairCorr(ys.map((y) => bandPass(y, TR, LO, HI)));
    const spec = (arr: Float64Array[]) => {
      const sp = arr.map((y) => dctSpectrum(y, TR));
      const avg = { f: sp[0].f, p: sp[0].p.map((_, i) => sp.reduce((a, s) => a + s.p[i], 0) / sp.length) };
      const b = binSpectrum(avg, 5);
      return { f: b.f, p: b.p.map((v) => Math.log10(v + 1e-4)) };
    };
    const metrics = Object.fromEntries(
      PIPES.map((p) => {
        const arr = out[p.id];
        return [
          p.id,
          {
            r: meanPairCorr(arr),
            stop: arr.reduce((a, y) => a + stopBandFraction(y, TR, LO, HI), 0) / V,
            spec: spec(arr),
          },
        ];
      }),
    ) as Record<(typeof PIPES)[number]['id'], { r: number; stop: number; spec: { f: number[]; p: number[] } }>;
    return { metrics, ref, none };
  }, [k, strength]);

  const m = sim.metrics;
  const maxR = Math.max(0.05, ...PIPES.map((p) => m[p.id].r));
  return (
    <div>
      <div className="arena-grid">
        {PIPES.map((p) => (
          <div key={p.id} className="arena-card">
            <h5>{p.name}</h5>
            <div className="demo-readout" style={{ display: 'block' }}>
              <div>
                mean voxel–voxel correlation <b>{m[p.id].r.toFixed(2)}</b>
              </div>
              <ArenaBar value={m[p.id].r} max={maxR} color={p.color} />
              <div>
                power outside the pass band <b>{(100 * m[p.id].stop).toFixed(1)} %</b>
              </div>
              <ArenaBar value={m[p.id].stop} max={0.5} color={p.color} />
            </div>
          </div>
        ))}
      </div>
      <LinePlot
        x={m.rf.spec.f}
        xLabel="Frequency (Hz)"
        yLabel="log₁₀ power"
        height={220}
        series={PIPES.map((p) => ({ y: m[p.id].spec.p, color: p.color, dashed: p.id === 'one' }))}
        spans={[{ x0: LO, x1: HI, label: 'pass band', color: 'var(--accent)' }]}
        title="Average spectrum of the cleaned voxels"
      />
      <div className="demo-legend">
        {PIPES.map((p) => (
          <span key={p.id} style={{ ['--sw' as string]: p.color }}>{p.name}</span>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Nuisance regressors" min={3} max={36} step={3} value={k} onChange={setK} />
        <Slider label="Nuisance strength" min={0} max={2} step={0.25} value={strength} onChange={setStrength} />
      </div>
      <div className="demo-readout">
        <span>
          true correlation (no nuisance) <b>{sim.ref.toFixed(2)}</b>
        </span>
        <span>
          filtered, no nuisance regression <b>{sim.none.toFixed(2)}</b>
        </span>
      </div>
      <p className="demo-note">
        {V} voxels, 300 volumes, TR 2 s, a {LO}–{HI} Hz band-pass filter. Each voxel has an independent band-limited signal plus white
        noise, so the true voxel–voxel correlation is near zero; on top, every voxel carries a weighted sum of broadband nuisance series
        (stand-ins for motion parameters and tissue signals) with positive weights, which makes voxels spuriously correlated. Filtering
        the regressors too and then regressing is identical to one model containing the regressors and the filter&apos;s cosines.
      </p>
    </div>
  );
}
