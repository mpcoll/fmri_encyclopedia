/**
 * Why the region must be chosen before looking: on random relabellings of real data (no true group difference),
 * a small-volume correction around the peak of the same map is "significant" far more often than 5 %, while the
 * same correction in a region fixed in advance keeps its error rate.
 */
import { useState } from 'react';
import { Segmented } from '../ui';
import { useSteps, type Steps } from '../connectivity/NetParts';
import { Bar, MAP_OPTIONS, SurfLoading, pct, useSurfMap } from './ClParts';
import { maxAbsIn, sample, sphereRoi, tThreshold, twoSampleKit, wilson } from '../../../lib/fmri/group-cluster';
import { rng } from '../../../lib/fmri/glm';
import { vertexMni, type MapName, type SurfData } from '../../../lib/fmri/realsurface';

const SPLITS = 400;
const RADIUS = 12;

interface Result {
  peakHits: number;
  fixedHits: number;
  peakRoiSize: number;
  fixedRoiSize: number;
}

function steps(s: SurfData, Y: Float32Array): Steps<Result> {
  return (function* () {
    const all = s.meta.participants.map((_, i) => i);
    const nA = all.filter((i) => s.meta.participants[i].group === 'adult').length;
    const kit = twoSampleKit(Y, s.nV, all);
    const verts = Array.from({ length: s.nV }, (_, v) => v);
    const fixed = [
      ...new Set([
        ...sphereRoi(s.mesh.mid, s.mesh.cortex, [-6, 50, 0], RADIUS),
        ...sphereRoi(s.mesh.mid, s.mesh.cortex, [6, 50, 0], RADIUS),
      ]),
    ];
    const fixedThr = tThreshold(0.05 / fixed.length, kit.df);
    const { rand } = rng(4242);
    let peakHits = 0;
    let fixedHits = 0;
    let peakRoiSize = 0;
    const buf = new Float64Array(s.nV);
    for (let k = 0; k < SPLITS; k++) {
      const t = kit.t(sample(all, nA, rand), buf);
      let pv = 0;
      for (const v of verts) if (Math.abs(t[v]) > Math.abs(t[pv])) pv = v;
      const roi = sphereRoi(s.mesh.mid, s.mesh.cortex, vertexMni(s, pv), RADIUS);
      peakRoiSize += roi.length / SPLITS;
      if (maxAbsIn(t, roi) > tThreshold(0.05 / roi.length, kit.df)) peakHits++;
      if (maxAbsIn(t, fixed) > fixedThr) fixedHits++;
      if (k % 20 === 19) yield (k + 1) / SPLITS;
    }
    return { peakHits, fixedHits, peakRoiSize, fixedRoiSize: fixed.length };
  })();
}

export default function ClCircularSvcDemo() {
  const [map, setMap] = useState<MapName>('seed');
  const [run, setRun] = useState(false);
  const { s, Y, error } = useSurfMap(map);
  const { value: r, progress } = useSteps(run && s && Y ? `cl-circ|${map}` : null, () => steps(s!, Y!));
  const ci = (k: number) => wilson(k, SPLITS);
  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAP_OPTIONS} value={map} onChange={setMap} />
      </div>
      {!s ? (
        <SurfLoading error={error} />
      ) : !run ? (
        <p style={{ margin: '0.8rem 0', minHeight: '5rem' }}>
          <button type="button" className="demo-button" onClick={() => setRun(true)}>
            Run {SPLITS} random relabellings
          </button>
        </p>
      ) : !r ? (
        <Bar progress={progress} what="Relabelling participants…" />
      ) : (
        <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
          <table className="demo-table">
            <thead>
              <tr>
                <th>Region (radius {RADIUS} mm), Bonferroni within it</th>
                <th>Vertices</th>
                <th>Relabellings with a &quot;significant&quot; vertex</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Centred on the peak of the same map</td>
                <td>{Math.round(r.peakRoiSize)} (mean)</td>
                <td>
                  <b>{pct(r.peakHits / SPLITS, 1)}</b> (95 % CI {pct(ci(r.peakHits)[0], 1)}–{pct(ci(r.peakHits)[1], 1)})
                </td>
              </tr>
              <tr>
                <td>Medial prefrontal, fixed in advance</td>
                <td>{r.fixedRoiSize}</td>
                <td>
                  <b>{pct(r.fixedHits / SPLITS, 1)}</b> (95 % CI {pct(ci(r.fixedHits)[0], 1)}–{pct(ci(r.fixedHits)[1], 1)})
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="demo-note">
        Real data, no true effect: each relabelling assigns 33 of the 155 ds000228 participants at random to one group and the rest to the
        other. For each, a two-sample t map is computed and tested at α = .05 within a spherical region, either centred on the vertex with
        the largest |t| in that same map (circular) or fixed at medial prefrontal cortex before any data were seen. Seeded, so the numbers
        repeat.
      </p>
    </div>
  );
}
