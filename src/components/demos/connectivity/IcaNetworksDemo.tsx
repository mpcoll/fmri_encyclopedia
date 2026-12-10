/**
 * Spatial group ICA on real data: the three ds000228 slices are cleaned, concatenated in time and decomposed
 * with FastICA in the browser; each component gets transparent ICA-AROMA/FIX-style features, and dual
 * regression back-projects the group maps onto each participant.
 */
import { useEffect, useMemo, useState } from 'react';
import { LinePlot, Segmented, fmt } from '../ui';
import { DATA_NOTE, Progress, RUN_LABELS, SliceMap, useSlices, useThreeRuns } from './ConnSliceParts';
import {
  componentFeatures,
  concatRuns,
  dualRegression,
  mapThreshold,
  matchMaps,
  runChunked,
  smoothSlices,
  spatialIcaSteps,
  zscoreSeries,
  type ComponentFeatures,
  type DualRegression,
  type IcaResult,
  type SliceClean,
  type SliceData,
} from '../../../lib/fmri/conn-parc';

interface IcaView {
  key: string;
  ica: IcaResult;
  feats: ComponentFeatures[];
  dual: DualRegression[];
  /** Spatial r between each participant's dual-regression map and the group map (participants × components). */
  dualR: number[][];
  ms: number;
}

const MAX_ITER = 200;
const cache = new Map<string, IcaView>();
const concatCache = new WeakMap<SliceData, Float64Array[]>();
const smoothCache = new WeakMap<SliceData, SliceData>();

const KIND_COLOR: Record<string, string> = {
  'grey matter': 'var(--c-choose)',
  'white matter': 'var(--c-decide)',
  mixed: 'var(--text-muted)',
  CSF: 'var(--c-math)',
  edge: 'var(--c-pitfall)',
  'high frequency': 'var(--c-pitfall)',
  motion: 'var(--c-pitfall)',
};

export default function IcaNetworksDemo() {
  const { runs, error } = useThreeRuns();
  const [clean, setClean] = useState<SliceClean>('24P+2P');
  const [k, setK] = useState<'5' | '10' | '20'>('10');
  const [seed, setSeed] = useState(1);
  const [fwhm, setFwhm] = useState<'0' | '6'>('6');
  const [sel, setSel] = useState(0);
  const raw = useSlices(runs, clean);
  const d = useMemo(() => {
    if (!raw || fwhm === '0') return raw;
    if (!smoothCache.has(raw)) smoothCache.set(raw, smoothSlices(raw, 6));
    return smoothCache.get(raw)!;
  }, [raw, fwhm]);
  const key = `${clean}|${fwhm}|${k}|${seed}`;
  const [viewState, setView] = useState<IcaView | null>(null);
  const view = viewState && viewState.key === key ? viewState : null;
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!d) return;
    if (cache.has(key)) {
      setView(cache.get(key)!);
      return;
    }
    setView(null);
    setProgress(0);
    let live = true;
    const t0 = performance.now();
    if (!concatCache.has(d)) concatCache.set(d, concatRuns(d.series));
    const X = concatCache.get(d)!;
    runChunked(
      spatialIcaSteps(X, Number(k), seed, MAX_ITER),
      (p) => live && setProgress(Number(p)),
      40,
      () => !live,
    )
      .then(async (ica) => {
        const feats = ica.maps.map((m, c) => componentFeatures(m, ica.timecourses[c], d));
        const dual: DualRegression[] = [];
        for (const s of d.series) {
          await new Promise((r) => setTimeout(r, 0));
          if (!live) return;
          dual.push(dualRegression(s, ica.maps));
        }
        const dualR = dual.map((dr) => matchMaps(ica.maps, dr.maps).r);
        const v = { key, ica, feats, dual, dualR, ms: performance.now() - t0 };
        cache.set(key, v);
        if (live) setView(v);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [d, key, k, seed]);

  useEffect(() => setSel(0), [clean, k, fwhm]);

  // Stability: match this run's maps to the previous random start's.
  const prev = cache.get(`${clean}|${fwhm}|${k}|${seed - 1}`);
  const stability = useMemo(() => (view && prev ? matchMaps(view.ica.maps, prev.ica.maps).r.map(Math.abs) : null), [view, prev]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    view?.feats.forEach((f) => (c[f.kind] = (c[f.kind] ?? 0) + 1));
    return c;
  }, [view]);

  const tcPlot = useMemo(() => {
    if (!view || !d) return null;
    const c = Math.min(sel, view.ica.maps.length - 1);
    const tc = zscoreSeries(view.ica.timecourses[c]);
    const fd = zscoreSeries(d.fd.flat());
    return {
      x: Array.from(tc, (_, t) => t),
      tc: Array.from(tc),
      fd: Array.from(fd),
    };
  }, [view, d, sel]);

  const loading = !d || !view;
  const c = view ? Math.min(sel, view.ica.maps.length - 1) : 0;
  const f = view?.feats[c];

  return (
    <div>
      <div className="demo-controls">
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Cleaning before ICA"
            options={[
              { value: 'drift', label: 'Drift terms only' },
              { value: '24P+2P', label: '+ 24 motion + WM/CSF' },
            ]}
            value={clean}
            onChange={setClean}
          />
        </div>
        <Segmented
          label="Smoothing (in-plane FWHM)"
          options={[
            { value: '0', label: 'None' },
            { value: '6', label: '6 mm' },
          ]}
          value={fwhm}
          onChange={setFwhm}
        />
        <Segmented
          label="Components"
          options={[
            { value: '5', label: '5' },
            { value: '10', label: '10' },
            { value: '20', label: '20' },
          ]}
          value={k}
          onChange={setK}
        />
        <div>
          <div className="demo-sub">Random start</div>
          <button type="button" className="demo-button" onClick={() => setSeed((s) => s + 1)} disabled={loading}>
            Run again (start {seed + 1})
          </button>
        </div>
      </div>
      {error && <p className="demo-note">The data could not be loaded.</p>}
      {!error && loading && (
        <Progress
          value={d ? progress : 0}
          label={
            !runs
              ? 'Loading three real runs…'
              : !d
                ? 'Cleaning the slices…'
                : `Running FastICA on ${d.pixels.length} voxels × ${d.series.length * d.series[0][0].length} volumes…`
          }
        />
      )}
      {!error && !loading && d && view && f && tcPlot && (
        <>
          <div className="demo-readout">
            <span>
              components <b>{view.ica.maps.length}</b>:{' '}
              {Object.entries(counts)
                .sort((a, b) => b[1] - a[1])
                .map(([kind, n]) => `${n} ${kind}`)
                .join(', ')}
            </span>
            <span>
              variance kept by PCA <b>{Math.round(100 * view.ica.pcaRetained)} %</b>
            </span>
            <span>
              FastICA{' '}
              <b>
                {view.ica.iterations < MAX_ITER ? `converged in ${view.ica.iterations} iterations` : `stopped at ${MAX_ITER} iterations`}
              </b>
            </span>
            <span>
              dual regression, median r with the group maps:{' '}
              {view.dualR.map((r, i) => {
                const m = [...r].sort((a, b) => a - b)[Math.floor(r.length / 2)];
                return (
                  <span key={i}>
                    {i ? ', ' : ''}
                    {RUN_LABELS[i].toLowerCase()} <b>{fmt(m, 2)}</b>
                  </span>
                );
              })}
            </span>
            {stability && (
              <span>
                match to start {seed - 1}: median |r|{' '}
                <b>{fmt([...stability].sort((a, b) => a - b)[Math.floor(stability.length / 2)], 2)}</b>, lowest{' '}
                <b>{fmt(Math.min(...stability), 2)}</b>
              </span>
            )}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))',
              gap: '0.4rem',
              margin: '0.6rem 0',
            }}
          >
            {view.ica.maps.map((m, i) => (
              <div key={i}>
                <SliceMap
                  d={d}
                  values={m}
                  thr={mapThreshold(m)}
                  title={`IC ${i + 1}`}
                  note={`${fmt(100 * view.ica.explained[i], 2)} % · FD r ${fmt(view.feats[i].fdCorr, 2)}${stability ? ` · s ${fmt(stability[i], 2)}` : ''}`}
                  selected={i === c}
                  onClick={() => setSel(i)}
                  ariaLabel={`Component ${i + 1}, ${view.feats[i].kind}`}
                />
                <div
                  style={{
                    fontSize: '0.72rem',
                    textAlign: 'center',
                    color: KIND_COLOR[view.feats[i].kind],
                    fontWeight: 600,
                  }}
                >
                  {view.feats[i].kind}
                </div>
              </div>
            ))}
          </div>
          <div className="demo-pair">
            <SliceMap d={d} values={view.ica.maps[c]} thr={mapThreshold(view.ica.maps[c])} title={`IC ${c + 1}: group map`} lr />
            <table className="demo-table" data-testid="ica-features">
              <tbody>
                <tr>
                  <th colSpan={2} style={{ textAlign: 'left' }}>
                    IC {c + 1}: <span style={{ color: KIND_COLOR[f.kind] }}>{f.kind}</span>
                  </th>
                </tr>
                <tr>
                  <td>top 10 % of voxels: |z| above</td>
                  <td>{fmt(mapThreshold(view.ica.maps[c]), 2)}</td>
                </tr>
                <tr>
                  <td>of which grey / white matter</td>
                  <td>
                    {Math.round(100 * f.gm)} % / {Math.round(100 * f.wm)} %{' '}
                    <span style={{ color: 'var(--text-muted)' }}>(slice: 50 / 48 %)</span>
                  </td>
                </tr>
                <tr>
                  <td>at the brain edge</td>
                  <td>
                    {Math.round(100 * f.edge)} % <span style={{ color: 'var(--text-muted)' }}>(slice: 7 %)</span>
                  </td>
                </tr>
                <tr>
                  <td>left–right symmetry r</td>
                  <td>{fmt(f.symmetry, 2)}</td>
                </tr>
                <tr>
                  <td>high-frequency content</td>
                  <td>{fmt(f.hfc, 2)}</td>
                </tr>
                <tr>
                  <td>largest |r| with FD (per run)</td>
                  <td>{fmt(f.fdCorr, 2)}</td>
                </tr>
                <tr>
                  <td>variance explained</td>
                  <td>{fmt(100 * view.ica.explained[c], 2)} %</td>
                </tr>
              </tbody>
            </table>
          </div>
          <LinePlot
            x={tcPlot.x}
            series={[
              { y: tcPlot.tc, label: 'time course', color: 'var(--accent)' },
              {
                y: tcPlot.fd,
                label: 'FD',
                color: 'var(--c-pitfall)',
                dashed: true,
              },
            ]}
            vlines={[
              { x: 168, label: RUN_LABELS[1] },
              { x: 336, label: RUN_LABELS[2] },
            ]}
            xLabel="volume (three runs, concatenated)"
            yLabel="z"
            yDomain={[-4, 6]}
            height={200}
            title={`IC ${c + 1} time course (solid) and framewise displacement (dashed); first run: ${RUN_LABELS[0]}`}
          />
          <div className="demo-sub" style={{ marginTop: '0.6rem' }}>
            Dual regression: IC {c + 1} back-projected onto each participant (stage 2 maps, top 10 % of voxels)
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '0.5rem',
            }}
          >
            {view.dual.map((dr, p) => (
              <SliceMap
                key={p}
                d={d}
                values={dr.maps[c]}
                thr={mapThreshold(dr.maps[c])}
                title={RUN_LABELS[p]}
                note={`r with group map ${fmt(view.dualR[p][c], 2)}`}
              />
            ))}
          </div>
        </>
      )}
      <p className="demo-note">
        {DATA_NOTE} The slices are cleaned (cosine drift terms, plus 24 motion parameters and the white-matter and CSF means if chosen),
        optionally smoothed within the slice, z-scored, concatenated in time and reduced by PCA before symmetric FastICA (log-cosh) runs in
        your browser. Maps are z-scored across voxels and show their strongest 10 % of voxels; warm and cool show the two signs. Labels are
        simple rules applied in this order, not a trained classifier: motion if the time course correlates with FD at |r| &gt; 0.35 in any
        run, high frequency if half its power lies above 0.13 Hz (ICA-AROMA&apos;s high-frequency content above 0.5), edge if more than 35 %
        of the strongest 10 % of voxels lie on the brain edge, CSF if more than 25 % lie in CSF, grey or white matter if more than 65 % or
        60 % of them do, mixed otherwise. &quot;s&quot; is each component&apos;s best match after a new random start.
      </p>
    </div>
  );
}
