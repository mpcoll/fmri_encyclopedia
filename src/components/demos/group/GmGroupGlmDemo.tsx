/**
 * Group-level GLM on real maps: choose a map (posterior cingulate connectivity or intersubject correlation from
 * 155 ds000228 participants), a design (one-sample, adults vs children, age in children) and a sample size; the
 * t map is fitted at every cortical vertex, and clicking a vertex shows its per-participant values and the fit.
 */
import { useMemo, useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { DesignMatrixPic, GROUP_COLORS, GmLoading, Scatter, regionLabel, useSurfMaps } from './GmParts';
import { groupGlm, tToP } from '../../../lib/fmri/groupstats';
import { centre, subsample, tCrit, vertexColumn } from '../../../lib/fmri/group-models';
import { rowsWhere, vertexMni, type MapName, type SurfData } from '../../../lib/fmri/realsurface';

type Model = 'one-all' | 'one-child' | 'two' | 'age';
const MODELS: { value: Model; label: string }[] = [
  { value: 'one-all', label: 'Mean, everyone' },
  { value: 'one-child', label: 'Mean, children' },
  { value: 'two', label: 'Adults − children' },
  { value: 'age', label: 'Age, children' },
];
const MAPS: { value: MapName; label: string }[] = [
  { value: 'seed', label: 'Posterior cingulate connectivity' },
  { value: 'isc', label: 'Intersubject correlation' },
];
type Show = 't' | 'effect';
const P_UNC = 0.001;
const fmtP = (p: number) => (p < 1e-12 ? '< 1e-12' : p < 1e-3 ? p.toExponential(1) : p.toFixed(3));

function eligible(s: SurfData, model: Model): number[] {
  if (model === 'one-all' || model === 'two') return rowsWhere(s, () => true);
  return rowsWhere(s, (p) => p.group === 'child');
}

function design(s: SurfData, model: Model, rows: number[]) {
  const P = s.meta.participants;
  if (model === 'one-all' || model === 'one-child') return { X: rows.map(() => [1]), names: ['mean'], c: [1], label: 'mean z' };
  if (model === 'two')
    return {
      X: rows.map((i) => [1, P[i].group === 'adult' ? 1 : 0]),
      names: ['children', 'adult − child'],
      c: [0, 1],
      label: 'adults − children (z)',
    };
  const age = centre(
    rows.map((i) => P[i].age),
    'grand',
  );
  return { X: rows.map((_, k) => [1, age[k]]), names: ['mean', 'age (centred)'], c: [0, 1], label: 'change in z per year' };
}

/** Subsample keeping the adult/child proportions for the two-group design. */
function pickRows(s: SurfData, model: Model, n: number, seed: number): number[] {
  const all = eligible(s, model);
  if (model !== 'two') return subsample(all, n, seed);
  const ad = all.filter((i) => s.meta.participants[i].group === 'adult');
  const ch = all.filter((i) => s.meta.participants[i].group === 'child');
  const na = Math.max(3, Math.round((n * ad.length) / all.length));
  return [...subsample(ad, na, seed), ...subsample(ch, Math.max(3, n - na), seed + 1)].sort((a, b) => a - b);
}

export default function GmGroupGlmDemo() {
  const { s, maps, dk, error } = useSurfMaps(['seed', 'isc']);
  const [mapName, setMapName] = useState<MapName>('seed');
  const [model, setModel] = useState<Model>('one-all');
  const [show, setShow] = useState<Show>('t');
  const [nWanted, setN] = useState(155);
  const [seed, setSeed] = useState(1);
  const [pick, setPick] = useState<number | null>(null);

  const maxN = s ? eligible(s, model).length : 155;
  const n = Math.min(nWanted, maxN);
  const Y = maps[mapName];

  const res = useMemo(() => {
    if (!s || !Y) return null;
    const rows = pickRows(s, model, n, seed);
    const d = design(s, model, rows);
    const fit = groupGlm(Y, s.nV, rows, d.X, d.c);
    const thr = tCrit(P_UNC, fit.df);
    // Effect sizes from t: Cohen's d for means and group differences, partial r for a slope.
    let k = 1 / Math.sqrt(rows.length);
    if (model === 'two') {
      const na = rows.filter((i) => s.meta.participants[i].group === 'adult').length;
      k = Math.sqrt(1 / na + 1 / (rows.length - na));
    }
    const effect = Float64Array.from(fit.t, (t) => (model === 'age' ? t / Math.sqrt(t * t + fit.df) : t * k));
    let pos = 0;
    let neg = 0;
    let maxT = 0;
    for (let v = 0; v < s.nV; v++) {
      if (fit.t[v] > thr) pos++;
      if (fit.t[v] < -thr) neg++;
      maxT = Math.max(maxT, Math.abs(fit.t[v]));
    }
    const sortedEff = Float64Array.from(effect).sort();
    return { rows, d, fit, thr, effect, pos, neg, maxT, medEff: sortedEff[Math.floor(sortedEff.length / 2)] };
  }, [s, Y, model, n, seed]);

  if (!s || !Y || !res || !dk) return <GmLoading error={error} />;
  const P = s.meta.participants;
  // Default vertex: medial prefrontal cortex, a default-network region away from the seed.
  let v = pick ?? 0;
  if (pick === null) {
    let best = Infinity;
    for (let u = 0; u < s.nV; u++) {
      const [a, b2, c2] = vertexMni(s, u);
      const d = (a + 6) ** 2 + (b2 - 52) ** 2 + (c2 + 2) ** 2;
      if (d < best) {
        best = d;
        v = u;
      }
    }
  }
  const yv = vertexColumn(Y, s.nV, res.rows, v);
  const effLabel = model === 'age' ? 'partial r' : "Cohen's d";
  const fitV = (row: number[]) => row.reduce((acc, x, j) => acc + x * res.fit.beta[j * s.nV + v], 0);

  let scatter;
  if (model === 'age') {
    const ages = res.rows.map((i) => P[i].age);
    const lo = Math.min(...ages);
    const hi = Math.max(...ages);
    const mAge = ages.reduce((a, b) => a + b, 0) / ages.length;
    scatter = (
      <Scatter
        x={ages}
        y={yv}
        colors={res.rows.map(() => GROUP_COLORS.child)}
        lines={[{ x0: lo, y0: fitV([1, lo - mAge]), x1: hi, y1: fitV([1, hi - mAge]) }]}
        xLabel="Age (years)"
        yLabel="Fisher z"
        title={`${regionLabel(s, dk, v)}: slope ${fmt(res.fit.con[v], 2)} z/year`}
      />
    );
  } else {
    const xs = res.rows.map((i, k) => (model === 'two' && P[i].group === 'adult' ? 1 : 0) + (((k * 7919) % 97) / 97 - 0.5) * 0.5);
    const lines =
      model === 'two'
        ? [
            { x0: -0.3, y0: fitV([1, 0]), x1: 0.3, y1: fitV([1, 0]), color: GROUP_COLORS.child },
            { x0: 0.7, y0: fitV([1, 1]), x1: 1.3, y1: fitV([1, 1]), color: GROUP_COLORS.adult },
          ]
        : [{ x0: -0.3, y0: fitV([1]), x1: 0.3, y1: fitV([1]) }];
    scatter = (
      <Scatter
        x={xs}
        y={yv}
        colors={res.rows.map((i) => GROUP_COLORS[P[i].group])}
        lines={[...lines, { x0: -0.5, y0: 0, x1: model === 'two' ? 1.5 : 0.5, y1: 0, color: 'var(--text-muted)', dashed: true, width: 1 }]}
        xCats={model === 'two' ? ['children', 'adults'] : ['participants']}
        xDomain={model === 'two' ? [-0.6, 1.6] : [-0.6, 0.6]}
        yLabel="Fisher z"
        title={`${regionLabel(s, dk, v)}: estimate ${fmt(res.fit.con[v], 2)}`}
      />
    );
  }
  const [x, y, z] = vertexMni(s, v);
  const tv = res.fit.t[v];

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAPS} value={mapName} onChange={setMapName} />
        <Segmented label="Design" options={MODELS} value={model} onChange={setModel} />
        <Segmented
          label="Show"
          options={[
            { value: 't' as Show, label: `t, p < ${P_UNC} uncorrected` },
            { value: 'effect' as Show, label: 'Effect size' },
          ]}
          value={show}
          onChange={setShow}
        />
      </div>
      <div className="demo-controls">
        <Slider label="Participants" value={n} min={model === 'two' ? 12 : 8} max={maxN} onChange={setN} />
        <button type="button" className="demo-button" onClick={() => setSeed((k) => k + 1)}>
          Draw another sample
        </button>
      </div>
      <div className="demo-row">
        <div>
          <SurfaceView
            mesh={s.mesh}
            values={show === 't' ? res.fit.t : res.effect}
            threshold={show === 't' ? res.thr : 0}
            vmax={show === 't' ? 12 : model === 'age' ? 0.6 : 1.5}
            outline={[v]}
            onPick={(u) => u !== null && setPick(u)}
            title={show === 't' ? `t map (${res.d.label}), click a vertex` : `${effLabel} (${res.d.label}), click a vertex`}
            ariaLabel="Group t or effect size map on the inflated cortex"
          />
          <SurfColorbar
            vmax={show === 't' ? 12 : model === 'age' ? 0.6 : 1.5}
            threshold={show === 't' ? res.thr : 0}
            label={show === 't' ? 't' : effLabel}
          />
        </div>
        <div>
          {scatter}
          <DesignMatrixPic X={res.d.X} names={res.d.names} c={res.d.c} height={170} />
        </div>
      </div>
      <div className="demo-readout">
        <span>
          n <b>{res.rows.length}</b>, df <b>{res.fit.df}</b>, |t| threshold <b>{fmt(res.thr, 3)}</b>
        </span>
        <span>
          vertices beyond it: positive <b>{Math.round((100 * res.pos) / s.nV)} %</b>, negative <b>{Math.round((100 * res.neg) / s.nV)} %</b>
        </span>
        <span>
          max |t| <b>{fmt(res.maxT, 3)}</b>, median {effLabel} <b>{fmt(res.medEff, 2)}</b>
        </span>
        <span>
          clicked vertex ({Math.round(x)}, {Math.round(y)}, {Math.round(z)}): t <b>{fmt(tv, 3)}</b>, p <b>{fmtP(tToP(tv, res.fit.df))}</b>,{' '}
          {effLabel} <b>{fmt(res.effect[v], 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        Real data: 155 participants of OpenNeuro ds000228 (122 children aged 3–12, 33 adults) watching a short animated film; fMRIPrep
        surface data on the fsaverage4 mesh, one Fisher-z map per participant. Seed connectivity is the correlation with the posterior
        cingulate and precuneus (outlined at first), without global signal regression; intersubject correlation is each participant&apos;s
        correlation with the average of everyone else. The model is fitted by ordinary least squares at each of {s.nV} vertices. Thresholds
        are uncorrected; see the multiple comparisons pages for corrections.
      </p>
    </div>
  );
}
