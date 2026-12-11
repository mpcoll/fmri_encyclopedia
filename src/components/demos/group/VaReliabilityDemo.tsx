/**
 * Test–retest reliability of real seed maps: each participant's posterior cingulate map from the first and the second
 * half of the film (same session). Vertex-wise intraclass correlations, identification of participants from their
 * maps (fingerprinting), and what reliability implies for correlations with other variables (attenuation).
 */
import { useMemo, useState } from 'react';
import { Checkbox, Segmented } from '../ui';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { AGE_COLORS, Scatter } from '../connectivity/NetParts';
import { Legend, MatrixImage, useSurfaceMaps, VaLoading, pct, f2, vertexLabel } from './VaParts';
import { rowsWhere, vertexMni, vertexNetwork, YEO7 } from '../../../lib/fmri/realsurface';
import { centreRows, iccMaps, identification, median, pearson, similarityMatrix, vertexCorr } from '../../../lib/fmri/group-validity';

type Version = 'raw' | 'centred';
type Icc = 'icc31' | 'icc21';

export default function VaReliabilityDemo() {
  const { s, maps, error } = useSurfaceMaps(['seed_h1', 'seed_h2']);
  const [version, setVersion] = useState<Version>('raw');
  const [icc, setIcc] = useState<Icc>('icc31');
  const [removeMean, setRemoveMean] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  const data = useMemo(() => {
    if (!s || !maps) return null;
    const A = version === 'raw' ? maps.seed_h1 : centreRows(maps.seed_h1, s.nV);
    const B = version === 'raw' ? maps.seed_h2 : centreRows(maps.seed_h2, s.nV);
    const all = s.meta.participants.map((_, i) => i);
    return { A, B, all, ...iccMaps(A, B, s.nV, all) };
  }, [s, maps, version]);
  const sim = useMemo(() => {
    if (!s || !data) return null;
    const R = similarityMatrix(data.A, data.B, s.nV, data.all, removeMean);
    const n = R.length;
    const within: number[] = [];
    const between: number[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) (i === j ? within : between).push(R[i][j]);
    return { R, id: identification(R), within: median(within), between: median(between) };
  }, [s, data, removeMean]);
  const defaultVertex = useMemo(() => {
    if (!s) return 0;
    let best = 0;
    let bd = Infinity;
    for (let v = 0; v < s.nV; v++) {
      const [x, y, z] = vertexMni(s, v);
      const d = Math.hypot(x + 46, y + 62, z - 32);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }, [s]);

  if (!s || !maps || !data || !sim) return <VaLoading error={error} />;
  const map = data[icc];
  const v = picked ?? defaultVertex;
  const P = s.meta.participants;
  const a = data.all.map((i) => data.A[i * s.nV + v]);
  const b = data.all.map((i) => data.B[i * s.nV + v]);
  const kids = rowsWhere(s, (p) => p.group === 'child');
  const ages = kids.map((i) => P[i].age);
  const rAge = (M: ArrayLike<number>) => vertexCorr(M, s.nV, kids, ages)[v];
  const mean = Float32Array.from(data.A, (x, k) => (x + data.B[k]) / 2);
  const byNet = YEO7.map((_, k) => {
    const vals: number[] = [];
    for (let u = 0; u < s.nV; u++) if (vertexNetwork(s, u) === k + 1) vals.push(map[u]);
    return median(vals);
  });
  const iccV = map[v];

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Map values"
          value={version}
          onChange={setVersion}
          options={[
            { value: 'raw', label: 'Seed z as computed' },
            { value: 'centred', label: 'Minus each map’s mean' },
          ]}
        />
        <Segmented
          label="Intraclass correlation"
          value={icc}
          onChange={setIcc}
          options={[
            { value: 'icc31', label: 'ICC(3,1) consistency' },
            { value: 'icc21', label: 'ICC(2,1) agreement' },
          ]}
        />
      </div>
      <div className="demo-row" style={{ marginTop: '0.6rem' }}>
        <div>
          <SurfaceView
            mesh={s.mesh}
            values={map}
            scale="positive"
            threshold={0}
            vmax={0.8}
            outline={[v]}
            title="Test–retest ICC across 155 participants (click a vertex)"
            viewWidth={170}
            onPick={(u) => u !== null && setPicked(u)}
          />
          <SurfColorbar vmax={0.8} scale="positive" label="ICC" />
        </div>
        <Scatter
          x={a}
          y={b}
          colors={data.all.map((i) => AGE_COLORS[P[i].group])}
          xLabel="First half of the film (z)"
          yLabel="Second half (z)"
          title={`${vertexLabel(s, v)}: r = ${f2(pearson(a, b))}`}
          identity
          width={360}
          height={300}
        />
      </div>
      <Legend
        items={[
          { color: AGE_COLORS.child, label: 'child' },
          { color: AGE_COLORS.adult, label: 'adult' },
        ]}
      />
      <div className="demo-readout">
        <span>
          Median ICC over the cortex: <b>{f2(median(map))}</b>
        </span>
        <span>
          By network:{' '}
          {YEO7.map((nm, k) => (
            <span key={nm}>
              {nm} <b>{f2(byNet[k])}</b>
              {k < 6 ? ', ' : ''}
            </span>
          ))}
        </span>
        <span>
          This vertex: ICC <b>{f2(iccV)}</b>, so a correlation with a perfectly measured variable cannot exceed about{' '}
          <b>{f2(Math.sqrt(Math.max(0, iccV)))}</b>
        </span>
        <span>
          Correlation with age in children: first half <b>{f2(rAge(data.A))}</b>, second half <b>{f2(rAge(data.B))}</b>, average of halves{' '}
          <b>{f2(rAge(mean))}</b>
        </span>
      </div>
      <h4 style={{ margin: '1rem 0 0.2rem' }}>Identifying participants from their maps</h4>
      <div className="demo-row">
        <MatrixImage
          M={sim.R}
          vmin={-0.6}
          vmax={0.9}
          title="Map similarity, first half × second half"
          xLabel="second half"
          yLabel="first half"
        />
        <div>
          <Checkbox label="Subtract the group mean map first" checked={removeMean} onChange={setRemoveMean} />
          <div className="demo-readout" style={{ flexDirection: 'column' }}>
            <span>
              Same participant (diagonal), median r: <b>{f2(sim.within)}</b>
            </span>
            <span>
              Different participants, median r: <b>{f2(sim.between)}</b>
            </span>
            <span>
              Best match is the same participant: <b>{pct(sim.id.rows)}</b> (first half → second), <b>{pct(sim.id.cols)}</b> (second →
              first); chance <b>{pct(1 / P.length)}</b>
            </span>
          </div>
          <p className="demo-note">
            Both halves come from the same scan session and the same film, so shared session effects (head position, arousal, motion) make
            this an optimistic, within-session estimate.
          </p>
        </div>
      </div>
    </div>
  );
}
