/**
 * TFCE on real maps: adults versus children, the TFCE-enhanced map for chosen E and H, and permutation
 * family-wise error thresholds for vertex-wise max-t, cluster extent (CDT p < .001) and TFCE, side by side.
 */
import { useMemo, useState } from 'react';
import { Segmented, Slider } from '../ui';
import { useSteps, type Steps } from '../connectivity/NetParts';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { Bar, MAP_OPTIONS, SurfLoading, q95, useSurfMap } from './ClParts';
import { maxClusterTwoSided, sample, significantClusters, tfceTwoSided, tThreshold, twoSampleKit } from '../../../lib/fmri/group-cluster';
import { rng } from '../../../lib/fmri/glm';
import type { MapName, SurfData } from '../../../lib/fmri/realsurface';

const NPERM = 200;
const STEPS = 25;
type Show = 'tfce' | 'maxt' | 'cluster';

interface Null {
  maxT: number;
  cluster: number;
  tfce: number;
}

function nullSteps(s: SurfData, Y: Float32Array, a: number[], b: number[], E: number, H: number): Steps<Null> {
  return (function* () {
    const rows = a.concat(b);
    const kit = twoSampleKit(Y, s.nV, rows);
    const c = tThreshold(0.001, kit.df);
    const { rand } = rng(2009);
    const mt: number[] = [];
    const mc: number[] = [];
    const me: number[] = [];
    const buf = new Float64Array(s.nV);
    for (let k = 0; k < NPERM; k++) {
      const t = kit.t(sample(rows, a.length, rand), buf);
      let m = 0;
      for (let v = 0; v < s.nV; v++) m = Math.max(m, Math.abs(t[v]));
      mt.push(m);
      mc.push(maxClusterTwoSided(t, s.mesh.adj, c, s.mesh.cArea));
      const e = tfceTwoSided(t, s.mesh.adj, s.mesh.cArea, { E, H, steps: STEPS });
      let x = 0;
      for (let v = 0; v < s.nV; v++) x = Math.max(x, Math.abs(e[v]));
      me.push(x);
      if (k % 5 === 4) yield (k + 1) / NPERM;
    }
    return { maxT: q95(mt), cluster: q95(mc), tfce: q95(me) };
  })();
}

export default function ClTfceDemo() {
  const [map, setMap] = useState<MapName>('isc');
  const [E, setE] = useState(1);
  const [H, setH] = useState(2);
  const [show, setShow] = useState<Show>('tfce');
  const { s, Y, error } = useSurfMap(map);

  const obs = useMemo(() => {
    if (!s || !Y) return null;
    const all = s.meta.participants.map((_, i) => i);
    const a = all.filter((i) => s.meta.participants[i].group === 'adult');
    const b = all.filter((i) => s.meta.participants[i].group === 'child');
    const kit = twoSampleKit(Y, s.nV, a.concat(b));
    const t = kit.t(a);
    return { a, b, t, df: kit.df, e: tfceTwoSided(t, s.mesh.adj, s.mesh.cArea, { E, H, steps: STEPS }) };
  }, [s, Y, E, H]);

  const { value: nul, progress } = useSteps(obs ? `cl-tfce|${map}|${E}|${H}` : null, () => nullSteps(s!, Y!, obs!.a, obs!.b, E, H));

  const res = useMemo(() => {
    if (!s || !obs || !nul) return null;
    const c = tThreshold(0.001, obs.df);
    const cl = significantClusters(obs.t, s.mesh.adj, c, s.mesh.cArea, nul.cluster);
    const sig = {
      maxt: Uint8Array.from(obs.t, (t) => (Math.abs(t) > nul.maxT ? 1 : 0)),
      cluster: Uint8Array.from(cl, (x) => (x !== 0 ? 1 : 0)),
      tfce: Uint8Array.from(obs.e, (e) => (Math.abs(e) > nul.tfce ? 1 : 0)),
    };
    const count = (m: Uint8Array) => m.reduce((p, q) => p + q, 0);
    let both = 0;
    let tfceOnly = 0;
    for (let v = 0; v < s.nV; v++) {
      if (sig.tfce[v] && sig.cluster[v]) both++;
      if (sig.tfce[v] && !sig.cluster[v]) tfceOnly++;
    }
    return { sig, n: { maxt: count(sig.maxt), cluster: count(sig.cluster), tfce: count(sig.tfce) }, both, tfceOnly };
  }, [s, obs, nul]);

  const shown = useMemo(() => {
    if (!obs) return null;
    if (show === 'tfce' || !res) {
      // In thousands, so that the colour bar labels stay short.
      const m = Float64Array.from(obs.e, (e) => e / 1000);
      if (res) for (let v = 0; v < m.length; v++) if (!res.sig.tfce[v]) m[v] = NaN;
      return { values: m, vmax: Math.max(...Array.from(obs.e, Math.abs)) / 1000, label: 'TFCE, thousands' };
    }
    const mask = res.sig[show];
    return { values: Float64Array.from(obs.t, (t, v) => (mask[v] ? t : NaN)), vmax: 6, label: 't' };
  }, [obs, res, show]);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAP_OPTIONS} value={map} onChange={setMap} />
        <Segmented
          label="Show what survives (FWE 5 %)"
          options={[
            { value: 'tfce' as Show, label: 'TFCE' },
            { value: 'cluster' as Show, label: 'Cluster (CDT .001)' },
            { value: 'maxt' as Show, label: 'Vertex max-t' },
          ]}
          value={show}
          onChange={setShow}
        />
      </div>
      <div className="demo-controls">
        <Slider label="E (extent exponent)" value={E} min={0.5} max={2} step={0.5} onChange={setE} />
        <Slider label="H (height exponent)" value={H} min={1} max={3} step={0.5} onChange={setH} />
      </div>
      {!s || !obs || !shown ? (
        <SurfLoading error={error} />
      ) : (
        <>
          {!nul && <Bar progress={progress} what={`Permutation null (${NPERM} relabellings; TFCE recomputed for each)…`} />}
          <SurfaceView
            mesh={s.mesh}
            values={shown.values}
            vmax={shown.vmax}
            title={
              nul
                ? `Adults vs children: ${show === 'tfce' ? 'TFCE' : show === 'cluster' ? 'cluster' : 'vertex-wise'} FWE-significant vertices`
                : 'Adults vs children: TFCE map'
            }
            ariaLabel="Map on the inflated cortical surface"
          />
          <SurfColorbar vmax={shown.vmax} label={`${shown.label} (red: adults higher)`} />
          {res && nul && (
            <div className="demo-readout">
              <span>
                significant vertices: max-t <b>{res.n.maxt}</b> · cluster <b>{res.n.cluster}</b> · TFCE <b>{res.n.tfce}</b> (of {s.nV})
              </span>
              <span>
                TFCE and cluster agree on <b>{res.both}</b>; TFCE only <b>{res.tfceOnly}</b>
              </span>
              <span>
                thresholds: |t| &gt; <b>{nul.maxT.toFixed(2)}</b>, cluster &gt; <b>{Math.round(nul.cluster)} mm²</b>, TFCE &gt;{' '}
                <b>{Math.round(nul.tfce)}</b>
              </span>
            </div>
          )}
        </>
      )}
      <p className="demo-note">
        Real data: two-sample t maps of 33 adults against 122 children (ds000228, fsaverage4 surface). TFCE uses vertex areas as extent and
        {` ${STEPS}`} threshold steps; positive and negative effects are enhanced separately. Each method&apos;s family-wise threshold is
        the 95th percentile of its maximum (largest |t|, largest cluster, largest |TFCE|) over {NPERM} random relabellings of the
        participants, so the three are compared at the same error rate. Values change slightly with the step count and the number of
        permutations.
      </p>
    </div>
  );
}
