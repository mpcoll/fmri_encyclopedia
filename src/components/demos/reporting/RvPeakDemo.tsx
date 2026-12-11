/**
 * A peak table built live from a real group map (ds000228): clusters above a threshold, each with its size, peak
 * statistic, peak coordinates (fsaverage4 mid-thickness, approximately MNI) and their Talairach equivalent
 * (icbm2tal), and the labels two atlases give the peak. Selecting a row shows how many regions and networks the
 * cluster spans.
 */
import { useMemo, useState } from 'react';
import SurfaceView, { LABEL_COLORS } from '../group/SurfaceView';
import { McLoading, useSurfMaps } from '../group/McParts';
import { Segmented, Slider } from '../ui';
import { groupGlm, twoSampleT } from '../../../lib/fmri/groupstats';
import { rowsWhere, vertexNetwork, vertexRegion, YEO7, type SurfData } from '../../../lib/fmri/realsurface';
import { composition, peakTable } from '../../../lib/fmri/reporting-vis';

type Contrast = 'isc-group' | 'isc-age' | 'seed-group';
const LABELS: Record<Contrast, string> = {
  'isc-group': 'Intersubject correlation, adults − children',
  'isc-age': 'Intersubject correlation, age within children',
  'seed-group': 'Posterior cingulate connectivity, adults − children',
};

function tMap(s: SurfData, Y: Float32Array, c: Contrast): Float64Array {
  if (c === 'isc-age') {
    const kids = rowsWhere(s, (p) => p.group === 'child');
    const ages = kids.map((i) => s.meta.participants[i].age);
    const m = ages.reduce((a, b) => a + b, 0) / ages.length;
    return groupGlm(
      Y,
      s.nV,
      kids,
      ages.map((a) => [1, a - m]),
      [0, 1],
    ).t;
  }
  return twoSampleT(
    Y,
    s.nV,
    rowsWhere(s, (p) => p.group === 'adult'),
    rowsWhere(s, (p) => p.group === 'child'),
  ).t;
}

const xyz = (v: [number, number, number]) => v.map((x) => Math.round(x)).join(', ');

export default function RvPeakDemo() {
  const { s, maps, error } = useSurfMaps(['isc', 'seed']);
  const [contrast, setContrast] = useState<Contrast>('isc-group');
  const [thr, setThr] = useState(3.5);
  const [sel, setSel] = useState(0);

  const t = useMemo(() => {
    const Y = maps[contrast.startsWith('isc') ? 'isc' : 'seed'];
    return s && Y ? tMap(s, Y, contrast) : null;
  }, [s, maps, contrast]);
  const rows = useMemo(() => (s && t ? peakTable(s, t, thr, 8) : []), [s, t, thr]);

  const labels = useMemo(() => {
    if (!s) return null;
    const l = new Int32Array(s.nV).fill(-1);
    rows.forEach((r, k) => r.vertices.forEach((v) => (l[v] = k)));
    return l;
  }, [s, rows]);

  if (!s || !t || !labels) return <McLoading error={error} />;
  const cur = rows[Math.min(sel, rows.length - 1)];
  const dk = cur ? composition(cur.vertices, (v) => vertexRegion(s, v)) : [];
  const yeo = cur ? composition(cur.vertices, (v) => (vertexNetwork(s, v) ? YEO7[vertexNetwork(s, v) - 1] : 'none')) : [];
  const shift = cur ? Math.hypot(cur.mni[0] - cur.tal[0], cur.mni[1] - cur.tal[1], cur.mni[2] - cur.tal[2]) : 0;
  const list = (c: { label: string; share: number }[]) =>
    c
      .slice(0, 4)
      .map((x) => `${x.label} ${Math.round(100 * x.share)} %`)
      .join(', ') + (c.length > 4 ? `, and ${c.length - 4} more` : '');

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Map (t)"
          options={(Object.keys(LABELS) as Contrast[]).map((c) => ({ value: c, label: LABELS[c] }))}
          value={contrast}
          onChange={(c) => {
            setContrast(c);
            setSel(0);
          }}
        />
        <Slider
          label="Cluster-forming threshold |t|"
          value={thr}
          min={2.5}
          max={5}
          step={0.05}
          onChange={(v) => {
            setThr(v);
            setSel(0);
          }}
          format={(v) => v.toFixed(2)}
        />
      </div>
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <table className="demo-table" style={{ fontSize: '0.78rem' }}>
          <thead>
            <tr>
              <th>#</th>
              <th>Sign</th>
              <th>Area (cm²)</th>
              <th>Peak t</th>
              <th>MNI x, y, z</th>
              <th>Talairach</th>
              <th>Desikan–Killiany (peak)</th>
              <th>Yeo network (peak)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, k) => (
              <tr
                key={k}
                onClick={() => setSel(k)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSel(k);
                  }
                }}
                style={{ cursor: 'pointer', background: k === sel ? 'var(--surface-2, rgba(0,0,0,0.06))' : undefined }}
                aria-selected={k === sel}
              >
                <td>
                  <span
                    style={{
                      display: 'inline-block',
                      width: 9,
                      height: 9,
                      borderRadius: 2,
                      background: LABEL_COLORS[k % LABEL_COLORS.length],
                      marginRight: 4,
                    }}
                  />
                  {r.cluster}
                </td>
                <td>{r.sign > 0 ? '+' : '−'}</td>
                <td>{(r.areaMm2 / 100).toFixed(1)}</td>
                <td>{r.peak.toFixed(2)}</td>
                <td>{xyz(r.mni)}</td>
                <td>{xyz(r.tal)}</td>
                <td>{r.region}</td>
                <td>{r.network}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="demo-note">No vertex passes this threshold.</p>}
      <SurfaceView
        mesh={s.mesh}
        values={t}
        threshold={thr}
        vmax={6}
        labels={labels}
        title={`Clusters (colours match the table): ${LABELS[contrast]}`}
        ariaLabel="Clusters of the selected map on the cortical surface, coloured as in the table"
        onPick={(v) => {
          if (v === null) return;
          const k = labels[v];
          if (k >= 0) setSel(k);
        }}
      />
      {cur && (
        <div className="demo-readout">
          <div>
            Cluster <b>{cur.cluster}</b>: {cur.vertices.length} vertices, peak t <b>{cur.peak.toFixed(2)}</b> at MNI ({xyz(cur.mni)}),
            Talairach ({xyz(cur.tal)}): the transform moves the peak by <b>{shift.toFixed(1)} mm</b>
          </div>
          <div>
            Desikan–Killiany regions in the cluster (<b>{dk.length}</b>): {list(dk)}
          </div>
          <div>
            Yeo networks in the cluster (<b>{yeo.length}</b>): {list(yeo)}
          </div>
        </div>
      )}
    </div>
  );
}
