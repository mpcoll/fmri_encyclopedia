/**
 * Covariates in a real group comparison: adults versus children on intersubject correlation or posterior
 * cingulate connectivity, without a covariate, with mean framewise displacement centred on everyone (adjusting the
 * group difference for motion), centred within each group (which silently undoes the adjustment), or with age.
 */
import { useMemo, useState } from 'react';
import { Segmented, fmt } from '../ui';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { GROUP_COLORS, GmLoading, Scatter, regionLabel, useSurfMaps } from './GmParts';
import { groupGlm } from '../../../lib/fmri/groupstats';
import { centre, pearson, tCrit, vertexColumn, vif } from '../../../lib/fmri/group-models';
import type { MapName } from '../../../lib/fmri/realsurface';

type Cov = 'none' | 'fd-grand' | 'fd-group' | 'age';
const COVS: { value: Cov; label: string }[] = [
  { value: 'none', label: 'Group only' },
  { value: 'fd-grand', label: '+ motion, centred on everyone' },
  { value: 'fd-group', label: '+ motion, centred within group' },
  { value: 'age', label: '+ age' },
];
const MAPS: { value: MapName; label: string }[] = [
  { value: 'isc', label: 'Intersubject correlation' },
  { value: 'seed', label: 'Posterior cingulate connectivity' },
];
const P_UNC = 0.001;

export default function GmCovariatesDemo() {
  const { s, maps, dk, error } = useSurfMaps(['seed', 'isc']);
  const [mapName, setMapName] = useState<MapName>('isc');
  const [cov, setCov] = useState<Cov>('none');
  const [pick, setPick] = useState<number | null>(null);
  const Y = maps[mapName];

  const base = useMemo(() => {
    if (!s) return null;
    const P = s.meta.participants;
    const rows = P.map((_, i) => i);
    const adult = rows.map((i) => (P[i].group === 'adult' ? 1 : 0));
    const fd = rows.map((i) => P[i].meanFd ?? 0);
    const age = rows.map((i) => P[i].age);
    return { rows, adult, fd, age };
  }, [s]);

  const res = useMemo(() => {
    if (!s || !Y || !base) return null;
    const { rows, adult, fd, age } = base;
    const fit = (c: Cov) => {
      let X: number[][];
      if (c === 'none') X = rows.map((_, k) => [1, adult[k]]);
      else if (c === 'age') {
        const a = centre(age, 'grand');
        X = rows.map((_, k) => [1, adult[k], a[k]]);
      } else {
        const f = centre(fd, c === 'fd-grand' ? 'grand' : 'group', adult);
        X = rows.map((_, k) => [1, adult[k], f[k]]);
      }
      const p = X[0].length;
      return { X, fit: groupGlm(Y, s.nV, rows, X, p === 2 ? [0, 1] : [0, 1, 0]), vif: p === 2 ? 1 : vif(X, 1) };
    };
    const cur = fit(cov);
    const none = cov === 'none' ? cur : fit('none');
    const thr = tCrit(P_UNC, cur.fit.df);
    const count = (t: Float64Array, df: number) => {
      const thr = tCrit(P_UNC, df);
      let pos = 0;
      let neg = 0;
      for (let v = 0; v < s.nV; v++) {
        if (t[v] > thr) pos++;
        else if (t[v] < -thr) neg++;
      }
      return { pos, neg };
    };
    // Vertex-average correlation of the map with motion.
    let rfd = 0;
    for (let v = 0; v < s.nV; v += 7) rfd += pearson(vertexColumn(Y, s.nV, rows, v), base.fd);
    rfd /= Math.ceil(s.nV / 7);
    return { cur, none, thr, c: count(cur.fit.t, cur.fit.df), c0: count(none.fit.t, none.fit.df), rfd };
  }, [s, Y, base, cov]);

  if (!s || !Y || !res || !base || !dk) return <GmLoading error={error} />;
  const P = s.meta.participants;
  // Default vertex: the strongest adult > child effect without covariates.
  let v = pick ?? 0;
  if (pick === null) {
    let best = -Infinity;
    for (let u = 0; u < s.nV; u++)
      if (res.none.fit.t[u] > best) {
        best = res.none.fit.t[u];
        v = u;
      }
  }
  const yv = vertexColumn(Y, s.nV, base.rows, v);
  const b = (j: number) => res.cur.fit.beta[j * s.nV + v];
  const fdMean = base.fd.reduce((a, x) => a + x, 0) / base.fd.length;
  const fdLo = Math.min(...base.fd);
  const fdHi = Math.min(1.5, Math.max(...base.fd));
  const lines =
    cov === 'fd-grand'
      ? [0, 1].map((g) => ({
          x0: fdLo,
          y0: b(0) + g * b(1) + b(2) * (fdLo - fdMean),
          x1: fdHi,
          y1: b(0) + g * b(1) + b(2) * (fdHi - fdMean),
          color: g ? GROUP_COLORS.adult : GROUP_COLORS.child,
        }))
      : cov === 'fd-group'
        ? [0, 1].map((g) => {
            const idx = base.rows.filter((_, k) => base.adult[k] === g);
            const gm = idx.reduce((a, i) => a + base.fd[i], 0) / idx.length;
            return {
              x0: fdLo,
              y0: b(0) + g * b(1) + b(2) * (fdLo - gm),
              x1: fdHi,
              y1: b(0) + g * b(1) + b(2) * (fdHi - gm),
              color: g ? GROUP_COLORS.adult : GROUP_COLORS.child,
            };
          })
        : [0, 1].map((g) => {
            const m = b(0) + g * b(1) + (cov === 'age' ? 0 : 0);
            return { x0: fdLo, y0: m, x1: fdHi, y1: m, color: g ? GROUP_COLORS.adult : GROUP_COLORS.child, dashed: cov === 'age' };
          });
  const rGroupFd = pearson(base.adult, base.fd);
  const rGroupAge = pearson(base.adult, base.age);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAPS} value={mapName} onChange={setMapName} />
        <Segmented label="Model for adults − children" options={COVS} value={cov} onChange={setCov} />
      </div>
      <div className="demo-row">
        <div>
          <SurfaceView
            mesh={s.mesh}
            values={res.cur.fit.t}
            threshold={res.thr}
            vmax={7}
            outline={[v]}
            onPick={(u) => u !== null && setPick(u)}
            title="Adults − children, t (p < 0.001 uncorrected), click a vertex"
            ariaLabel="Map of the adult minus child t statistic"
          />
          <SurfColorbar vmax={7} threshold={res.thr} label="t (red: adults higher)" />
        </div>
        <Scatter
          x={base.fd.map((f) => Math.min(f, 1.5))}
          y={yv}
          colors={base.rows.map((i) => GROUP_COLORS[P[i].group])}
          lines={lines}
          xLabel="Mean framewise displacement (mm, capped at 1.5)"
          yLabel="Fisher z"
          title={`${regionLabel(s, dk, v)}: adults − children ${fmt(b(1), 2)} (t ${fmt(res.cur.fit.t[v], 2)})`}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: GROUP_COLORS.adult }}>adults (33)</span>
        <span style={{ ['--sw' as string]: GROUP_COLORS.child }}>children (122)</span>
      </div>
      <div className="demo-readout">
        <span>
          vertices adults &gt; children <b>{res.c.pos}</b> (group only: {res.c0.pos}), children &gt; adults <b>{res.c.neg}</b> (group only:{' '}
          {res.c0.neg})
        </span>
        <span>
          variance inflation of the group regressor <b>{fmt(res.cur.vif, 3)}</b>
        </span>
        <span>
          clicked vertex, group only: <b>{fmt(res.none.fit.con[v], 2)}</b> (t {fmt(res.none.fit.t[v], 2)})
        </span>
        <span>
          r(adult, motion) <b>{fmt(rGroupFd, 2)}</b>, r(adult, age) <b>{fmt(rGroupAge, 2)}</b>, map vs motion (vertex average){' '}
          <b>{fmt(res.rfd, 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        Real data: the 155 ds000228 maps described in the first demo, all participants, ordinary least squares at each vertex. Motion is
        each participant&apos;s mean framewise displacement over the run. Intersubject correlation compares each participant with the
        average of all the others, most of whom are children, which also shapes the adult–child difference. A covariate that differs between
        groups changes what the group coefficient means; it does not make the groups equal on everything else.
      </p>
    </div>
  );
}
