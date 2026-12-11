/**
 * Default Bayes factors on real maps: a one-sample test of a within-person seed map contrast (each vertex's
 * posterior cingulate connectivity minus the participant's average over the cortex) in a random sample of n
 * participants. Each vertex is classed as evidence for an effect (BF10 > 3), evidence for no effect (BF10 < 1/3) or
 * inconclusive, beside the usual p < 0.05 map, with the JZS prior scale adjustable.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider } from '../ui';
import SurfaceView from './SurfaceView';
import { Wide } from '../connectivity/NetParts';
import { Legend, useSurfaceMaps, VaLoading, pct, f2, vertexLabel } from './VaParts';
import { rng } from '../../../lib/fmri/glm';
import { tToP } from '../../../lib/fmri/groupstats';
import { tQuantile } from '../../../lib/fmri/stats';
import { centreRows, jzsBf10, oneSampleD, posteriorH1, sample } from '../../../lib/fmri/group-validity';

type Scale = '0.5' | '0.707' | '1' | '1.414';
const SCALES: { value: Scale; label: string }[] = [
  { value: '0.5', label: '0.5' },
  { value: '0.707', label: '0.707 (default)' },
  { value: '1', label: '1' },
  { value: '1.414', label: '1.414' },
];
const COLORS = ['#d6604d', '#4393c3', '#1b9e77'];

export default function VaBayesDemo() {
  const { s, maps, error } = useSurfaceMaps(['seed']);
  const [n, setN] = useState(20);
  const [scale, setScale] = useState<Scale>('0.707');
  const [seed, setSeed] = useState(1);
  const [picked, setPicked] = useState<number | null>(null);
  const C = useMemo(() => (s && maps ? centreRows(maps.seed, s.nV) : null), [s, maps]);
  const res = useMemo(() => {
    if (!s || !C) return null;
    const { rand } = rng(seed * 7919 + n);
    const rows =
      n >= s.nSub
        ? s.meta.participants.map((_, i) => i)
        : sample(
            s.meta.participants.map((_, i) => i),
            n,
            rand,
          );
    const { t } = oneSampleD(C, s.nV, rows);
    const r = Number(scale);
    const bf = Float64Array.from(t, (x) => jzsBf10(x, n, n - 1, r));
    const p = Float64Array.from(t, (x) => tToP(x, n - 1));
    const bfLab = new Int8Array(s.nV);
    const pLab = new Int8Array(s.nV);
    let eff = 0,
      nul = 0,
      sig = 0,
      nsNull = 0,
      ns = 0;
    for (let v = 0; v < s.nV; v++) {
      bfLab[v] = bf[v] > 3 ? (t[v] > 0 ? 0 : 1) : bf[v] < 1 / 3 ? 2 : -1;
      pLab[v] = p[v] < 0.05 ? (t[v] > 0 ? 0 : 1) : -1;
      if (bf[v] > 3) eff++;
      else if (bf[v] < 1 / 3) nul++;
      if (p[v] < 0.05) sig++;
      else {
        ns++;
        if (bf[v] < 1 / 3) nsNull++;
      }
    }
    const nV = s.nV;
    return { t, bf, p, bfLab, pLab, eff: eff / nV, nul: nul / nV, sig: sig / nV, nsNull: ns ? nsNull / ns : NaN, ns };
  }, [s, C, n, scale, seed]);
  const curve = useMemo(() => {
    const ts = Array.from({ length: 61 }, (_, k) => k * 0.1);
    return {
      ts,
      series: SCALES.map((sc, k) => ({
        y: ts.map((t) => Math.log10(jzsBf10(t, n, n - 1, Number(sc.value)))),
        label: `r = ${sc.value}`,
        color: ['var(--c-math)', 'var(--accent)', 'var(--c-decide)', 'var(--c-pitfall)'][k],
      })),
    };
  }, [n]);

  if (!s || !res) return <VaLoading error={error} />;
  const v = picked;
  const legend = [
    { color: COLORS[0], label: 'effect, positive' },
    { color: COLORS[1], label: 'effect, negative' },
  ];
  const tc = tQuantile(0.975, n - 1);
  return (
    <div>
      <div className="demo-controls">
        <Slider label="Participants" value={n} min={10} max={155} step={1} onChange={setN} />
        <Segmented label="Prior scale r on the effect size (Cauchy)" value={scale} onChange={setScale} options={SCALES} />
        <Wide>
          <button type="button" className="demo-button" onClick={() => setSeed(seed + 1)} disabled={n >= 155}>
            Draw another sample
          </button>
        </Wide>
      </div>
      <div className="demo-row" style={{ marginTop: '0.6rem' }}>
        <div>
          <SurfaceView
            mesh={s.mesh}
            labels={res.bfLab}
            labelColors={COLORS}
            title="Bayes factor: BF10 > 3 or BF10 < 1/3 (click a vertex)"
            viewWidth={170}
            onPick={setPicked}
          />
          <Legend items={[...legend, { color: COLORS[2], label: 'evidence for no effect' }, { color: '#c8c8c8', label: 'inconclusive' }]} />
        </div>
        <div>
          <SurfaceView
            mesh={s.mesh}
            labels={res.pLab}
            labelColors={COLORS}
            title="p < 0.05, uncorrected"
            viewWidth={170}
            onPick={setPicked}
          />
          <Legend items={[...legend, { color: '#c8c8c8', label: 'not significant' }]} />
        </div>
      </div>
      <div className="demo-readout">
        <span>
          Evidence for an effect: <b>{pct(res.eff)}</b> of vertices
        </span>
        <span>
          Evidence for no effect: <b>{pct(res.nul)}</b>
        </span>
        <span>
          Inconclusive: <b>{pct(1 - res.eff - res.nul)}</b>
        </span>
        <span>
          p &lt; 0.05: <b>{pct(res.sig)}</b>; of the non-significant vertices, <b>{pct(res.nsNull)}</b> show evidence for no effect
        </span>
        {v !== null && (
          <span>
            {vertexLabel(s, v)}: t({n - 1}) = <b>{f2(res.t[v])}</b>, p ={' '}
            <b>{res.p[v] < 0.001 ? res.p[v].toExponential(1) : f2(res.p[v], 3)}</b>, BF10 ={' '}
            <b>{res.bf[v] > 1000 ? res.bf[v].toExponential(1) : f2(res.bf[v])}</b>, P(effect | data) with even prior odds ={' '}
            <b>{f2(posteriorH1(res.bf[v]), 3)}</b>
          </span>
        )}
      </div>
      <LinePlot
        x={curve.ts}
        series={[
          ...curve.series,
          { y: curve.ts.map(() => Math.log10(3)), label: 'BF10 = 3', color: 'var(--text-muted)', dashed: true },
          { y: curve.ts.map(() => -Math.log10(3)), label: 'BF10 = 1/3', color: 'var(--text-muted)', dashed: true },
        ]}
        xLabel="|t|"
        yLabel="log10 BF10"
        yDomain={[-1.5, 3]}
        vlines={[{ x: tc, label: 'p = 0.05' }]}
        height={230}
        title={`Bayes factor against |t| for n = ${n}, by prior scale`}
      />
      <Legend
        items={[
          ...curve.series.map((c) => ({ color: c.color, label: `prior scale ${c.label}` })),
          { color: 'var(--text-muted)', label: 'BF10 = 3 and 1/3 (dashed)' },
        ]}
      />
      <p className="demo-note">
        The contrast is each vertex’s seed connectivity minus the participant’s average over the cortex, so roughly half the vertices are
        above average and half below, and some are close to it. Bayes factors are computed vertex by vertex, without any adjustment for the
        number of vertices.
      </p>
    </div>
  );
}
