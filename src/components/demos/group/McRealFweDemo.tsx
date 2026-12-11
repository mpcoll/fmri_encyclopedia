/**
 * Family-wise error thresholds on real maps: adults versus children (ds000228) at every cortical vertex, with the
 * Bonferroni threshold and the permutation (maximum statistic) threshold, and the number of independent tests the
 * permutation threshold corresponds to.
 */
import { useEffect, useMemo, useState } from 'react';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { Histogram, McLoading, useChunkedRun, useSurfMaps } from './McParts';
import { Segmented } from '../ui';
import { rng } from '../../../lib/fmri/glm';
import { maxAbs, quantile, twoSampleT } from '../../../lib/fmri/groupstats';
import { effectiveTests, histogram, labelPermNull, randomSplit, tThreshold } from '../../../lib/fmri/group-mc';
import { rowsWhere, type MapName } from '../../../lib/fmri/realsurface';

const NPERM = 1000;
type Design = 'all' | 'n20';

export default function McRealFweDemo() {
  const { s, maps, error } = useSurfMaps(['isc', 'seed']);
  const [map, setMap] = useState<MapName>('isc');
  const [design, setDesign] = useState<Design>('all');
  const [draw, setDraw] = useState(1);
  const [show, setShow] = useState<'perm' | 'bonf'>('perm');
  const [nullMax, setNullMax] = useState<number[] | null>(null);
  const run = useChunkedRun();

  const groups = useMemo(() => {
    if (!s) return null;
    const adults = rowsWhere(s, (p) => p.group === 'adult');
    const kids = rowsWhere(s, (p) => p.group === 'child');
    if (design === 'all') return { a: adults, b: kids };
    const r = rng(77 + draw).rand;
    return { a: randomSplit(adults, 20, r).a, b: randomSplit(kids, 20, r).a };
  }, [s, design, draw]);

  const obs = useMemo(() => {
    const Y = maps[map];
    if (!s || !Y || !groups) return null;
    return twoSampleT(Y, s.nV, groups.a, groups.b);
  }, [s, maps, map, groups]);

  useEffect(() => {
    const Y = maps[map];
    if (!s || !Y || !groups) return;
    setNullMax(null);
    const out: number[] = [];
    const { rand } = rng(4242);
    run.start(
      NPERM / 50,
      () => {
        const [m] = labelPermNull(Y, s.nV, groups.a, groups.b, 50, rand, (t) => [maxAbs(t)]);
        out.push(...m);
      },
      () => setNullMax(out),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, maps, map, groups]);

  if (!s || !obs || !groups) return <McLoading error={error} />;
  const df = obs.df;
  const tB = tThreshold(0.05 / s.nV, df);
  const tP = nullMax ? quantile(nullMax, 0.95) : NaN;
  const count = (thr: number) => {
    let c = 0;
    for (let v = 0; v < s.nV; v++) if (Math.abs(obs.t[v]) > thr) c++;
    return c;
  };
  const shown = show === 'perm' && nullMax ? tP : tB;
  const hi = Math.max(8, Math.ceil(maxAbs(obs.t)) + 1);

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Map"
          value={map}
          onChange={setMap}
          options={[
            { value: 'isc', label: 'Intersubject correlation' },
            { value: 'seed', label: 'Posterior cingulate seed' },
          ]}
        />
        <Segmented
          label="Groups"
          value={design}
          onChange={setDesign}
          options={[
            {
              value: 'all',
              label: `All: ${rowsWhere(s, (p) => p.group === 'adult').length} adults vs ${rowsWhere(s, (p) => p.group === 'child').length} children`,
            },
            { value: 'n20', label: '20 adults vs 20 children' },
          ]}
        />
        <Segmented
          label="Threshold shown"
          value={show}
          onChange={setShow}
          options={[
            { value: 'perm', label: 'Permutation (max |t|)' },
            { value: 'bonf', label: 'Bonferroni' },
          ]}
        />
        {design === 'n20' && (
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
            values={obs.t}
            threshold={shown}
            vmax={8}
            title={`Adults − children, FWE-corrected (${show === 'perm' ? 'permutation' : 'Bonferroni'})`}
            ariaLabel="t map of adults minus children, thresholded at the family-wise error threshold"
          />
          <SurfColorbar vmax={8} threshold={shown} label="t" />
        </div>
        <div>
          {nullMax ? (
            <Histogram
              title={`Largest |t| in each of ${NPERM} relabellings`}
              counts={histogram(nullMax, 2, hi, 40)}
              lo={2}
              hi={hi}
              xLabel="maximum |t| over the cortex"
              vlines={[
                { x: tP, label: `95th percentile ${tP.toFixed(2)}`, color: 'var(--accent)' },
                { x: tB, label: `Bonferroni ${tB.toFixed(2)}`, color: 'var(--text-muted)', dashed: true },
                { x: maxAbs(obs.t), label: `observed ${maxAbs(obs.t).toFixed(2)}`, color: 'var(--c-pitfall)' },
              ]}
            />
          ) : (
            <p className="demo-note">Relabelling participants… {run.progress !== null ? `${Math.round(run.progress * 100)} %` : ''}</p>
          )}
          <div className="demo-readout">
            <span>
              Bonferroni |t| &gt; <b>{tB.toFixed(2)}</b>: <b>{count(tB)}</b> vertices
            </span>
            <span>
              Permutation |t| &gt; <b>{nullMax ? tP.toFixed(2) : '…'}</b>: <b>{nullMax ? count(tP) : '…'}</b> vertices
            </span>
            <span>
              equivalent independent tests <b>{nullMax ? Math.round(effectiveTests(tP, df)) : '…'}</b> of {s.nV} vertices
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
