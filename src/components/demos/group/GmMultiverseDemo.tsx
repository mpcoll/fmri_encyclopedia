/**
 * A multiverse on real data: "do adults and children differ?" answered 144 ways (4 regions × 3 motion exclusions
 * × motion covariate or not × 3 definitions of the child group × outlier removal or not) on intersubject
 * correlation or posterior cingulate connectivity, shown as a specification curve.
 */
import { useMemo, useState } from 'react';
import { Segmented, fmt, linearScale, niceTicks } from '../ui';
import { GmLoading, regionVertices, useSurfMaps } from './GmParts';
import {
  CHILD_LABELS,
  EXCLUSION_LABELS,
  enumerateSpecs,
  roiMeans,
  runSpec,
  type Spec,
  type SpecResult,
} from '../../../lib/fmri/group-models';
import type { MapName, SurfData } from '../../../lib/fmri/realsurface';

const ROIS: Record<string, string> = {
  medialorbitofrontal: 'medial orbitofrontal',
  posteriorcingulate: 'posterior cingulate',
  superiortemporal: 'superior temporal',
  inferiorparietal: 'inferior parietal',
};
const MAPS: { value: MapName; label: string }[] = [
  { value: 'isc', label: 'Intersubject correlation' },
  { value: 'seed', label: 'Posterior cingulate connectivity' },
];
type Colour = 'sig' | 'covariate' | 'children' | 'roi';

function regionValues(s: SurfData, dk: Int16Array, Y: Float32Array, name: string): number[] {
  const verts = regionVertices(s, dk, name);
  return roiMeans(
    Y,
    s.nV,
    s.meta.participants.map((_, i) => i),
    verts,
  );
}

const ROWS: { key: string; label: string; test: (r: Spec) => boolean }[] = [
  ...Object.entries(ROIS).map(([k, l]) => ({ key: `roi-${k}`, label: l, test: (r: Spec) => r.roi === k })),
  { key: 'ex-none', label: EXCLUSION_LABELS.none, test: (r) => r.exclusion === 'none' },
  { key: 'ex-0.5', label: `exclude ${EXCLUSION_LABELS['fd0.5']}`, test: (r) => r.exclusion === 'fd0.5' },
  { key: 'ex-0.3', label: `exclude ${EXCLUSION_LABELS['fd0.3']}`, test: (r) => r.exclusion === 'fd0.3' },
  { key: 'cov', label: 'motion covariate', test: (r) => r.covariate },
  { key: 'ch-all', label: CHILD_LABELS.all, test: (r) => r.children === 'all' },
  { key: 'ch-old', label: CHILD_LABELS.older, test: (r) => r.children === 'older' },
  { key: 'ch-young', label: CHILD_LABELS.younger, test: (r) => r.children === 'younger' },
  { key: 'out', label: 'drop values > 3 SD', test: (r) => r.outliers },
];

function colourOf(r: SpecResult, mode: Colour): string {
  if (mode === 'sig') return r.p < 0.05 ? (r.t > 0 ? 'var(--c-choose)' : 'var(--c-pitfall)') : 'var(--text-muted)';
  if (mode === 'covariate') return r.covariate ? 'var(--accent)' : 'var(--c-decide)';
  if (mode === 'children') return r.children === 'all' ? 'var(--accent)' : r.children === 'older' ? 'var(--c-choose)' : 'var(--c-pitfall)';
  const k = Object.keys(ROIS).indexOf(r.roi);
  return ['var(--accent)', 'var(--c-pitfall)', 'var(--c-choose)', 'var(--c-decide)'][k];
}

function SpecCurve(props: { res: SpecResult[]; mode: Colour }) {
  const { res, mode } = props;
  const W = 680;
  const left = 150;
  const top = 20;
  const curveH = 200;
  const rowH = 11;
  const H = top + curveH + 18 + ROWS.length * rowH + 8;
  const ts = res.map((r) => r.t);
  const lo = Math.min(-2.5, ...ts) - 0.3;
  const hi = Math.max(2.5, ...ts) + 0.3;
  const sx = (k: number) => left + ((k + 0.5) / res.length) * (W - left - 8);
  const sy = linearScale([lo, hi], [top + curveH, top]);
  const dx = (W - left - 8) / res.length;
  return (
    <svg
      className="demo-plot"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Specification curve: t for adults minus children in each analysis, sorted"
    >
      <text x={0} y={13} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
        t for adults − children, one bar per analysis, sorted
      </text>
      {niceTicks(lo, hi, 6).map((v) => (
        <g key={v}>
          <line x1={left} x2={W - 8} y1={sy(v)} y2={sy(v)} className="grid" />
          <text x={left - 6} y={sy(v) + 4} className="tick" textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      {[-1.97, 1.97].map((v) => (
        <line key={v} x1={left} x2={W - 8} y1={sy(v)} y2={sy(v)} stroke="var(--text-muted)" strokeDasharray="4 3" />
      ))}
      <text x={left - 6} y={top + curveH / 2} className="tick" textAnchor="end" transform={`rotate(-90 ${left - 34} ${top + curveH / 2})`}>
        t
      </text>
      {res.map((r, k) => (
        <line key={k} x1={sx(k)} x2={sx(k)} y1={sy(0)} y2={sy(r.t)} stroke={colourOf(r, mode)} strokeWidth={Math.max(1.5, dx * 0.8)} />
      ))}
      {ROWS.map((row, j) => {
        const y = top + curveH + 18 + j * rowH;
        return (
          <g key={row.key}>
            <text x={left - 6} y={y + 4} className="tick" textAnchor="end" style={{ fontSize: 9 }}>
              {row.label}
            </text>
            {res.map((r, k) =>
              row.test(r) ? (
                <rect key={k} x={sx(k) - dx * 0.4} y={y - 3} width={Math.max(1, dx * 0.8)} height={7} fill="var(--text)" />
              ) : null,
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function GmMultiverseDemo() {
  const { s, maps, dk, error } = useSurfMaps(['isc', 'seed']);
  const [mapName, setMapName] = useState<MapName>('isc');
  const [mode, setMode] = useState<Colour>('sig');
  const Y = maps[mapName];

  const res = useMemo(() => {
    if (!s || !Y || !dk) return null;
    const vals = Object.fromEntries(Object.keys(ROIS).map((k) => [k, regionValues(s, dk, Y, k)]));
    const out = enumerateSpecs(Object.keys(ROIS)).map((sp) => runSpec(sp, vals[sp.roi], s.meta.participants));
    out.sort((a, b) => a.t - b.t);
    return out;
  }, [s, Y, dk]);

  if (!s || !Y || !res) return <GmLoading error={error} />;
  const pos = res.filter((r) => r.p < 0.05 && r.t > 0).length;
  const neg = res.filter((r) => r.p < 0.05 && r.t < 0).length;
  const med = res[Math.floor(res.length / 2)].t;
  const medianT = (f: (r: SpecResult) => boolean) => {
    const sub = res
      .filter(f)
      .map((r) => r.t)
      .sort((a, b) => a - b);
    return sub[Math.floor(sub.length / 2)];
  };
  const byCov = (c: boolean) => medianT((r) => r.covariate === c);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAPS} value={mapName} onChange={setMapName} />
        <Segmented
          label="Colour the bars by"
          options={[
            { value: 'sig' as Colour, label: 'p < 0.05' },
            { value: 'covariate' as Colour, label: 'Motion covariate' },
            { value: 'children' as Colour, label: 'Child group' },
            { value: 'roi' as Colour, label: 'Region' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>
      <SpecCurve res={res} mode={mode} />
      <div className="demo-legend">
        {mode === 'sig' && (
          <>
            <span style={{ ['--sw' as string]: 'var(--c-choose)' }}>adults higher, p &lt; 0.05</span>
            <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>children higher, p &lt; 0.05</span>
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>not significant</span>
          </>
        )}
        {mode === 'covariate' && (
          <>
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>with motion covariate</span>
            <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>without</span>
          </>
        )}
        {mode === 'children' && (
          <>
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>{CHILD_LABELS.all}</span>
            <span style={{ ['--sw' as string]: 'var(--c-choose)' }}>{CHILD_LABELS.older}</span>
            <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>{CHILD_LABELS.younger}</span>
          </>
        )}
        {mode === 'roi' &&
          Object.values(ROIS).map((l, k) => (
            <span key={l} style={{ ['--sw' as string]: ['var(--accent)', 'var(--c-pitfall)', 'var(--c-choose)', 'var(--c-decide)'][k] }}>
              {l}
            </span>
          ))}
      </div>
      <div className="demo-readout">
        <span>
          analyses <b>{res.length}</b>: adults higher (p &lt; 0.05) <b>{pos}</b>, children higher <b>{neg}</b>, neither{' '}
          <b>{res.length - pos - neg}</b>
        </span>
        <span>
          t from <b>{fmt(res[0].t, 2)}</b> to <b>{fmt(res[res.length - 1].t, 2)}</b>, median <b>{fmt(med, 2)}</b>
        </span>
        <span>
          median t without motion covariate <b>{fmt(byCov(false), 2)}</b>, with <b>{fmt(byCov(true), 2)}</b>
        </span>
        <span>
          median t by region:{' '}
          {Object.entries(ROIS).map(([k, l], i) => (
            <span key={k}>
              {i ? ', ' : ''}
              {l}{' '}
              <b>
                {fmt(
                  medianT((r) => r.roi === k),
                  2,
                )}
              </b>
            </span>
          ))}
        </span>
      </div>
      <p className="demo-note">
        Real data: region means (both hemispheres, Desikan–Killiany regions) of each ds000228 participant&apos;s map; each analysis is an
        ordinary least squares comparison of adults and children, with or without mean framewise displacement as a covariate. Every choice
        here is one a reasonable analyst could make and justify; none was chosen to produce a particular result.
      </p>
    </div>
  );
}
