/**
 * Small-volume correction on real maps: adults versus children, a region of interest chosen before looking,
 * and four ways to test it — whole-cortex permutation max-t, permutation max-t within the region (small-volume
 * correction), Bonferroni over the region's vertices, and one t test on the region's average.
 */
import { useMemo, useState } from 'react';
import { Segmented } from '../ui';
import { useSteps, type Steps } from '../connectivity/NetParts';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { Bar, MAP_OPTIONS, SurfLoading, q95, useSurfMap } from './ClParts';
import { tToP, twoSampleT } from '../../../lib/fmri/groupstats';
import { maxAbsIn, roiMeans, sample, sphereRoi, tThreshold, twoSampleKit } from '../../../lib/fmri/group-cluster';
import { rng } from '../../../lib/fmri/glm';
import { vertexNetwork, type MapName, type SurfData } from '../../../lib/fmri/realsurface';

const NPERM = 500;
type RoiId = 'mpfc' | 'rtpj' | 'prec' | 'dmn';
const ROIS: Record<RoiId, { label: string; centres?: [number, number, number][]; note: string }> = {
  mpfc: {
    label: 'Medial prefrontal',
    centres: [
      [-6, 50, 0],
      [6, 50, 0],
    ],
    note: 'within 12 mm of (±6, 50, 0)',
  },
  rtpj: { label: 'Right TPJ', centres: [[50, -55, 25]], note: 'within 12 mm of (50, −55, 25)' },
  prec: {
    label: 'Precuneus',
    centres: [
      [-6, -60, 40],
      [6, -60, 40],
    ],
    note: 'within 12 mm of (±6, −60, 40)',
  },
  dmn: { label: 'Whole default network', note: 'Yeo et al. (2011) 7-network atlas, network 7' },
};

function roiVerts(s: SurfData, id: RoiId): number[] {
  const r = ROIS[id];
  if (!r.centres) return Array.from({ length: s.nV }, (_, v) => v).filter((v) => vertexNetwork(s, v) === 7);
  const set = new Set<number>();
  for (const c of r.centres) for (const v of sphereRoi(s.mesh.mid, s.mesh.cortex, c, 12)) set.add(v);
  return [...set].sort((a, b) => a - b);
}

interface Null {
  whole: number;
  roi: Record<RoiId, number>;
}

function nullSteps(s: SurfData, Y: Float32Array, a: number[], b: number[], rois: Record<RoiId, number[]>): Steps<Null> {
  return (function* () {
    const rows = a.concat(b);
    const kit = twoSampleKit(Y, s.nV, rows);
    const { rand } = rng(1996);
    const whole: number[] = [];
    const roi = Object.fromEntries(Object.keys(ROIS).map((k) => [k, [] as number[]])) as Record<RoiId, number[]>;
    const buf = new Float64Array(s.nV);
    const all = Array.from({ length: s.nV }, (_, v) => v);
    for (let k = 0; k < NPERM; k++) {
      const t = kit.t(sample(rows, a.length, rand), buf);
      whole.push(maxAbsIn(t, all));
      for (const id of Object.keys(ROIS) as RoiId[]) roi[id].push(maxAbsIn(t, rois[id]));
      if (k % 20 === 19) yield (k + 1) / NPERM;
    }
    return {
      whole: q95(whole),
      roi: Object.fromEntries((Object.keys(ROIS) as RoiId[]).map((id) => [id, q95(roi[id])])) as Record<RoiId, number>,
    };
  })();
}

export default function ClSvcDemo() {
  const [map, setMap] = useState<MapName>('seed');
  const [roiId, setRoiId] = useState<RoiId>('mpfc');
  const { s, Y, error } = useSurfMap(map);

  const base = useMemo(() => {
    if (!s || !Y) return null;
    const all = s.meta.participants.map((_, i) => i);
    const a = all.filter((i) => s.meta.participants[i].group === 'adult');
    const b = all.filter((i) => s.meta.participants[i].group === 'child');
    const rois = Object.fromEntries((Object.keys(ROIS) as RoiId[]).map((id) => [id, roiVerts(s, id)])) as Record<RoiId, number[]>;
    return { a, b, rois, t: twoSampleKit(Y, s.nV, a.concat(b)).t(a), df: a.length + b.length - 2 };
  }, [s, Y]);

  const { value: nul, progress } = useSteps(base ? `cl-svc|${map}` : null, () => nullSteps(s!, Y!, base!.a, base!.b, base!.rois));

  const res = useMemo(() => {
    if (!s || !Y || !base) return null;
    const roi = base.rois[roiId];
    const bonf = tThreshold(0.05 / roi.length, base.df);
    const peak = maxAbsIn(base.t, roi);
    const means = roiMeans(Y, s.nV, s.nSub, roi);
    const tm = twoSampleT(means, 1, base.a, base.b).t[0];
    const count = (thr: number) => roi.filter((v) => Math.abs(base.t[v]) > thr).length;
    const inRoi = new Uint8Array(s.nV);
    for (const v of roi) inRoi[v] = 1;
    const thrShown = nul ? nul.roi[roiId] : bonf;
    const values = Float64Array.from(base.t, (t, v) => (inRoi[v] && Math.abs(t) > thrShown ? t : NaN));
    // Outline: region vertices on its border (a neighbour outside the region).
    const outline = roi.filter((v) => Array.from(s.mesh.adj[v]).some((u) => !inRoi[u]));
    return { roi, bonf, peak, tm, pm: tToP(tm, base.df), count, values, outline };
  }, [s, Y, base, roiId, nul]);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAP_OPTIONS} value={map} onChange={setMap} />
        <Segmented
          label="Region of interest (chosen in advance)"
          options={(Object.keys(ROIS) as RoiId[]).map((id) => ({ value: id, label: ROIS[id].label }))}
          value={roiId}
          onChange={setRoiId}
        />
      </div>
      {!s || !res || !base ? (
        <SurfLoading error={error} />
      ) : (
        <>
          {!nul && <Bar progress={progress} what={`Permutation null (${NPERM} relabellings)…`} />}
          <SurfaceView
            mesh={s.mesh}
            values={res.values}
            vmax={5}
            outline={res.outline}
            title={`${ROIS[roiId].label}: vertices significant after small-volume correction`}
            ariaLabel="Region of interest outlined on the cortical surface"
          />
          <SurfColorbar vmax={5} label="t (red: adults higher)" />
          <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
            <table className="demo-table">
              <thead>
                <tr>
                  <th>Test ({res.roi.length} vertices in the region)</th>
                  <th>Threshold</th>
                  <th>Significant vertices in region</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Whole-cortex permutation max-t</td>
                  <td>{nul ? `|t| > ${nul.whole.toFixed(2)}` : '…'}</td>
                  <td>{nul ? res.count(nul.whole) : '…'}</td>
                </tr>
                <tr>
                  <td>Small-volume: permutation max-t in the region</td>
                  <td>{nul ? `|t| > ${nul.roi[roiId].toFixed(2)}` : '…'}</td>
                  <td>{nul ? res.count(nul.roi[roiId]) : '…'}</td>
                </tr>
                <tr>
                  <td>Small-volume: Bonferroni over the region</td>
                  <td>|t| &gt; {res.bonf.toFixed(2)}</td>
                  <td>{res.count(res.bonf)}</td>
                </tr>
                <tr>
                  <td>One test on the region&apos;s average</td>
                  <td>t = {res.tm.toFixed(2)}</td>
                  <td>p = {res.pm < 0.001 ? res.pm.toExponential(1) : res.pm.toFixed(3)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="demo-readout">
            <span>
              peak |t| in the region <b>{res.peak.toFixed(2)}</b>
            </span>
            <span>
              region: <b>{ROIS[roiId].note}</b>
            </span>
          </div>
        </>
      )}
      <p className="demo-note">
        Real data: adults (33) against children (122) in ds000228, two-sample t at each fsaverage4 vertex. Spheres are measured on the
        mid-thickness surface (both hemispheres for midline regions). Permutation thresholds are the 95th percentile of the largest |t| over
        the whole cortex, or over the region only, in {NPERM} random relabellings. The region average is each participant&apos;s mean over
        the region&apos;s vertices, compared between groups with one t test.
      </p>
    </div>
  );
}
