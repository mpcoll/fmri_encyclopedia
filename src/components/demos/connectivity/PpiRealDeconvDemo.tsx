/**
 * The deconvolution step of PPI on a real voxel: a grey-matter voxel of a ds000228 run (cleaned of drifts and
 * motion), its estimated neural signal for a chosen ridge penalty and assumed HRF delay, and the BOLD signal
 * that estimate predicts.
 */
import { useEffect, useMemo, useState } from 'react';
import { LinePlot, Segmented } from '../ui';
import { RUN_IDS, loadRun, pixelMni, runColumn, type Run, type RunId } from '../../../lib/fmri/realruns';
import { makeDeconvolver } from '../../../lib/fmri/conn-task';
import { constant, corr, cosineDrift, ols, type Column } from '../../../lib/fmri/glm';
import { trAverage, zs, Wide } from './TaskConnParts';

const SITES = [
  { value: 'vis', label: 'Visual cortex', x: -8, y: -84 },
  { value: 'stg', label: 'Superior temporal', x: 57, y: -24 },
  { value: 'ins', label: 'Insula', x: 37, y: 1 },
] as const;
type Site = (typeof SITES)[number]['value'];
const LAMBDAS = ['0.005', '0.05', '0.5', '5'] as const;
type Lam = (typeof LAMBDAS)[number];
const MOTION = ['trans_x', 'trans_y', 'trans_z', 'rot_x', 'rot_y', 'rot_z'];

function useRun(id: RunId): Run | null | 'error' {
  const [got, setGot] = useState<{ id: RunId; run: Run } | 'error' | null>(null);
  useEffect(() => {
    let live = true;
    loadRun(id).then(
      (run) => live && setGot({ id, run }),
      () => live && setGot('error'),
    );
    return () => {
      live = false;
    };
  }, [id]);
  if (got === 'error') return 'error';
  return got && got.id === id ? got.run : null;
}

/** Index of the grey-matter voxel nearest an MNI (x, y) position. */
function nearestGrey(run: Run, x: number, y: number): number {
  let best = -1;
  let bd = Infinity;
  run.voxels.forEach((p, v) => {
    if (run.tissue[v] !== 1) return;
    const m = pixelMni(run, p);
    const dd = (m.x - x) ** 2 + (m.y - y) ** 2;
    if (dd < bd) {
      bd = dd;
      best = v;
    }
  });
  return best;
}

export default function PpiRealDeconvDemo() {
  const [id, setId] = useState<RunId>('adult-low');
  const [site, setSite] = useState<Site>('vis');
  const [lam, setLam] = useState<Lam>('0.05');
  const [shift, setShift] = useState<'-1' | '0' | '1'>('0');
  const run = useRun(id);

  const out = useMemo(() => {
    if (!run || run === 'error') return null;
    const s = SITES.find((q) => q.value === site)!;
    const v = nearestGrey(run, s.x, s.y);
    const n = run.nVol;
    const X: Column[] = [constant(n), ...cosineDrift(n, run.tr), ...MOTION.map((k) => runColumn(run, k))];
    const y0 = run.data[v];
    const f = ols(X, y0);
    const y = Float64Array.from(y0, (val, i) => val - X.reduce((a, x, j) => a + f.beta[j] * x[i], 0));
    const sub = 8;
    const dec = makeDeconvolver(n, run.tr, sub, Number(lam), Number(shift));
    const ref = makeDeconvolver(n, run.tr, sub, 0.05, 0);
    const est = trAverage(dec(y), sub, n);
    const estRef = trAverage(ref(y), sub, n);
    const pred = dec.predict(y);
    const ac1 = corr(est.slice(1), est.slice(0, -1));
    const m = pixelMni(run, run.voxels[v]);
    return {
      y: zs(y),
      pred: zs(pred),
      est: zs(est),
      estRef: zs(estRef),
      rFit: corr(pred, y),
      rRef: corr(est, estRef),
      ac1,
      m,
      n,
    };
  }, [run, site, lam, shift]);

  return (
    <div>
      {out ? (
        <>
          <div className="demo-pair">
            <LinePlot
              x={Array.from({ length: out.n }, (_, i) => i * 2)}
              series={[
                { y: out.y, label: 'voxel', color: 'var(--text-muted)' },
                {
                  y: out.pred,
                  label: 'reconvolved estimate',
                  color: 'var(--accent)',
                },
              ]}
              xLabel="time (s)"
              yLabel="BOLD (z)"
              title="Cleaned voxel and the BOLD its estimate predicts"
              width={400}
              height={240}
            />
            <LinePlot
              x={Array.from({ length: out.n }, (_, i) => i * 2)}
              series={[
                { y: out.est, label: 'estimate', color: 'var(--c-decide)' },
                {
                  y: out.estRef,
                  label: 'reference',
                  color: 'var(--c-math)',
                  dashed: true,
                },
              ]}
              xLabel="time (s)"
              yLabel="neural estimate (z)"
              title="Estimated neural signal (TR averages)"
              width={400}
              height={240}
            />
          </div>
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>voxel BOLD</span>
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>reconvolved estimate</span>
            <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>neural estimate</span>
            <span style={{ ['--sw' as string]: 'var(--c-math)' }}>reference: penalty 0.05, canonical HRF (dashed)</span>
          </div>
          <div className="demo-readout">
            <span>
              voxel at x <b>{out.m.x.toFixed(0)}</b>, y <b>{out.m.y.toFixed(0)}</b>, z <b>{out.m.z.toFixed(0)}</b> mm
            </span>
            <span>
              fit to the voxel r <b>{out.rFit.toFixed(2)}</b>
            </span>
            <span>
              estimate vs reference r <b>{out.rRef.toFixed(2)}</b>
            </span>
            <span>
              lag-1 autocorrelation of the estimate <b>{out.ac1.toFixed(2)}</b>
            </span>
          </div>
        </>
      ) : (
        <p className="demo-note" style={{ minHeight: '16rem' }}>
          {run === 'error' ? 'Could not load the data. Reload the page to try again.' : 'Loading the real scan (about 0.6 MB)…'}
        </p>
      )}
      <div className="demo-controls">
        <Wide>
          <Segmented label="Run" options={RUN_IDS.map(({ value, label }) => ({ value, label }))} value={id} onChange={setId} />
        </Wide>
        <Segmented label="Voxel" options={SITES.map(({ value, label }) => ({ value, label }))} value={site} onChange={setSite} />
        <Segmented label="Ridge penalty" options={LAMBDAS.map((l) => ({ value: l, label: l }))} value={lam} onChange={setLam} />
        <Segmented
          label="Assumed HRF delay"
          options={[
            { value: '-1', label: '−1 s' },
            { value: '0', label: 'canonical' },
            { value: '1', label: '+1 s' },
          ]}
          value={shift}
          onChange={setShift}
        />
      </div>
      <p className="demo-note">
        Real data: one grey-matter voxel (4 mm, z ≈ +12 mm) from three runs of OpenNeuro ds000228 (Richardson et al., 2018; 168 volumes, TR
        2 s, a short animated film, fMRIPrep 21.0.2), cleaned of cosine drifts and six motion parameters. The deconvolution fits 168
        discrete cosines on a 0.25-s grid, convolved with the assumed HRF, with a ridge penalty relative to the mean diagonal of the design.
        The true neural signal is unknown: compare settings, not the estimate against a truth.
      </p>
    </div>
  );
}
