/**
 * Coordinate-based versus image-based meta-analysis on real cortical maps (ds000228). Each "study" is a group of
 * participants analysed on its own; it reports only its local peaks above an uncorrected threshold (what a
 * coordinate meta-analysis receives) and, separately, its whole t map converted to z (what an image-based
 * meta-analysis receives). ALE combines the peaks, with a family-wise threshold from randomly relocated foci;
 * Stouffer's method combines the z maps, Bonferroni-corrected. Two scenarios: a known focal effect added to real
 * noise (each participant's second-minus-first-half map with a random sign flip), and the real effect of the film
 * half on posterior cingulate connectivity, with disjoint studies compared with the analysis of all 155 participants.
 */
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import SurfaceView, { SurfColorbar } from '../group/SurfaceView';
import { McLoading, useChunkedRun, useSurfMaps } from '../group/McParts';
import { Segmented, Slider } from '../ui';
import { rng } from '../../../lib/fmri/glm';
import { oneSampleT, quantile, shuffled } from '../../../lib/fmri/groupstats';
import { tQuantile } from '../../../lib/fmri/stats';
import { vertexMni, vertexRegion } from '../../../lib/fmri/realsurface';
import { ale, aleNullMax, buildKernels, dice, localPeaks, normQuantile, stouffer, tToZ } from '../../../lib/fmri/reporting-meta';

type Mode = 'known' | 'real';
type Shown = 'ref' | 'ale' | 'ibma';
type PThr = '0.001' | '0.01';
const N_PERM = 1000;
const CHUNK = 50;
const BLOB_CENTRE: [number, number, number] = [-56, -30, 8];
const BLOB_SD_MM = 8;

export default function RrMetaDemo() {
  const { s, maps, error } = useSurfMaps(['seed_h1', 'seed_h2']);
  const [mode, setMode] = useState<Mode>('known');
  const [K, setK] = useState(20);
  const [nWant, setN] = useState(20);
  const [d, setD] = useState(0.8);
  const [pThr, setPThr] = useState<PThr>('0.001');
  const [fwhm, setFwhm] = useState(12);
  const [shown, setShown] = useState<Shown>('ale');
  const [draw, setDraw] = useState(1);
  const [nullMax, setNullMax] = useState<Float64Array | null>(null);
  const run = useChunkedRun();

  const switchMode = (m: Mode) => {
    setMode(m);
    setDraw(1);
    if (m === 'real') {
      setK(8);
      setN(19);
    } else {
      setK(20);
      setN(20);
    }
  };

  // Geometry and the per-participant difference maps (first minus second half: connectivity that decreases).
  const base = useMemo(() => {
    const h1 = maps.seed_h1;
    const h2 = maps.seed_h2;
    if (!s || !h1 || !h2) return null;
    const nV = s.nV;
    const N = s.nSub;
    const Y = new Float32Array(N * nV);
    for (let i = 0; i < Y.length; i++) Y[i] = h1[i] - h2[i];
    const xyz = new Float64Array(nV * 3);
    for (let v = 0; v < nV; v++) xyz.set(vertexMni(s, v), v * 3);
    const all = [...Array(N).keys()];
    const refT = oneSampleT(Y, nV, all);
    // Known effect: a Gaussian bump (SD 8 mm) centred on the vertex nearest a left superior temporal location.
    let c = 0;
    let best = Infinity;
    for (let v = 0; v < nV; v++) {
      const dd = Math.hypot(xyz[v * 3] - BLOB_CENTRE[0], xyz[v * 3 + 1] - BLOB_CENTRE[1], xyz[v * 3 + 2] - BLOB_CENTRE[2]);
      if (dd < best) {
        best = dd;
        c = v;
      }
    }
    const blob = new Float64Array(nV);
    for (let v = 0; v < nV; v++) {
      const d2 = (xyz[v * 3] - xyz[c * 3]) ** 2 + (xyz[v * 3 + 1] - xyz[c * 3 + 1]) ** 2 + (xyz[v * 3 + 2] - xyz[c * 3 + 2]) ** 2;
      blob[v] = Math.exp(-d2 / (2 * BLOB_SD_MM * BLOB_SD_MM));
    }
    return { nV, N, Y, xyz, all, refT, blob, blobCentre: c };
  }, [s, maps]);

  const kernels = useMemo(() => (base ? buildKernels(base.xyz, s!.mesh.cArea, fwhm) : null), [base, s, fwhm]);

  const n = mode === 'real' && base ? Math.min(nWant, Math.floor(base.N / K)) : nWant;

  // The studies: peaks (for ALE) and z maps (for the image-based meta-analysis).
  const studies = useMemo(() => {
    if (!base || !s) return null;
    const { nV, N, Y, xyz, all, refT, blob } = base;
    const { rand } = rng(4242 + 97 * draw);
    const order = shuffled(all, rand);
    const tPeak = tQuantile(1 - Number(pThr), n - 1);
    const foci: number[][] = [];
    const z: Float64Array[] = [];
    const M = new Float32Array(n * nV);
    const idx = [...Array(n).keys()];
    for (let j = 0; j < K; j++) {
      let t: Float64Array;
      if (mode === 'real') {
        t = oneSampleT(Y, nV, order.slice(j * n, (j + 1) * n)).t;
      } else {
        const rows = shuffled(all, rand).slice(0, n);
        rows.forEach((r, i) => {
          const sg = rand() < 0.5 ? -1 : 1;
          for (let v = 0; v < nV; v++) M[i * nV + v] = sg * Y[r * nV + v] + d * refT.sd[v] * blob[v];
        });
        t = oneSampleT(M, nV, idx).t;
      }
      foci.push(localPeaks(t, s.mesh.adj, tPeak, xyz, 8));
      z.push(Float64Array.from(t, (x) => tToZ(x, n - 1)));
    }
    // Reference: the analysis of all 155 (real) or the true effect (known).
    const tBonf = tQuantile(1 - 0.05 / nV, N - 1);
    const ref = mode === 'real' ? Uint8Array.from(refT.t, (x) => (x > tBonf ? 1 : 0)) : Uint8Array.from(blob, (b) => (b > 0.5 ? 1 : 0));
    return { foci, z, ref, tBonf, tPeak, n, unused: mode === 'real' ? N - K * n : 0 };
  }, [base, s, mode, K, n, d, pThr, draw]);

  // Null distribution of the maximum ALE, in chunks.
  useEffect(() => {
    if (!base || !kernels || !studies) return;
    setNullMax(null);
    const out: number[] = [];
    const counts = studies.foci.map((f) => f.length);
    const { rand } = rng(777);
    run.start(
      N_PERM / CHUNK,
      () => out.push(...aleNullMax(counts, kernels, base.nV, CHUNK, rand)),
      () => setNullMax(Float64Array.from(out)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, kernels, studies]);

  const result = useMemo(() => {
    if (!base || !kernels || !studies) return null;
    const { nV, xyz } = base;
    const aleMap = ale(studies.foci, kernels, nV);
    const zMap = stouffer(studies.z);
    const zThr = normQuantile(1 - 0.05 / nV);
    const ibmaSig = Uint8Array.from(zMap, (x) => (x > zThr ? 1 : 0));
    const refIdx = [...studies.ref.keys()].filter((v) => studies.ref[v]);
    const nearRef = new Uint8Array(nV);
    for (let v = 0; v < nV; v++)
      for (const r of refIdx)
        if (Math.hypot(xyz[v * 3] - xyz[r * 3], xyz[v * 3 + 1] - xyz[r * 3 + 1], xyz[v * 3 + 2] - xyz[r * 3 + 2]) <= 10) {
          nearRef[v] = 1;
          break;
        }
    const allFoci = studies.foci.flat();
    return { aleMap, zMap, zThr, ibmaSig, refIdx, nearRef, allFoci };
  }, [base, kernels, studies]);

  if (!s || !base || !studies || !result) return <McLoading error={error} />;

  const aleThr = nullMax ? quantile(nullMax, 0.95) : NaN;
  const aleSig = nullMax ? Uint8Array.from(result.aleMap, (x) => (x > aleThr ? 1 : 0)) : null;
  const count = (m: Uint8Array) => m.reduce((a, b) => a + b, 0);
  const recovered = (m: Uint8Array) => result.refIdx.filter((v) => m[v]).length / Math.max(1, result.refIdx.length);
  const far = (m: Uint8Array) => [...m.keys()].filter((v) => m[v] && !result.nearRef[v]).length;
  const fociNear = result.allFoci.filter((f) => result.nearRef[f]).length;
  let aleMax = 0;
  for (const x of result.aleMap) aleMax = Math.max(aleMax, x);
  let alePeak = 0;
  for (let v = 1; v < base.nV; v++) if (result.aleMap[v] > result.aleMap[alePeak]) alePeak = v;
  const refName = mode === 'real' ? 'All 155 participants' : 'True effect';
  const pct = (x: number) => `${Math.round(100 * x)} %`;

  let view: ReactElement;
  if (shown === 'ref') {
    view =
      mode === 'real' ? (
        <>
          <SurfaceView
            mesh={s.mesh}
            values={base.refT.t}
            threshold={studies.tBonf}
            vmax={7}
            scale="positive"
            title={`Reference: all ${base.N} participants, Bonferroni 5 %`}
            ariaLabel="t map of the first minus second half of the film in all participants"
          />
          <SurfColorbar vmax={7} threshold={studies.tBonf} label="t (1st > 2nd half)" scale="positive" />
        </>
      ) : (
        <>
          <SurfaceView
            mesh={s.mesh}
            values={base.blob}
            threshold={0.5}
            vmax={1}
            scale="positive"
            title="True effect added to every participant (above half its peak)"
            ariaLabel="the known effect added to the data"
          />
          <SurfColorbar vmax={1} threshold={0.5} label="fraction of peak effect" scale="positive" />
        </>
      );
  } else if (shown === 'ale') {
    const vmax = Math.max(0.02, aleMax);
    view = (
      <>
        <SurfaceView
          mesh={s.mesh}
          values={result.aleMap}
          threshold={nullMax ? aleThr : Infinity}
          vmax={vmax}
          scale="positive"
          outline={result.allFoci}
          title={`ALE from ${result.allFoci.length} reported peaks (black), FWE 5 %`}
          ariaLabel="activation likelihood estimation map thresholded at the family-wise threshold; reported peaks outlined"
        />
        <SurfColorbar vmax={vmax} threshold={nullMax ? aleThr : 0} label="ALE" scale="positive" />
      </>
    );
  } else {
    view = (
      <>
        <SurfaceView
          mesh={s.mesh}
          values={result.zMap}
          threshold={result.zThr}
          vmax={8}
          scale="positive"
          title={`Stouffer z from ${K} whole maps, Bonferroni 5 %`}
          ariaLabel="Stouffer combined z map thresholded with a Bonferroni correction"
        />
        <SurfColorbar vmax={8} threshold={result.zThr} label="z" scale="positive" />
      </>
    );
  }

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Scenario"
          value={mode}
          onChange={switchMode}
          options={[
            { value: 'known', label: 'Known effect in real noise' },
            { value: 'real', label: 'Real effect: film halves' },
          ]}
        />
        <Slider label="Studies" value={K} min={mode === 'real' ? 3 : 5} max={mode === 'real' ? 15 : 30} onChange={setK} />
        <Slider
          label="Participants per study"
          value={nWant}
          min={8}
          max={40}
          onChange={setN}
          format={(v) => (v === n ? String(v) : `${n} (capped)`)}
        />
        {mode === 'known' && (
          <Slider label="Effect at the peak (d)" value={d} min={0.3} max={1.2} step={0.1} onChange={setD} format={(v) => v.toFixed(1)} />
        )}
        <Segmented
          label="Studies report peaks at"
          value={pThr}
          onChange={setPThr}
          options={[
            { value: '0.001', label: 'p < .001' },
            { value: '0.01', label: 'p < .01' },
          ]}
        />
        <Slider label="ALE kernel FWHM" value={fwhm} min={6} max={20} step={2} unit="mm" onChange={setFwhm} />
        <button type="button" className="demo-button" onClick={() => setDraw((x) => x + 1)} style={{ alignSelf: 'end' }}>
          Draw other studies
        </button>
      </div>
      <Segmented
        label="Map shown"
        value={shown}
        onChange={setShown}
        options={[
          { value: 'ref', label: mode === 'real' ? 'Reference (all 155)' : 'True effect' },
          { value: 'ale', label: 'ALE (peaks only)' },
          { value: 'ibma', label: 'Stouffer (whole maps)' },
        ]}
      />
      {view}
      {run.progress !== null && <p className="demo-note">Relocating foci at random… {Math.round(run.progress * 100)} %</p>}
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <table className="demo-table" data-claim="rr-meta-table">
          <thead>
            <tr>
              <th>Map</th>
              <th>Threshold</th>
              <th>Significant vertices</th>
              <th>Reference recovered</th>
              <th>Dice with reference</th>
              <th>Significant &gt; 10 mm from it</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{refName}</td>
              <td>{mode === 'real' ? `t > ${studies.tBonf.toFixed(2)}` : 'effect > ½ peak'}</td>
              <td data-claim="ref-n">{result.refIdx.length}</td>
              <td>–</td>
              <td>–</td>
              <td>–</td>
            </tr>
            <tr>
              <td>ALE (peaks)</td>
              <td data-claim="ale-thr">{nullMax ? `ALE > ${aleThr.toFixed(4)}` : '…'}</td>
              <td data-claim="ale-n">{aleSig ? count(aleSig) : '…'}</td>
              <td data-claim="ale-rec">{aleSig ? pct(recovered(aleSig)) : '…'}</td>
              <td data-claim="ale-dice">{aleSig ? dice(aleSig, studies.ref).toFixed(2) : '…'}</td>
              <td data-claim="ale-far">{aleSig ? far(aleSig) : '…'}</td>
            </tr>
            <tr>
              <td>Stouffer (maps)</td>
              <td>z &gt; {result.zThr.toFixed(2)}</td>
              <td data-claim="ibma-n">{count(result.ibmaSig)}</td>
              <td data-claim="ibma-rec">{pct(recovered(result.ibmaSig))}</td>
              <td data-claim="ibma-dice">{dice(result.ibmaSig, studies.ref).toFixed(2)}</td>
              <td data-claim="ibma-far">{far(result.ibmaSig)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="demo-readout">
        <span>
          {K} studies of {n} participants
          {mode === 'real' ? `, no participant in two studies (${studies.unused} unused)` : ', drawn independently'}; each reports peaks
          above t = {studies.tPeak.toFixed(2)}
        </span>
        <span>
          peaks reported <b data-claim="foci">{result.allFoci.length}</b>, within 10 mm of the reference{' '}
          <b data-claim="foci-near">{fociNear}</b>; studies with no peak{' '}
          <b data-claim="empty">{studies.foci.filter((f) => f.length === 0).length}</b>
        </span>
        <span>
          largest ALE <b data-claim="ale-max">{aleMax.toFixed(4)}</b> in <b data-claim="ale-peak">{vertexRegion(s, alePeak)}</b>
        </span>
      </div>
    </div>
  );
}
