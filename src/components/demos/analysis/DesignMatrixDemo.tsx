/** Collinearity in a cue–target design: how the cue–target interval, jitter, catch trials and orthogonalization change the design matrix and the betas. */
import { useMemo, useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import { DesignMatrixView, Scatter } from './GlmViews';
import { constant, corr, cosineDrift, ols, regressor, rng, gram, invert } from '../../../lib/fmri/glm';
import { arPlusWhite, meanSd, orthogonalize, vif } from '../../../lib/fmri/analysis-glm';

const TR = 2;
const N = 240;
const N_TRIALS = 24;
const N_SIM = 300;

type Fix = 'none' | 'jitter' | 'catch';
type Orth = 'none' | 'target' | 'cue';

function trials(cti: number, fix: Fix) {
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
}

export default function DesignMatrixDemo() {
  const [cti, setCti] = useState(1);
  const [fix, setFix] = useState<Fix>('none');
  const [orth, setOrth] = useState<Orth>('none');

  const res = useMemo(() => {
    const tri = trials(cti, fix);
    const cueR = regressor(tri.cue.map((onset) => ({ onset, duration: 0.5 })), TR, N);
    const tgtR = regressor(tri.target.map((onset) => ({ onset, duration: 0.5 })), TR, N);
    const nuis = [...cosineDrift(N, TR, 1 / 128), constant(N)];
    // Data are generated from the original (non-orthogonalized) regressors with both betas equal to 1.
    const signal = Float64Array.from(cueR, (v, i) => 1 * v + 1 * tgtR[i]);
    let cueM = cueR;
    let tgtM = tgtR;
    if (orth === 'target') tgtM = orthogonalize(tgtR, [cueR, ...nuis]);
    if (orth === 'cue') cueM = orthogonalize(cueR, [tgtR, ...nuis]);
    const X = [cueM, tgtM, ...nuis];
    const inv = invert(gram(X))!;
    const est: { x: number; y: number }[] = [];
    for (let s = 0; s < N_SIM; s++) {
      const { randn } = rng(1000 + s);
      const e = arPlusWhite(N, 0.6, 0.12, 0.1, randn);
      const y = Float64Array.from(signal, (v, i) => v + e[i]);
      const f = ols(X, y, inv);
      est.push({ x: f.beta[0], y: f.beta[1] });
    }
    const bx = meanSd(est.map((p) => p.x));
    const by = meanSd(est.map((p) => p.y));
    return {
      X,
      r: corr(cueR, tgtR),
      vifCue: vif([cueR, tgtR, ...nuis], 0),
      est,
      bx,
      by,
      rEst: corr(est.map((p) => p.x), est.map((p) => p.y)),
    };
  }, [cti, fix, orth]);

  return (
    <div>
      <div className="demo-row">
        <DesignMatrixView columns={res.X} labels={['cue', 'target', ...res.X.slice(2, -1).map((_, k) => `cos ${k + 1}`), 'constant']} title="Design matrix" highlight={[0, 1]} height={250} tr={TR} />
        <Scatter
          title={`Estimates from ${N_SIM} simulated runs`}
          points={res.est}
          xLabel="cue estimate"
          yLabel="target estimate"
          xDomain={[-1, 3]}
          yDomain={[-1, 3]}
          truth={{ x: 1, y: 1 }}
        />
      </div>
      <div className="demo-controls">
        <Slider label="Cue–target interval" unit="s" min={0.5} max={10} step={0.5} value={cti} onChange={setCti} />
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Design"
            options={[
              { value: 'none', label: 'Fixed interval' },
              { value: 'jitter', label: 'Jittered interval' },
              { value: 'catch', label: '1/3 cue-only trials' },
            ]}
            value={fix}
            onChange={setFix}
          />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Orthogonalize"
            options={[
              { value: 'none', label: 'No' },
              { value: 'target', label: 'Target w.r.t. cue' },
              { value: 'cue', label: 'Cue w.r.t. target' },
            ]}
            value={orth}
            onChange={setOrth}
          />
        </div>
      </div>
      <div className="demo-readout">
        <span>
          correlation of cue and target regressors <b>{fmt(res.r, 2)}</b>
        </span>
        <span>
          variance inflation factor <b>{fmt(res.vifCue, 2)}</b>
        </span>
        <span>
          cue β mean <b>{fmt(res.bx.mean, 2)}</b>, SD <b>{fmt(res.bx.sd, 2)}</b>
        </span>
        <span>
          target β mean <b>{fmt(res.by.mean, 2)}</b>, SD <b>{fmt(res.by.sd, 2)}</b>
        </span>
        <span>
          correlation between the two estimates <b>{fmt(res.rEst, 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        24 trials in an 8-minute run, each a brief cue followed by a brief target; both true betas are 1 (dashed lines). Every dot is one
        simulated run with new autocorrelated noise. The correlation and variance inflation factor are computed on the original regressors,
        before any orthogonalization; the jittered interval adds 0–6 s at random to the nominal one.
      </p>
    </div>
  );
}
