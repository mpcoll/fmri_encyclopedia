/**
 * The cluster-failure lesson on real data: random 20-versus-20 splits of the 155 participants contain no true
 * group difference, so the largest cluster of each split shows what chance produces. A cluster-extent threshold
 * from Gaussian random fields whose local smoothness matches the data (the AlphaSim idea) is compared with that
 * distribution.
 */
import { useState } from 'react';
import { Segmented } from '../ui';
import { useSteps, type Steps } from '../connectivity/NetParts';
import { Bar, MAP_OPTIONS, NullHistogram, SurfLoading, area, pct, q95, useSurfMap } from './ClParts';
import { twoSampleT } from '../../../lib/fmri/groupstats';
import {
  gaussianField,
  matchPasses,
  maxClusterTwoSided,
  neighbourCorrelation,
  sample,
  tThreshold,
  wilson,
  zQuantile,
} from '../../../lib/fmri/group-cluster';
import { rng } from '../../../lib/fmri/glm';
import type { MapName, SurfData } from '../../../lib/fmri/realsurface';

const N = 20;
const SPLITS = 300;
const SIMS = 300;
const CDTS = [0.01, 0.001];

interface Result {
  rho: number;
  passes: number;
  simRho: number;
  real: number[][];
  gauss: number[][];
}

function steps(s: SurfData, Y: Float32Array): Steps<Result> {
  return (function* () {
    const { rand, randn } = rng(2016);
    const all = s.meta.participants.map((_, i) => i);
    // Smoothness of the participants' deviations from the group mean.
    const mean = new Float64Array(s.nV);
    for (const i of all) for (let v = 0; v < s.nV; v++) mean[v] += Y[i * s.nV + v] / all.length;
    const res = all.map((i) => Float64Array.from({ length: s.nV }, (_, v) => Y[i * s.nV + v] - mean[v]));
    const rho = neighbourCorrelation(res, s.mesh.adj);
    yield 0.05;
    const { passes, curve } = matchPasses(rho, s.mesh.adj, randn, 20, 12);
    yield 0.15;
    const real: number[][] = CDTS.map(() => []);
    const tThr = CDTS.map((p) => tThreshold(p, 2 * N - 2));
    for (let k = 0; k < SPLITS; k++) {
      const pick = sample(all, 2 * N, rand);
      const t = twoSampleT(Y, s.nV, pick.slice(0, N), pick.slice(N)).t;
      tThr.forEach((h, j) => real[j].push(maxClusterTwoSided(t, s.mesh.adj, h, s.mesh.cArea)));
      if (k % 10 === 9) yield 0.15 + (0.45 * (k + 1)) / SPLITS;
    }
    const gauss: number[][] = CDTS.map(() => []);
    const zThr = CDTS.map((p) => zQuantile(1 - p / 2));
    for (let k = 0; k < SIMS; k++) {
      const z = gaussianField(s.nV, s.mesh.adj, passes, randn);
      zThr.forEach((h, j) => gauss[j].push(maxClusterTwoSided(z, s.mesh.adj, h, s.mesh.cArea)));
      if (k % 10 === 9) yield 0.6 + (0.4 * (k + 1)) / SIMS;
    }
    return { rho, passes, simRho: curve[passes], real, gauss };
  })();
}

export default function ClGaussDemo() {
  const [map, setMap] = useState<MapName>('seed');
  const [cdt, setCdt] = useState('0');
  const [run, setRun] = useState(false);
  const { s, Y, error } = useSurfMap(map);
  const j = Number(cdt);
  const { value: r, progress } = useSteps(run && s && Y ? `cl-gauss|${map}` : null, () => steps(s!, Y!));
  const thrG = r ? q95(r.gauss[j]) : NaN;
  const thrP = r ? q95(r.real[j]) : NaN;
  const exceed = r ? r.real[j].filter((x) => x > thrG).length : 0;
  const ci = wilson(exceed, SPLITS);
  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAP_OPTIONS} value={map} onChange={setMap} />
        <Segmented
          label="Cluster-forming threshold (two-sided p)"
          options={[
            { value: '0', label: '.01' },
            { value: '1', label: '.001' },
          ]}
          value={cdt}
          onChange={setCdt}
        />
      </div>
      {!s ? (
        <SurfLoading error={error} />
      ) : !run ? (
        <p style={{ margin: '0.8rem 0', minHeight: '6rem' }}>
          <button type="button" className="demo-button" onClick={() => setRun(true)}>
            Run {SPLITS} random splits and {SIMS} Gaussian simulations
          </button>
        </p>
      ) : !r ? (
        <Bar progress={progress} what="Splitting real participants and simulating Gaussian fields…" />
      ) : (
        <>
          <NullHistogram
            values={r.real[j]}
            xLabel={`Largest cluster in each random ${N}-vs-${N} split (mm², either sign)`}
            title="Real data with no true group difference"
            markers={[
              { x: thrG, label: `Gaussian threshold ${area(thrG)}`, color: 'var(--c-pitfall)', dashed: true },
              { x: thrP, label: `95th percentile ${area(thrP)}`, color: 'var(--accent)' },
            ]}
          />
          <div className="demo-readout">
            <span>
              neighbour correlation: data <b>{r.rho.toFixed(3)}</b>, Gaussian fields <b>{r.simRho.toFixed(3)}</b> ({r.passes} smoothing
              passes)
            </span>
            <span>
              splits beyond the Gaussian threshold <b>{pct(exceed / SPLITS, 1)}</b> (95 % CI {pct(ci[0], 1)}–{pct(ci[1], 1)})
            </span>
            <span>
              nominal <b>5 %</b>
            </span>
          </div>
        </>
      )}
      <p className="demo-note">
        Real data: each split draws {2 * N} of the 155 ds000228 participants at random and divides them into two groups of {N}, so any
        difference is chance; the histogram shows the largest cluster (either sign) of each split&apos;s two-sample t map. The Gaussian
        threshold is the 95th percentile of the largest cluster in {SIMS} simulated fields of smoothed white noise, with the number of
        smoothing passes chosen so that neighbouring vertices correlate as much as in the participants&apos; real maps — the logic of the
        Monte Carlo cluster thresholds used before 2016, transposed to the cortical mesh. Seeded, so the numbers repeat.
      </p>
    </div>
  );
}
