/**
 * Cluster-extent inference on real maps: adults versus children (or a random relabelling), clusters formed at a
 * chosen threshold, and a permutation null of the largest cluster (two-sided) for family-wise error control.
 */
import { useMemo, useState } from 'react';
import { Segmented } from '../ui';
import { useSteps, type Steps } from '../connectivity/NetParts';
import SurfaceView from './SurfaceView';
import { Bar, MAP_OPTIONS, NullHistogram, SurfLoading, area, q95, useSurfMap } from './ClParts';
import { findClusters, permP } from '../../../lib/fmri/groupstats';
import { maxClusterTwoSided, negate, sample, tThreshold, twoSampleKit } from '../../../lib/fmri/group-cluster';
import { rng } from '../../../lib/fmri/glm';
import { vertexRegion, type MapName, type SurfData } from '../../../lib/fmri/realsurface';

const CDTS = [0.05, 0.01, 0.005, 0.001, 0.0001];
const CDT_LABELS = ['.05', '.01', '.005', '.001', '.0001'];
const NPERM = 500;
type Contrast = 'real' | 'null';

interface Null {
  /** Largest cluster area (two-sided) of each permutation, for each CDT. */
  max: number[][];
}

function nullSteps(s: SurfData, Y: Float32Array, a: number[], b: number[], seed: number): Steps<Null> {
  return (function* () {
    const rows = a.concat(b);
    const kit = twoSampleKit(Y, s.nV, rows);
    const thr = CDTS.map((p) => tThreshold(p, kit.df));
    const { rand } = rng(seed);
    const max: number[][] = CDTS.map(() => []);
    const buf = new Float64Array(s.nV);
    for (let k = 0; k < NPERM; k++) {
      const t = kit.t(sample(rows, a.length, rand), buf);
      thr.forEach((h, j) => max[j].push(maxClusterTwoSided(t, s.mesh.adj, h, s.mesh.cArea)));
      if (k % 10 === 9) yield (k + 1) / NPERM;
    }
    return { max };
  })();
}

export default function ClClusterDemo() {
  const [map, setMap] = useState<MapName>('isc');
  const [contrast, setContrast] = useState<Contrast>('real');
  const [draw, setDraw] = useState(1);
  const [cdt, setCdt] = useState('3');
  const { s, Y, error } = useSurfMap(map);
  const j = Number(cdt);

  const groups = useMemo(() => {
    if (!s) return null;
    const all = s.meta.participants.map((_, i) => i);
    const adults = all.filter((i) => s.meta.participants[i].group === 'adult');
    const children = all.filter((i) => s.meta.participants[i].group === 'child');
    if (contrast === 'real') return { a: adults, b: children };
    // Random relabelling: 33 "adults" drawn from everybody.
    const a = sample(all, adults.length, rng(7919 * draw).rand);
    const inA = new Set(a);
    return { a, b: all.filter((i) => !inA.has(i)) };
  }, [s, contrast, draw]);

  const obs = useMemo(() => {
    if (!s || !Y || !groups) return null;
    const kit = twoSampleKit(Y, s.nV, groups.a.concat(groups.b));
    const t = kit.t(groups.a);
    return { t, df: kit.df };
  }, [s, Y, groups]);

  const key = s && Y && groups ? `cl-null|${map}|${contrast}|${contrast === 'null' ? draw : 0}` : null;
  const { value: nul, progress } = useSteps(key, () => nullSteps(s!, Y!, groups!.a, groups!.b, 17 + draw));

  const res = useMemo(() => {
    if (!s || !obs) return null;
    const thr = tThreshold(CDTS[j], obs.df);
    const extent = nul ? q95(nul.max[j]) : Infinity;
    const clusters: {
      sign: number;
      area: number;
      size: number;
      peak: number;
      peakV: number;
      regions: number;
      p: number;
      verts: number[];
    }[] = [];
    for (const sign of [1, -1]) {
      const c = findClusters(sign === 1 ? obs.t : negate(obs.t), s.mesh.adj, thr, s.mesh.cArea);
      c.area.forEach((ar, k) => {
        const verts: number[] = [];
        for (let v = 0; v < s.nV; v++) if (c.label[v] === k) verts.push(v);
        const regions = new Set(verts.map((v) => vertexRegion(s, v))).size;
        clusters.push({
          sign,
          area: ar,
          size: c.size[k],
          peak: sign * c.peak[k],
          peakV: c.peakVertex[k],
          regions,
          p: nul ? permP(ar, nul.max[j]) : NaN,
          verts,
        });
      });
    }
    clusters.sort((x, y) => y.area - x.area);
    const labels = new Int32Array(s.nV).fill(-1);
    let nSig = 0;
    clusters.forEach((c) => {
      const sig = c.area > extent;
      if (sig) nSig++;
      for (const v of c.verts) labels[v] = sig ? nSig : 0;
    });
    const supra = clusters.reduce((acc, c) => acc + c.size, 0);
    return { thr, extent, clusters, labels, nSig, supra };
  }, [s, obs, nul, j]);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAP_OPTIONS} value={map} onChange={setMap} />
        <Segmented
          label="Groups"
          options={[
            { value: 'real' as Contrast, label: 'Adults vs children' },
            { value: 'null' as Contrast, label: 'Random relabelling' },
          ]}
          value={contrast}
          onChange={setContrast}
        />
        <Segmented
          label="Cluster-forming threshold (two-sided p)"
          options={CDT_LABELS.map((l, i) => ({ value: String(i), label: l }))}
          value={cdt}
          onChange={setCdt}
        />
      </div>
      {contrast === 'null' && (
        <p style={{ margin: '0.5rem 0 0' }}>
          <button type="button" className="demo-button" onClick={() => setDraw((d) => d + 1)}>
            Draw another relabelling
          </button>
        </p>
      )}
      {!s || !res ? (
        <SurfLoading error={error} />
      ) : (
        <>
          {!nul && <Bar progress={progress} what={`Permutation null (${NPERM} relabellings, all thresholds at once)…`} />}
          <div className="demo-row">
            <SurfaceView
              mesh={s.mesh}
              labels={res.labels}
              labelColors={['#c9cdd6', '#d62728', '#1f77b4', '#ff7f0e', '#2ca02c', '#9467bd', '#8c564b', '#e377c2', '#17becf', '#bcbd22']}
              title={`Clusters at |t| > ${res.thr.toFixed(2)} (grey: not significant)`}
              ariaLabel="Clusters on the inflated cortical surface"
            />
            {nul ? (
              <NullHistogram
                values={nul.max[j]}
                xLabel="Largest cluster in each relabelling (mm², either sign)"
                title="Permutation null of the largest cluster"
                markers={[
                  { x: res.extent, label: `5 % FWE: ${area(res.extent)}`, color: 'var(--c-pitfall)', dashed: true },
                  ...(res.clusters.length
                    ? [{ x: res.clusters[0].area, label: `observed: ${area(res.clusters[0].area)}`, color: 'var(--accent)' }]
                    : []),
                ]}
              />
            ) : (
              <div />
            )}
          </div>
          <div className="demo-readout">
            <span>
              suprathreshold vertices <b>{res.supra}</b> of {s.nV}
            </span>
            <span>
              clusters <b>{res.clusters.length}</b>
            </span>
            <span>
              cluster-level FWE threshold <b>{nul ? area(res.extent) : '…'}</b>
            </span>
            <span>
              significant clusters <b>{nul ? res.nSig : '…'}</b>
            </span>
          </div>
          {nul && res.clusters.length > 0 && (
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
              <table className="demo-table">
                <thead>
                  <tr>
                    <th>Cluster</th>
                    <th>Area</th>
                    <th>Vertices</th>
                    <th>Peak t</th>
                    <th>Peak region</th>
                    <th>Regions spanned</th>
                    <th>p (FWE)</th>
                  </tr>
                </thead>
                <tbody>
                  {res.clusters.slice(0, 5).map((c, k) => (
                    <tr key={k}>
                      <td>
                        {c.sign > 0
                          ? contrast === 'real'
                            ? 'adults > children'
                            : 'group 1 > 2'
                          : contrast === 'real'
                            ? 'children > adults'
                            : 'group 2 > 1'}
                      </td>
                      <td>{area(c.area)}</td>
                      <td>{c.size}</td>
                      <td>{c.peak.toFixed(1)}</td>
                      <td>
                        {vertexRegion(s, c.peakV)
                          .replace(/ unknown$/, ' (no atlas label)')
                          .replace(/ corpuscallosum$/, ' medial wall')}
                      </td>
                      <td>{c.regions}</td>
                      <td>{c.p < 0.002 ? '< .002' : c.p.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <p className="demo-note">
        Real data: per-participant maps of 155 participants of OpenNeuro ds000228 (33 adults, 122 children aged 3–12, watching a short film)
        on the fsaverage4 surface. Two-sample t at each vertex; clusters are connected vertices with |t| above the threshold (positive and
        negative separately), measured by their area on the average surface. The null distribution comes from {NPERM} random relabellings of
        the participants into groups of the same sizes; the largest cluster of either sign is recorded for each, and an observed cluster is
        significant if it is larger than 95 % of them. &quot;Regions spanned&quot; counts Desikan–Killiany atlas regions touched by the
        cluster.
      </p>
    </div>
  );
}
