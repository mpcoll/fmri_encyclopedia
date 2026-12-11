/**
 * Permutation inference on real maps (ds000228): sign flipping for a paired comparison (posterior cingulate
 * connectivity in the second versus the first half of the film) and relabelling for a two-group comparison
 * (adults versus children). Shows the null distribution of the maximum |t|, the FWE threshold, the null at the
 * peak vertex against the t distribution, and the resolution of permutation p values.
 */
import { useEffect, useMemo, useState } from 'react';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { Histogram, McLoading, useChunkedRun, useSurfMaps } from './McParts';
import { Segmented } from '../ui';
import { rng } from '../../../lib/fmri/glm';
import { maxAbs, oneSampleT, permP, quantile, tToP, twoSampleT } from '../../../lib/fmri/groupstats';
import { histogram, labelPermNull, pairedDifferences, randomSplit, signFlipNullFast, tPdf, tThreshold } from '../../../lib/fmri/group-mc';
import { YEO7, rowsWhere, vertexMni, vertexNetwork } from '../../../lib/fmri/realsurface';

type Test = 'paired' | 'groups';
type Sample = 'all' | 'small';
const PERMS = ['100', '1000', '2500'] as const;
type NPerm = (typeof PERMS)[number];
const CHUNK = 25;

export default function McPermDemo() {
  const { s, maps, error } = useSurfMaps(['seed_h1', 'seed_h2', 'isc']);
  const [test, setTest] = useState<Test>('paired');
  const [sample, setSample] = useState<Sample>('all');
  const [nPerm, setNPerm] = useState<NPerm>('1000');
  const [draw, setDraw] = useState(1);
  const [nullRes, setNullRes] = useState<{ max: number[]; atPeak: number[] } | null>(null);
  const run = useChunkedRun();

  // Observed statistic and the data needed to permute it.
  const setup = useMemo(() => {
    const h1 = maps.seed_h1;
    const h2 = maps.seed_h2;
    const isc = maps.isc;
    if (!s || !h1 || !h2 || !isc) return null;
    const r = rng(900 + draw).rand;
    if (test === 'paired') {
      const all = s.meta.participants.map((_, i) => i);
      const rows = sample === 'all' ? all : randomSplit(all, 20, r).a;
      const D = pairedDifferences(h1, h2, s.nV, rows);
      const idx = rows.map((_, k) => k);
      const o = oneSampleT(D, s.nV, idx);
      return { kind: 'paired' as const, D, idx, t: o.t, df: o.df, n: rows.length };
    }
    const adults = rowsWhere(s, (p) => p.group === 'adult');
    const kids = rowsWhere(s, (p) => p.group === 'child');
    const a = sample === 'all' ? adults : randomSplit(adults, 20, r).a;
    const b = sample === 'all' ? kids : randomSplit(kids, 20, r).a;
    const o = twoSampleT(isc, s.nV, a, b);
    return { kind: 'groups' as const, Y: isc, a, b, t: o.t, df: o.df, n: a.length + b.length };
  }, [s, maps, test, sample, draw]);

  const peak = useMemo(() => {
    if (!setup) return 0;
    let best = 0;
    for (let v = 1; v < setup.t.length; v++) if (Math.abs(setup.t[v]) > Math.abs(setup.t[best])) best = v;
    return best;
  }, [setup]);

  useEffect(() => {
    if (!s || !setup) return;
    setNullRes(null);
    const N = Number(nPerm);
    const max: number[] = [];
    const atPeak: number[] = [];
    const { rand } = rng(31337);
    const summary = (t: Float64Array) => [maxAbs(t), t[peak]];
    run.start(
      N / CHUNK,
      () => {
        const [m, p] =
          setup.kind === 'paired'
            ? signFlipNullFast(setup.D, setup.n, s.nV, CHUNK, rand, summary)
            : labelPermNull(setup.Y, s.nV, setup.a, setup.b, CHUNK, rand, summary);
        max.push(...m);
        atPeak.push(...p);
      },
      () => setNullRes({ max, atPeak }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, setup, nPerm, peak]);

  if (!s || !setup) return <McLoading error={error} />;
  const N = Number(nPerm);
  const tB = tThreshold(0.05 / s.nV, setup.df);
  const tP = nullRes ? quantile(nullRes.max, 0.95) : NaN;
  const obsPeak = Math.abs(setup.t[peak]);
  const count = (thr: number) => setup.t.filter((x) => Math.abs(x) > thr).length;
  const hi = Math.max(7, Math.ceil(Math.max(obsPeak, nullRes ? Math.max(...nullRes.max) : 0)) + 0.5);
  const [mx, my, mz] = vertexMni(s, peak);
  const bins = 30;
  const curveX = Array.from({ length: 121 }, (_, i) => -6 + i * 0.1);
  const binW = 12 / bins;

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Test"
          value={test}
          onChange={setTest}
          options={[
            { value: 'paired', label: 'Paired: 2nd vs 1st half of the film (sign flips)' },
            { value: 'groups', label: 'Two groups: adults vs children (relabelling)' },
          ]}
        />
        <Segmented
          label="Participants"
          value={sample}
          onChange={setSample}
          options={
            test === 'paired'
              ? [
                  { value: 'all', label: 'All 155' },
                  { value: 'small', label: '20 at random' },
                ]
              : [
                  { value: 'all', label: '33 vs 122' },
                  { value: 'small', label: '20 vs 20 at random' },
                ]
          }
        />
        <Segmented label="Permutations" value={nPerm} onChange={setNPerm} options={PERMS.map((p) => ({ value: p, label: p }))} />
        {sample === 'small' && (
          <button
            type="button"
            className="demo-button"
            onClick={() => setDraw((d) => d + 1)}
            disabled={run.progress !== null}
            style={{ alignSelf: 'end' }}
          >
            Draw other participants
          </button>
        )}
      </div>
      <div className="demo-row">
        <div>
          <SurfaceView
            mesh={s.mesh}
            values={setup.t}
            threshold={nullRes ? tP : Infinity}
            vmax={7}
            outline={[peak, ...Array.from(s.mesh.adj[peak])]}
            title={
              test === 'paired' ? 'Seed connectivity, 2nd − 1st half, FWE 5 %' : 'Intersubject correlation, adults − children, FWE 5 %'
            }
            ariaLabel="t map thresholded at the permutation family-wise error threshold"
          />
          <SurfColorbar vmax={7} threshold={nullRes ? tP : 0} label="t" />
          <p className="demo-note">
            Peak (black patch): {s.mesh.hemi[peak] ? 'right' : 'left'} hemisphere, {YEO7[vertexNetwork(s, peak) - 1] ?? 'no'} network, (
            {mx.toFixed(0)}, {my.toFixed(0)}, {mz.toFixed(0)}) mm.
          </p>
        </div>
        <div>
          {nullRes ? (
            <>
              <Histogram
                title={`Maximum |t| over the cortex, ${N} permutations`}
                counts={histogram(nullRes.max, 2, hi, 36)}
                lo={2}
                hi={hi}
                xLabel="maximum |t|"
                height={180}
                vlines={[
                  { x: tP, label: `95 %: ${tP.toFixed(2)}`, color: 'var(--accent)' },
                  { x: tB, label: `Bonferroni ${tB.toFixed(2)}`, color: 'var(--text-muted)', dashed: true },
                  { x: obsPeak, label: `observed ${obsPeak.toFixed(2)}`, color: 'var(--c-pitfall)' },
                ]}
              />
              <Histogram
                title="Permuted t at the peak vertex"
                counts={histogram(nullRes.atPeak, -6, 6, bins)}
                lo={-6}
                hi={6}
                xLabel="t (curve: Student t density)"
                height={160}
                curve={{ x: curveX, y: curveX.map((x) => tPdf(x, setup.df) * N * binW) }}
                barColor="var(--c-decide)"
              />
            </>
          ) : (
            <p className="demo-note">Permuting… {run.progress !== null ? `${Math.round(run.progress * 100)} %` : ''}</p>
          )}
          <div className="demo-readout">
            <span>
              peak |t| <b>{obsPeak.toFixed(2)}</b>, df {setup.df}: uncorrected p <b>{tToP(obsPeak, setup.df).toExponential(1)}</b>
            </span>
            <span>
              FWE-corrected permutation p <b>{nullRes ? permP(obsPeak, nullRes.max).toFixed(4) : '…'}</b> (smallest possible{' '}
              {(1 / (N + 1)).toFixed(4)})
            </span>
            <span>
              vertices above the permutation threshold <b>{nullRes ? count(tP) : '…'}</b>, above Bonferroni <b>{count(tB)}</b>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
