/**
 * False discovery rate on real maps: adults versus children (ds000228), Benjamini–Hochberg at a chosen q against
 * Bonferroni and an uncorrected threshold, the sorted p values with the BH line, and a check on random splits
 * (null data) of how often BH reports anything at all.
 */
import { useMemo, useState } from 'react';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { McLoading, pct, useChunkedRun, useSurfMaps } from './McParts';
import { LinePlot, Segmented, Slider } from '../ui';
import { rng } from '../../../lib/fmri/glm';
import { fdrThreshold, tToP, twoSampleT } from '../../../lib/fmri/groupstats';
import { randomSplit, tThreshold } from '../../../lib/fmri/group-mc';
import { rowsWhere, type MapName } from '../../../lib/fmri/realsurface';

type Design = 'all' | 'n20';

export default function McFdrDemo() {
  const { s, maps, error } = useSurfMaps(['isc', 'seed']);
  const [map, setMap] = useState<MapName>('isc');
  const [design, setDesign] = useState<Design>('n20');
  const [draw, setDraw] = useState(1);
  const [q, setQ] = useState(0.05);
  const [nullRes, setNullRes] = useState<{ key: string; any: number; mean: number; n: number } | null>(null);
  const run = useChunkedRun();

  const groups = useMemo(() => {
    if (!s) return null;
    const adults = rowsWhere(s, (p) => p.group === 'adult');
    const kids = rowsWhere(s, (p) => p.group === 'child');
    if (design === 'all') return { a: adults, b: kids };
    const r = rng(311 + draw).rand;
    return { a: randomSplit(adults, 20, r).a, b: randomSplit(kids, 20, r).a };
  }, [s, design, draw]);

  const res = useMemo(() => {
    const Y = maps[map];
    if (!s || !Y || !groups) return null;
    const { t, df } = twoSampleT(Y, s.nV, groups.a, groups.b);
    const p = Float64Array.from(t, (x) => tToP(x, df));
    const sorted = Float64Array.from(p).sort();
    return { t, df, p, sorted };
  }, [s, maps, map, groups]);

  if (!s || !res) return <McLoading error={error} />;
  const m = s.nV;
  const pBH = fdrThreshold(res.p, q);
  const nBH = pBH > 0 ? res.p.filter((x) => x <= pBH).length : 0;
  const nB = res.p.filter((x) => x <= 0.05 / m).length;
  const nU = res.p.filter((x) => x <= 0.001).length;
  const tBH = pBH > 0 ? tThreshold(pBH, res.df) : Infinity;
  const K = Math.min(m, Math.max(400, Math.ceil(nBH * 1.6)));
  const ranks = Array.from({ length: K }, (_, k) => k + 1);
  const lg = (x: number) => Math.max(-12, Math.log10(Math.max(x, 1e-300)));
  const nullKey = `${map}-${q}`;

  const runNull = () => {
    const Y = maps[map];
    if (!Y) return;
    const pool = s.meta.participants.map((_, i) => i);
    let any = 0;
    let tot = 0;
    const N = 100;
    run.start(
      N,
      (i) => {
        const { a, b } = randomSplit(pool, 20, rng(9000 + i).rand);
        const { t, df } = twoSampleT(Y, s.nV, a, b);
        const p = Float64Array.from(t, (x) => tToP(x, df));
        const thr = fdrThreshold(p, q);
        const c = thr > 0 ? p.filter((x) => x <= thr).length : 0;
        if (c > 0) any++;
        tot += c;
      },
      () => setNullRes({ key: nullKey, any: any / N, mean: tot / N, n: N }),
    );
  };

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
            { value: 'n20', label: '20 adults vs 20 children' },
            { value: 'all', label: '33 adults vs 122 children' },
          ]}
        />
        <Slider label="FDR level q" value={q} min={0.01} max={0.2} step={0.01} format={(v) => v.toFixed(2)} onChange={setQ} />
        {design === 'n20' && (
          <button type="button" className="demo-button" onClick={() => setDraw((d) => d + 1)} style={{ alignSelf: 'end' }}>
            Draw other participants
          </button>
        )}
      </div>
      <div className="demo-row">
        <div>
          <SurfaceView
            mesh={s.mesh}
            values={res.t}
            threshold={tBH}
            vmax={8}
            title={`Adults − children, FDR q = ${q.toFixed(2)}`}
            ariaLabel="t map of adults minus children at the false discovery rate threshold"
          />
          <SurfColorbar vmax={8} threshold={Number.isFinite(tBH) ? tBH : 0} label="t" />
        </div>
        <div>
          <LinePlot
            title={`Sorted p values (first ${K} of ${m})`}
            x={ranks}
            series={[
              { y: ranks.map((k) => lg(res.sorted[k - 1])), label: 'p(k)', color: 'var(--accent)' },
              { y: ranks.map((k) => lg((q * k) / m)), label: 'BH line q·k/m', color: 'var(--c-decide)', dashed: true },
              { y: ranks.map(() => lg(0.05 / m)), label: 'Bonferroni', color: 'var(--text-muted)', dashed: true },
            ]}
            vlines={nBH ? [{ x: nBH, label: `${nBH} found` }] : []}
            xLabel="rank k"
            yLabel="log₁₀ p"
            width={420}
            height={230}
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>sorted p values</span>
            <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>BH line q·k/m</span>
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>Bonferroni 0.05/m</span>
          </div>
          <div className="demo-readout">
            <span>
              uncorrected p &lt; .001: <b>{nU}</b>
            </span>
            <span>
              BH q = {q.toFixed(2)}: <b>{nBH}</b> {nBH ? `(p ≤ ${pBH.toExponential(1)}, |t| > ${tBH.toFixed(2)})` : ''}
            </span>
            <span>
              Bonferroni: <b>{nB}</b>
            </span>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '0.8rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.5rem' }}>
        <button type="button" className="demo-button" onClick={runNull} disabled={run.progress !== null}>
          {run.progress !== null ? `Running… ${Math.round(run.progress * 100)} %` : `Null check: BH on 100 random 20-vs-20 splits`}
        </button>
        {nullRes && nullRes.key === nullKey && (
          <span className="demo-note">
            BH at q = {q.toFixed(2)} found something in <b>{pct(nullRes.any, 0)}</b> of {nullRes.n} random splits (mean{' '}
            {nullRes.mean.toFixed(1)} vertices per split).
          </span>
        )}
      </div>
    </div>
  );
}
