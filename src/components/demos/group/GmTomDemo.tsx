/**
 * A covariate of interest and a nuisance covariate on real data: in the 122 children of ds000228, does
 * intersubject correlation in a region track theory-of-mind booklet scores, and how much of that is age? Also
 * shows that mean-centring the predictors changes the intercept and nothing else.
 */
import { useMemo, useState } from 'react';
import { Segmented, fmt } from '../ui';
import { GROUP_COLORS, GmLoading, Scatter, regionVertices, useSurfMaps } from './GmParts';
import { centre, olsScalar, pearson, roiMeans, vif } from '../../../lib/fmri/group-models';
import { rowsWhere } from '../../../lib/fmri/realsurface';

const REGIONS: { value: string; label: string }[] = [
  { value: 'supramarginal', label: 'Supramarginal' },
  { value: 'precuneus', label: 'Precuneus' },
  { value: 'inferiorparietal', label: 'Inferior parietal' },
  { value: 'lateraloccipital', label: 'Lateral occipital' },
];
type Cov = 'none' | 'age' | 'age+fd';
const COVS: { value: Cov; label: string }[] = [
  { value: 'none', label: 'ToM only' },
  { value: 'age', label: '+ age' },
  { value: 'age+fd', label: '+ age + motion' },
];

export default function GmTomDemo() {
  const { s, maps, dk, error } = useSurfMaps(['isc']);
  const [region, setRegion] = useState('supramarginal');
  const [cov, setCov] = useState<Cov>('none');
  const [centred, setCentred] = useState<'no' | 'yes'>('no');
  const Y = maps.isc;

  const res = useMemo(() => {
    if (!s || !Y || !dk) return null;
    const P = s.meta.participants;
    const rows = rowsWhere(s, (p) => p.group === 'child' && p.tom !== null);
    const verts = regionVertices(s, dk, region);
    const y = roiMeans(Y, s.nV, rows, verts);
    const mode = centred === 'yes' ? 'grand' : 'none';
    const tom = centre(
      rows.map((i) => P[i].tom!),
      mode,
    );
    const age = centre(
      rows.map((i) => P[i].age),
      mode,
    );
    const fd = centre(
      rows.map((i) => P[i].meanFd ?? 0),
      mode,
    );
    const X = rows.map((_, k) => (cov === 'none' ? [1, tom[k]] : cov === 'age' ? [1, tom[k], age[k]] : [1, tom[k], age[k], fd[k]]));
    const f = olsScalar(X, y);
    const rawTom = rows.map((i) => P[i].tom!);
    return { rows, verts, y, f, X, tom, rawTom, age: rows.map((i) => P[i].age), vif: cov === 'none' ? 1 : vif(X, 1) };
  }, [s, Y, dk, region, cov, centred]);

  if (!s || !Y || !res) return <GmLoading error={error} />;
  const { f } = res;
  // Line for ToM at the mean of the other predictors.
  const others = res.X[0].slice(2).map((_, j) => res.X.reduce((a, r) => a + r[j + 2], 0) / res.X.length);
  const lineAt = (t: number) => f.beta[0] + f.beta[1] * t + others.reduce((a, m, j) => a + f.beta[j + 2] * m, 0);
  const tLo = Math.min(...res.tom);
  const tHi = Math.max(...res.tom);
  const intercept = f.beta[0];

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Region (both hemispheres)" options={REGIONS} value={region} onChange={setRegion} />
        <Segmented label="Model" options={COVS} value={cov} onChange={setCov} />
        <Segmented
          label="Centre the predictors"
          options={[
            { value: 'no' as const, label: 'No' },
            { value: 'yes' as const, label: 'Yes, on the mean' },
          ]}
          value={centred}
          onChange={setCentred}
        />
      </div>
      <div className="demo-row">
        <Scatter
          x={res.tom}
          y={res.y}
          colors={res.rows.map(() => GROUP_COLORS.child)}
          lines={[{ x0: tLo, y0: lineAt(tLo), x1: tHi, y1: lineAt(tHi) }]}
          xLabel={centred === 'yes' ? 'ToM booklet score, centred' : 'ToM booklet score (proportion correct)'}
          yLabel="Intersubject correlation (z)"
          title={`ToM slope ${fmt(f.beta[1], 2)}, t ${fmt(f.t[1], 3)}`}
        />
        <Scatter
          x={res.age}
          y={res.rawTom}
          colors={res.rows.map(() => GROUP_COLORS.child)}
          xLabel="Age (years)"
          yLabel="ToM booklet score"
          title={`ToM and age: r = ${fmt(pearson(res.age, res.rawTom), 2)}`}
        />
      </div>
      <div className="demo-readout">
        <span>
          children <b>{res.rows.length}</b>, region vertices <b>{res.verts.length}</b>
        </span>
        <span>
          ToM: slope <b>{fmt(f.beta[1], 3)}</b>, t <b>{fmt(f.t[1], 3)}</b>, p{' '}
          <b>{f.p[1] < 1e-4 ? f.p[1].toExponential(1) : fmt(f.p[1], 2)}</b>
        </span>
        {cov !== 'none' && (
          <span>
            age: t <b>{fmt(f.t[2], 3)}</b>; variance inflation of ToM <b>{fmt(res.vif, 3)}</b>
          </span>
        )}
        <span>
          intercept <b>{fmt(intercept, 3)}</b> ={' '}
          {centred === 'yes'
            ? 'predicted value for a child at the mean of every predictor'
            : `predicted value at ${cov === 'none' ? 'a ToM score of 0' : cov === 'age' ? 'a ToM score of 0 and age 0' : 'a ToM score of 0, age 0 and no motion'}`}
        </span>
      </div>
      <p className="demo-note">
        Real data: the 122 children of ds000228 with theory-of-mind booklet scores (Richardson et al., 2018); the outcome is each
        child&apos;s intersubject correlation averaged over a Desikan–Killiany region in both hemispheres. Ordinary least squares, one
        region at a time, so the p values are uncorrected for the four regions offered.
      </p>
    </div>
  );
}
