/**
 * Showing a real group map three ways: only the vertices above a threshold, everything, or "dual coded"
 * (sub-threshold values translucent, with an outline where the threshold is crossed), in three colour maps.
 * Data: adults versus children in ds000228 (intersubject correlation or posterior cingulate connectivity).
 */
import { useMemo, useState } from 'react';
import RvSurface, { RvColorbar, type RvCmap, type RvMode } from './RvSurface';
import { McLoading, useSurfMaps } from '../group/McParts';
import { Checkbox, Segmented, Slider } from '../ui';
import { findClusters, tToP, twoSampleT } from '../../../lib/fmri/groupstats';
import { rowsWhere, type MapName } from '../../../lib/fmri/realsurface';
import { tQuantile } from '../../../lib/fmri/stats';

const pctf = (x: number) => `${(100 * x).toFixed(x < 0.1 ? 1 : 0)} %`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function RvVisDemo() {
  const { s, maps, error } = useSurfMaps(['isc', 'seed']);
  const [map, setMap] = useState<MapName>('isc');
  const [mode, setMode] = useState<RvMode>('threshold');
  const [cmap, setCmap] = useState<RvCmap>('rdbu');
  const [thr, setThr] = useState(3.36);
  const [contour, setContour] = useState(true);

  const t = useMemo(() => {
    const Y = maps[map];
    if (!s || !Y) return null;
    return twoSampleT(
      Y,
      s.nV,
      rowsWhere(s, (p) => p.group === 'adult'),
      rowsWhere(s, (p) => p.group === 'child'),
    );
  }, [s, maps, map]);

  const stats = useMemo(() => {
    if (!s || !t) return null;
    let pos = 0;
    let neg = 0;
    for (const x of t.t) {
      if (x >= thr) pos++;
      else if (x <= -thr) neg++;
    }
    const cl = (sign: number) =>
      findClusters(
        Float64Array.from(t.t, (x) => sign * x),
        s.mesh.adj,
        thr,
        s.mesh.cArea,
      ).size.length;
    let maxAbs = 0;
    for (const x of t.t) maxAbs = Math.max(maxAbs, Math.abs(x));
    return { pos, neg, clPos: cl(1), clNeg: cl(-1), maxAbs };
  }, [s, t, thr]);

  if (!s || !t || !stats) return <McLoading error={error} />;
  const p = tToP(thr, t.df);
  const bonf = tQuantile(1 - 0.025 / s.nV, t.df);
  const label = map === 'isc' ? 'intersubject correlation' : 'posterior cingulate connectivity';
  const vmax = 6;

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Map (adults − children, t)"
          options={[
            { value: 'isc', label: 'Intersubject correlation' },
            { value: 'seed', label: 'Posterior cingulate seed' },
          ]}
          value={map}
          onChange={setMap}
        />
        <Segmented
          label="Display"
          options={[
            { value: 'threshold', label: 'Thresholded only' },
            { value: 'all', label: 'Unthresholded' },
            { value: 'dual', label: 'Dual coded' },
          ]}
          value={mode}
          onChange={setMode}
        />
        <Segmented
          label="Colour map"
          options={[
            { value: 'rdbu', label: 'Blue–red' },
            { value: 'jet', label: 'Rainbow (jet)' },
            { value: 'hot', label: 'Hot (positive only)' },
          ]}
          value={cmap}
          onChange={setCmap}
        />
        <div>
          <Slider label="Threshold |t|" value={thr} min={2} max={6} step={0.01} onChange={setThr} format={(v) => v.toFixed(2)} />
          <Checkbox label="Outline the threshold" checked={contour} onChange={setContour} />
        </div>
      </div>
      <RvSurface
        mesh={s.mesh}
        values={t.t}
        threshold={thr}
        vmax={vmax}
        mode={mode}
        cmap={cmap}
        contour={contour && mode !== 'threshold'}
        title={`Adults − children, ${label}`}
        ariaLabel={`Surface map of the adult minus child t statistic for ${label}`}
      />
      <RvColorbar vmax={vmax} cmap={cmap} label="t" />
      <div className="demo-readout">
        <div>
          Threshold |t| ≥ <b>{thr.toFixed(2)}</b> (two-sided p ≈ <b>{p < 0.001 ? p.toExponential(1) : p.toFixed(3)}</b>, df {t.df});
          Bonferroni over {s.nV} vertices would need |t| ≥ <b>{bonf.toFixed(2)}</b>
        </div>
        <div>
          Above threshold: adults higher at <b>{stats.pos}</b> {stats.pos === 1 ? 'vertex' : 'vertices'} ({pctf(stats.pos / s.nV)},{' '}
          {plural(stats.clPos, 'cluster')}), children higher at <b>{stats.neg}</b> ({pctf(stats.neg / s.nV)},{' '}
          {plural(stats.clNeg, 'cluster')}); largest |t| <b>{stats.maxAbs.toFixed(2)}</b>
        </div>
        {mode === 'threshold' && (
          <div>
            Hidden by the threshold: <b>{pctf(1 - (stats.pos + stats.neg) / s.nV)}</b> of the cortex
          </div>
        )}
        {cmap === 'hot' && (
          <div>
            Hidden by a positive-only colour map: <b>{stats.neg}</b> vertices where children are higher
          </div>
        )}
      </div>
    </div>
  );
}
