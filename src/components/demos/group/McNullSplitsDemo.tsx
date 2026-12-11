/**
 * Null data from real participants: split the 155 ds000228 participants into two random groups, compare them
 * with a two-sample t test at every cortical vertex, and count false positives at uncorrected and Bonferroni
 * thresholds, for one split and across many.
 */
import { useMemo, useState } from 'react';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { McLoading, pct, useChunkedRun, useSurfMaps } from './McParts';
import { Segmented } from '../ui';
import { rng } from '../../../lib/fmri/glm';
import { maxAbs, twoSampleT } from '../../../lib/fmri/groupstats';
import { fwerIndependent, randomSplit, tThreshold } from '../../../lib/fmri/group-mc';
import type { MapName } from '../../../lib/fmri/realsurface';

type Thr = 'p05' | 'p01' | 'p001' | 'bonf';
const THRS: { value: Thr; label: string }[] = [
  { value: 'p05', label: 'p < .05' },
  { value: 'p01', label: 'p < .01' },
  { value: 'p001', label: 'p < .001' },
  { value: 'bonf', label: 'Bonferroni' },
];
const SIZES = ['10', '20', '40', '77'] as const;
type Size = (typeof SIZES)[number];

interface SplitStat {
  max: number;
  frac: number[];
}

export default function McNullSplitsDemo() {
  const { s, maps, error } = useSurfMaps(['isc', 'seed']);
  const [map, setMap] = useState<MapName>('isc');
  const [size, setSize] = useState<Size>('20');
  const [thr, setThr] = useState<Thr>('p05');
  const [splitNo, setSplitNo] = useState(1);
  const [tally, setTally] = useState<SplitStat[]>([]);
  const run = useChunkedRun();
  const n = Number(size);
  const df = 2 * n - 2;
  const nV = s?.nV ?? 1;
  const alphas: Record<Thr, number> = { p05: 0.05, p01: 0.01, p001: 0.001, bonf: 0.05 / nV };
  const tcrit = useMemo(
    () => Object.fromEntries(THRS.map((o) => [o.value, tThreshold(alphas[o.value], df)])) as Record<Thr, number>,
    [df, nV],
  );

  const statOf = (t: Float64Array): SplitStat => {
    const frac = THRS.map((o) => {
      let c = 0;
      for (let v = 0; v < t.length; v++) if (Math.abs(t[v]) > tcrit[o.value]) c++;
      return c / t.length;
    });
    return { max: maxAbs(t), frac };
  };

  const pool = useMemo(() => (s ? s.meta.participants.map((_, i) => i) : []), [s]);
  const cur = useMemo(() => {
    const Y = maps[map];
    if (!s || !Y) return null;
    const { a, b } = randomSplit(pool, n, rng(1000 + splitNo).rand);
    const { t } = twoSampleT(Y, s.nV, a, b);
    return { t, stat: statOf(t), a, b };
  }, [s, maps, map, n, splitNo, pool, tcrit]);

  const reset = (f: () => void) => {
    run.cancel();
    setTally([]);
    f();
  };

  const runMany = (k: number) => {
    const Y = maps[map];
    if (!s || !Y) return;
    const out: SplitStat[] = [];
    const base = splitNo + 1;
    run.start(
      k,
      (i) => {
        const { a, b } = randomSplit(pool, n, rng(1000 + base + i).rand);
        out.push(statOf(twoSampleT(Y, s.nV, a, b).t));
      },
      () => {
        setTally((old) => old.concat(out));
        setSplitNo(base + k - 1);
      },
    );
  };

  if (!s || !cur) return <McLoading error={error} />;
  const all = tally.length ? tally : [cur.stat];
  const k = THRS.findIndex((o) => o.value === thr);
  const passing = Math.round(cur.stat.frac[k] * s.nV);

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Map"
          value={map}
          onChange={(v) => reset(() => setMap(v))}
          options={[
            { value: 'isc', label: 'Intersubject correlation' },
            { value: 'seed', label: 'Posterior cingulate seed' },
          ]}
        />
        <Segmented
          label="Participants per random group"
          value={size}
          onChange={(v) => reset(() => setSize(v))}
          options={SIZES.map((x) => ({ value: x, label: x }))}
        />
        <Segmented label="Threshold for the map" value={thr} onChange={setThr} options={THRS} />
      </div>
      <div className="demo-row">
        <div>
          <SurfaceView
            mesh={s.mesh}
            values={cur.t}
            threshold={tcrit[thr]}
            vmax={6}
            title={`Random split #${splitNo}: group A − group B, ${n} vs ${n}`}
            ariaLabel="t map of a random split of the participants, thresholded"
          />
          <SurfColorbar vmax={6} threshold={tcrit[thr]} label="t" />
        </div>
        <div>
          <div className="demo-readout">
            <span>
              This split, {THRS[k].label}: <b>{passing}</b> of {s.nV} vertices ({pct(cur.stat.frac[k], 2)})
            </span>
            <span>
              largest |t| <b>{cur.stat.max.toFixed(2)}</b>
            </span>
            <span>
              threshold |t| &gt; <b>{tcrit[thr].toFixed(2)}</b> (df {df})
            </span>
          </div>
          <p className="demo-note">The groups are random, so every coloured vertex is a false positive.</p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', margin: '0.5rem 0' }}>
            <button type="button" className="demo-button" onClick={() => setSplitNo((x) => x + 1)} disabled={run.progress !== null}>
              New random split
            </button>
            <button type="button" className="demo-button" onClick={() => runMany(100)} disabled={run.progress !== null}>
              {run.progress !== null ? `Running… ${Math.round(run.progress * 100)} %` : 'Run 100 more splits'}
            </button>
          </div>
          <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
            <table className="demo-table">
              <thead>
                <tr>
                  <th>Per-vertex threshold</th>
                  <th>Vertices passing (mean)</th>
                  <th>Splits with ≥ 1 vertex</th>
                  <th>If tests were independent</th>
                </tr>
              </thead>
              <tbody>
                {THRS.map((o, j) => {
                  const mean = all.reduce((acc, x) => acc + x.frac[j], 0) / all.length;
                  const fwe = all.filter((x) => x.max > tcrit[o.value]).length / all.length;
                  return (
                    <tr key={o.value} style={o.value === thr ? { fontWeight: 600 } : undefined}>
                      <td>{o.value === 'bonf' ? `p < .05 / ${s.nV}` : o.label}</td>
                      <td>{pct(mean, 2)}</td>
                      <td>{tally.length ? pct(fwe, 0) : '–'}</td>
                      <td>{pct(fwerIndependent(alphas[o.value], s.nV), 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="demo-note">
            {tally.length
              ? `${tally.length} random splits so far.`
              : 'Run splits to estimate the family-wise error rate (the share of splits with at least one false positive).'}
          </p>
        </div>
      </div>
    </div>
  );
}
