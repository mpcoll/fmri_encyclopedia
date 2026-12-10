/** Decoding: two voxels that are uninformative alone but informative together, and accuracy as voxels are added. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import MvpaScatter from './MvpaScatter';
import { binomialThreshold, crossValidate, fitPredict, simulatePatterns, type PatternData } from '../../../lib/fmri/analysis-mvpa';
import { rng } from '../../../lib/fmri/glm';

const COLORS: [string, string] = ['var(--c-choose)', 'var(--c-math)'];
const NRUNS = 8;
const VCOUNTS = [1, 2, 5, 10, 20, 50, 100, 200];

function normCdf(z: number): number {
  // Abramowitz–Stegun approximation of the standard normal CDF.
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

function tTest(a: number[], b: number[]): number {
  const m = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const va = a.reduce((s, v) => s + (v - m(a)) ** 2, 0) / (a.length - 1);
  const vb = b.reduce((s, v) => s + (v - m(b)) ** 2, 0) / (b.length - 1);
  return (m(b) - m(a)) / Math.sqrt(va / a.length + vb / b.length);
}

export default function DecodingDemo() {
  const [d, setD] = useState(0.6);
  const [rho, setRho] = useState(0.8);
  const [dir, setDir] = useState<'opposite' | 'same'>('opposite');
  const [s, setS] = useState(0.25);
  const [nPer, setNPer] = useState(10);

  const two = useMemo(() => {
    const { randn } = rng(21);
    const X: number[][] = [];
    const y: number[] = [];
    const run: number[] = [];
    const delta = [d, dir === 'opposite' ? -d : d];
    for (let r = 0; r < 10; r++)
      for (let k = 0; k < 20; k++) {
        const c = k % 2;
        const g = randn();
        const e = [Math.sqrt(1 - Math.abs(rho)) * randn() + Math.sqrt(Math.abs(rho)) * g, Math.sqrt(1 - Math.abs(rho)) * randn() + Math.sign(rho) * Math.sqrt(Math.abs(rho)) * g];
        X.push(e.map((v, j) => v + (c ? 0.5 : -0.5) * delta[j]));
        y.push(c);
        run.push(r);
      }
    const data: PatternData = { X, y, run };
    const only = (j: number): PatternData => ({ ...data, X: X.map((x) => [x[j]]) });
    const acc = [crossValidate(only(0), 'lda', 'run').accuracy, crossValidate(only(1), 'lda', 'run').accuracy, crossValidate(data, 'lda', 'run').accuracy];
    const { w } = fitPredict('lda', X, y, []);
    const mean = (c: number, j: number) => X.filter((_, i) => y[i] === c).reduce((a, x) => a + x[j], 0) / (X.length / 2);
    // Accuracies with unlimited data (Mahalanobis distance of the two class means).
    const r = Math.abs(rho) * Math.sign(rho);
    const maha = Math.sqrt((delta[0] ** 2 + delta[1] ** 2 - 2 * r * delta[0] * delta[1]) / (1 - r * r));
    const expected = [normCdf(Math.abs(delta[0]) / 2), normCdf(Math.abs(delta[1]) / 2), normCdf(maha / 2)];
    const mid = [0, 1].map((j) => (mean(0, j) + mean(1, j)) / 2);
    const roi = X.map((x) => (x[0] + x[1]) / 2);
    const tRoi = tTest(roi.filter((_, i) => !y[i]), roi.filter((_, i) => y[i]));
    return { X, y, acc, expected, w: w as number[], b: -(w![0] * mid[0] + w![1] * mid[1]), tRoi };
  }, [d, rho, dir]);

  const many = useMemo(() => {
    const seeds = [1, 2, 3];
    const sets = seeds.map((seed) => simulatePatterns({ nRuns: NRUNS, trialsPerRun: nPer, nVox: 200, signal: 'distributed', strength: s, seed }));
    const curve = VCOUNTS.map((V) => {
      let a = 0;
      for (const ds of sets) a += crossValidate({ ...ds, X: ds.X.map((x) => x.slice(0, V)) }, 'lda', 'run').accuracy;
      return a / sets.length;
    });
    const ds = sets[0];
    const roi = ds.X.map((x) => x.reduce((p, v) => p + v, 0) / x.length);
    const tRoi = tTest(roi.filter((_, i) => !ds.y[i]), roi.filter((_, i) => ds.y[i]));
    const n = NRUNS * nPer;
    return { curve, thr: binomialThreshold(n) / n, tRoi, n, at10: curve[VCOUNTS.indexOf(10)] };
  }, [s, nPer]);

  return (
    <div>
      <div className="demo-row">
        <MvpaScatter
          points={two.X.map((x, i) => ({ x: x[0], y: x[1], c: two.y[i] }))}
          colors={COLORS}
          line={{ w: [two.w[0], two.w[1]], b: two.b }}
          xLabel="Voxel 1 response"
          yLabel="Voxel 2 response"
          title="Two voxels, 200 trials"
        />
        <div>
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: COLORS[0] }}>condition A</span>
            <span style={{ ['--sw' as string]: COLORS[1] }}>condition B</span>
          </div>
          <div className="demo-controls" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <Slider label="Difference between conditions, per voxel" min={0} max={1.5} step={0.1} value={d} onChange={setD} format={(x) => x.toFixed(1)} />
            <Slider label="Noise correlation between the voxels" min={-0.9} max={0.9} step={0.1} value={rho} onChange={setRho} format={(x) => x.toFixed(1)} />
            <Segmented
              label="Direction of the difference"
              options={[
                { value: 'opposite', label: 'Opposite (1 up, 2 down)' },
                { value: 'same', label: 'Same (both up)' },
              ]}
              value={dir}
              onChange={setDir}
            />
          </div>
          <div className="demo-readout" style={{ display: 'block' }}>
            <div>
              decoding from voxel 1 alone <b>{Math.round(100 * two.acc[0])} %</b> (expected {Math.round(100 * two.expected[0])} %)
            </div>
            <div>
              decoding from voxel 2 alone <b>{Math.round(100 * two.acc[1])} %</b> (expected {Math.round(100 * two.expected[1])} %)
            </div>
            <div>
              decoding from both <b>{Math.round(100 * two.acc[2])} %</b> (expected {Math.round(100 * two.expected[2])} %)
            </div>
            <div>
              region mean, t (B − A) <b>{fmt(two.tRoi, 2)}</b>
            </div>
          </div>
        </div>
      </div>
      <LinePlot
        x={VCOUNTS}
        series={[
          { y: many.curve, color: 'var(--accent)' },
          { y: VCOUNTS.map(() => many.thr), color: 'var(--c-pitfall)', dashed: true },
        ]}
        dots={many.curve.map((a, i) => ({ x: VCOUNTS[i], y: a, color: 'var(--accent)' }))}
        yDomain={[0.4, 1]}
        xLabel="Number of voxels used"
        yLabel="Decoding accuracy"
        height={220}
        title={`A weak distributed pattern: accuracy as voxels are added (dashed: p < .05 threshold for ${many.n} trials)`}
      />
      <div className="demo-controls">
        <Slider label="Pattern strength (SD of each voxel's difference)" min={0} max={0.5} step={0.05} value={s} onChange={setS} format={(x) => x.toFixed(2)} />
        <Slider label="Trials per run (8 runs)" min={4} max={16} step={2} value={nPer} onChange={setNPer} />
      </div>
      <div className="demo-readout">
        <span>
          accuracy with 10 voxels <b>{Math.round(100 * many.at10)} %</b>
        </span>
        <span>
          accuracy with 200 voxels <b>{Math.round(100 * many.curve[many.curve.length - 1])} %</b>
        </span>
        <span>
          significant above <b>{Math.round(100 * many.thr)} %</b> (binomial, {many.n} trials)
        </span>
        <span>
          region mean, t (B − A) <b>{fmt(many.tRoi, 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        Top: noise has unit standard deviation in each voxel; the dashed line is the boundary of a linear discriminant (LDA) trained on all
        trials, and accuracies are cross-validated, leaving one of ten runs out (chance 50 %); &quot;expected&quot; is the accuracy of the
        optimal linear boundary with unlimited data. Bottom: each voxel&apos;s difference
        between conditions is drawn from a normal distribution with the chosen SD and random sign, so the region mean barely differs between
        conditions; accuracies average three simulated data sets.
      </p>
    </div>
  );
}
