/** Parametric modulation: mean-centering, correlated modulators (difficulty and reaction time) and serial orthogonalization. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { BarsWithError, DesignMatrixView } from './GlmViews';
import { constant, corr, cosineDrift, gram, invert, ols, regressor, rng } from '../../../lib/fmri/glm';
import { arPlusWhite, contrast, meanSd, orthogonalize } from '../../../lib/fmri/analysis-glm';

const TR = 2;
const N = 240;
const N_TRIALS = 48;
const N_SIM = 200;

type Model = 'uncentered' | 'centered' | 'both' | 'serial';

function makeTrials() {
  const { rand, randn } = rng(17);
  const onsets: number[] = [];
  let t = 6;
  for (let k = 0; k < N_TRIALS; k++) {
    onsets.push(t);
    t += 6 + rand() * 4;
  }
  const diff = onsets.map((_, k) => 1 + (k % 5));
  // Shuffle difficulty across trials.
  for (let i = diff.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [diff[i], diff[j]] = [diff[j], diff[i]];
  }
  const rt = diff.map((d) => 0.55 + 0.15 * d + 0.17 * randn());
  return { onsets, diff, rt };
}

export default function ParametricModDemo() {
  const [model, setModel] = useState<Model>('uncentered');
  const [main, setMain] = useState(1);
  const [sDiff, setSDiff] = useState(0);
  const [sRt, setSRt] = useState(2);

  const tri = useMemo(makeTrials, []);
  const nuis = useMemo(() => [...cosineDrift(N, TR, 1 / 128), constant(N)], []);
  const regs = useMemo(() => {
    const md = tri.diff.reduce((a, b) => a + b, 0) / N_TRIALS;
    const mr = tri.rt.reduce((a, b) => a + b, 0) / N_TRIALS;
    const mk = (amp: (k: number) => number) => regressor(tri.onsets.map((onset, k) => ({ onset, duration: 1, amplitude: amp(k) })), TR, N);
    return {
      md,
      mr,
      main: mk(() => 1),
      diffRaw: mk((k) => tri.diff[k]),
      diffC: mk((k) => tri.diff[k] - md),
      rtC: mk((k) => tri.rt[k] - mr),
    };
  }, [tri]);

  const { X, labels } = useMemo(() => {
    if (model === 'uncentered') return { X: [regs.main, regs.diffRaw], labels: ['main', 'difficulty'] };
    if (model === 'centered') return { X: [regs.main, regs.diffC], labels: ['main', 'difficulty'] };
    if (model === 'both') return { X: [regs.main, regs.diffC, regs.rtC], labels: ['main', 'difficulty', 'RT'] };
    return { X: [regs.main, regs.diffC, orthogonalize(regs.rtC, [regs.main, regs.diffC])], labels: ['main', 'difficulty', 'RT ⟂ diff.'] };
  }, [model, regs]);

  const sim = useMemo(() => {
    // True response: amplitude per trial = main + sDiff·(difficulty − mean) + sRt·(RT − mean).
    const signal = Float64Array.from(regs.main, (v, i) => main * v + sDiff * regs.diffC[i] + sRt * regs.rtC[i]);
    const full = [...X, ...nuis];
    const inv = invert(gram(full))!;
    const est: number[][] = X.map(() => []);
    const seSum = X.map(() => 0);
    for (let s = 0; s < N_SIM; s++) {
      const { randn } = rng(500 + s);
      const e = arPlusWhite(N, 0.5, 0.25, 0.2, randn);
      const y = Float64Array.from(signal, (v, i) => 100 + v + e[i]);
      const f = ols(full, y, inv);
      X.forEach((_, j) => {
        est[j].push(f.beta[j]);
        seSum[j] += contrast(f, full.map((__, k) => (k === j ? 1 : 0))).se / N_SIM;
      });
    }
    return { stats: est.map((v) => meanSd(v)), se: seSum };
  }, [X, nuis, regs, main, sDiff, sRt]);

  const rMainDiff = corr(regs.main, model === 'uncentered' ? regs.diffRaw : regs.diffC);
  const rDiffRt = corr(tri.diff, tri.rt);
  // Sample regression of RT on difficulty, to express the true response at difficulty 0 (the raw-model target).
  const rtSlope = (() => {
    let sxy = 0;
    let sxx = 0;
    tri.diff.forEach((d, k) => {
      sxy += (d - regs.md) * (tri.rt[k] - regs.mr);
      sxx += (d - regs.md) ** 2;
    });
    return sxy / sxx;
  })();
  const atZero = main - sDiff * regs.md - sRt * rtSlope * regs.md;
  const truth = [model === 'uncentered' ? atZero : main, sDiff, sRt];
  const t = Array.from({ length: 60 }, (_, i) => i * TR);
  const colors = ['var(--accent)', 'var(--c-decide)', 'var(--c-math)'];

  return (
    <div>
      <LinePlot
        x={t}
        series={X.map((x, j) => ({ y: Array.from(x.slice(0, 60)), color: colors[j] }))}
        xLabel="Time (s), first 2 minutes"
        yLabel="Regressor"
        height={170}
        title="Regressors in the model"
      />
      <div className="demo-legend">
        {labels.map((l, j) => (
          <span key={l} style={{ ['--sw' as string]: colors[j] }}>
            {l}
          </span>
        ))}
      </div>
      <div className="demo-row">
        <DesignMatrixView columns={[...X, ...nuis]} labels={[...labels, ...nuis.slice(0, -1).map((_, k) => `cos ${k + 1}`), 'constant']} title="Design matrix" highlight={X.map((_, j) => j)} height={220} tr={TR} />
        <BarsWithError
          title={`Mean estimate over ${N_SIM} runs (±1 SD); circles = target`}
          yLabel="β"
          yDomain={[-1, 3]}
          bars={labels.map((l, j) => ({ label: l, value: sim.stats[j].mean, err: sim.stats[j].sd, truth: truth[j], color: colors[j] }))}
        />
      </div>
      <div className="demo-controls">
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Model"
            options={[
              { value: 'uncentered', label: 'Difficulty, raw values' },
              { value: 'centered', label: 'Difficulty, mean-centred' },
              { value: 'both', label: 'Difficulty + RT' },
              { value: 'serial', label: 'Difficulty, then RT orthogonalized' },
            ]}
            value={model}
            onChange={setModel}
          />
        </div>
        <Slider label="True response at average difficulty and RT" min={0} max={2} step={0.1} value={main} onChange={setMain} />
        <Slider label="True effect of difficulty (per level)" min={-0.5} max={1} step={0.05} value={sDiff} onChange={setSDiff} />
        <Slider label="True effect of RT (per second)" min={-1} max={3} step={0.1} value={sRt} onChange={setSRt} />
      </div>
      <div className="demo-readout">
        {labels.map((l, j) => (
          <span key={l}>
            {l} β <b>{fmt(sim.stats[j].mean, 2)}</b> (target {fmt(truth[j], 2)}, mean t {fmt(sim.stats[j].mean / sim.se[j], 2)})
          </span>
        ))}
        <span>
          correlation of main and difficulty regressors <b>{fmt(rMainDiff, 2)}</b>
        </span>
        <span>
          correlation of difficulty and RT across trials <b>{fmt(rDiffRt, 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        48 trials with difficulty levels 1–5 in random order; reaction time (RT) grows with difficulty. The voxel&apos;s response to each trial
        is the main effect plus the two true slopes times the centred difficulty and RT, with autocorrelated noise. The targets are the true
        values: for raw (uncentred) difficulty, the main-effect target is the true response at difficulty 0 (with RT at the value
        predicted for difficulty 0), an extrapolation; in the difficulty-only models, the RT effect is not modelled. Mean t is the mean estimate divided by the mean standard error.
      </p>
    </div>
  );
}
