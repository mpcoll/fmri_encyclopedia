/**
 * Connectivity gradients on real data: diffusion map embedding (or Laplacian eigenmaps, or PCA) of the mean
 * connectivity of 40 regions in 155 ds000228 participants, compared between adults and children of different
 * ages, with the regions drawn at their MNI positions.
 */
import { useEffect, useMemo, useState } from 'react';
import { Checkbox, Segmented, Slider, fmt } from '../ui';
import { GroupLoading, RealNetworkLegend, useRealGroup } from '../preproc/RealGroupParts';
import { colormaps } from '../../../lib/dsp/colormaps';
import {
  NET_COLORS,
  NET_LABELS,
  realClean,
  realEdgeMatrix,
  realEdges,
  type RealGroup,
  type RealSubject,
} from '../../../lib/fmri/realgroup';
import { embed, pearson, procrustes, runChunked, type EmbedMethod } from '../../../lib/fmri/conn-parc';
import { Progress } from './ConnSliceParts';

type SampleId = 'adults' | 'children' | 'c35' | 'c68' | 'c912';
const SAMPLES: {
  value: SampleId;
  label: string;
  f: (s: RealSubject) => boolean;
}[] = [
  { value: 'adults', label: 'Adults 18–39', f: (s) => s.group === 'adult' },
  { value: 'children', label: 'All children', f: (s) => s.group === 'child' },
  {
    value: 'c35',
    label: 'Children 3–5',
    f: (s) => s.group === 'child' && s.age < 6,
  },
  {
    value: 'c68',
    label: '6–8',
    f: (s) => s.group === 'child' && s.age >= 6 && s.age < 9,
  },
  { value: 'c912', label: '9–12', f: (s) => s.group === 'child' && s.age >= 9 },
];
const LOW_FD = 0.25;

const zCache = new WeakMap<RealGroup, number[][]>();
function* fisherZSteps(g: RealGroup): Generator<number, number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < g.subjects.length; i++) {
    out.push(realEdges(g, realClean(g.subjects[i], '24P+2P')).map((r) => Math.atanh(Math.max(-0.999, Math.min(0.999, r)))));
    yield (i + 1) / g.subjects.length;
  }
  return out;
}

function meanMatrix(g: RealGroup, z: number[][], idx: number[]): Float64Array {
  return realEdgeMatrix(
    g,
    g.edges.map((_, k) => Math.tanh(idx.reduce((a, i) => a + z[i][k], 0) / idx.length)),
    1,
  );
}

/** Embeds and orients: gradient 1 positive in the default network, gradient 2 positive in the visual network. */
function gradients(g: RealGroup, M: Float64Array, method: EmbedMethod, sparsity: number) {
  const e = embed(M, g.rois.length, { method, sparsity, nComponents: 3 });
  const netMean = (x: Float64Array, net: string) => g.rois.reduce((a, r, i) => a + (r.net === net ? x[i] : 0), 0);
  const grads = e.gradients.map((x, c) => (netMean(x, c === 0 ? 'DefaultMode' : 'Visual') < 0 ? x.map((v) => -v) : x));
  return { ...e, gradients: grads };
}

function Scatter(props: { g: RealGroup; gx: ArrayLike<number>; gy: ArrayLike<number>; title: string }) {
  const S = 260;
  const m = 34;
  const sc = (v: number) => m + ((Math.max(-2.6, Math.min(2.6, v)) + 2.6) / 5.2) * (S - 2 * m);
  return (
    <svg className="demo-plot" viewBox={`0 0 ${S} ${S + 16}`} role="img" aria-label={props.title}>
      <text x={0} y={12} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
        {props.title}
      </text>
      <g transform="translate(0 16)">
        <line x1={m} x2={S - m} y1={S - sc(0)} y2={S - sc(0)} className="grid" />
        <line x1={sc(0)} x2={sc(0)} y1={m} y2={S - m} className="grid" />
        <rect x={m} y={m} width={S - 2 * m} height={S - 2 * m} fill="none" className="axis" stroke="var(--border)" />
        {props.g.rois.map((r, i) => (
          <circle
            key={i}
            cx={sc(props.gx[i])}
            cy={S - sc(props.gy[i])}
            r={4.5}
            fill={NET_COLORS[r.net]}
            stroke="var(--bg-elev)"
            strokeWidth={1}
            opacity={0.9}
          />
        ))}
        <text x={S / 2} y={S - 8} className="label" textAnchor="middle">
          gradient 1 (z)
        </text>
        <text transform={`translate(12 ${S / 2}) rotate(-90)`} className="label" textAnchor="middle">
          gradient 2 (z)
        </text>
      </g>
    </svg>
  );
}

function GlassBrain(props: { g: RealGroup; values: ArrayLike<number>; title: string }) {
  const W = 220;
  const H = 260;
  const sx = (x: number) => W / 2 + x * 1.35;
  const sy = (y: number) => 130 - (y + 18) * 1.2;
  const map = colormaps.rdbu;
  const col = (v: number) => {
    // Diverging map with red for positive (rdbu runs blue → red).
    const k = Math.max(0, Math.min(255, Math.round(((v / 2.2 + 1) / 2) * 255)));
    return `rgb(${map[k * 3]},${map[k * 3 + 1]},${map[k * 3 + 2]})`;
  };
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label={props.title}>
      <text x={0} y={12} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
        {props.title}
      </text>
      <g transform="translate(0 16)">
        <ellipse cx={W / 2} cy={sy(-18)} rx={70 * 1.35} ry={90 * 1.2} fill="none" stroke="var(--border)" strokeWidth={1.5} />
        <text x={8} y={H - 6} className="tick">
          L
        </text>
        <text x={W - 8} y={H - 6} className="tick" textAnchor="end">
          R
        </text>
        <text x={W / 2} y={12} className="tick" textAnchor="middle">
          front
        </text>
        {props.g.rois.map((r, i) => (
          <circle key={i} cx={sx(r.x)} cy={sy(r.y)} r={6} fill={col(props.values[i])} stroke={NET_COLORS[r.net]} strokeWidth={2} />
        ))}
      </g>
    </svg>
  );
}

export default function GradientsDemo() {
  const { group, error } = useRealGroup();
  const [z, setZ] = useState<number[][] | null>(null);
  const [progress, setProgress] = useState(0);
  const [sample, setSample] = useState<SampleId>('c35');
  const [method, setMethod] = useState<EmbedMethod>('diffusion');
  const [sparsity, setSparsity] = useState(0.7);
  const [lowFd, setLowFd] = useState(false);
  const [align, setAlign] = useState(false);

  useEffect(() => {
    if (!group) return;
    if (zCache.has(group)) {
      setZ(zCache.get(group)!);
      return;
    }
    let live = true;
    runChunked(
      fisherZSteps(group),
      (v) => live && setProgress(Number(v)),
      40,
      () => !live,
    )
      .then((r) => {
        zCache.set(group, r);
        if (live) setZ(r);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [group]);

  const res = useMemo(() => {
    if (!group || !z) return null;
    const pick = (f: (s: RealSubject) => boolean) =>
      group.subjects.map((s, i) => (f(s) && (!lowFd || s.meanFd < LOW_FD) ? i : -1)).filter((i) => i >= 0);
    const adultIdx = pick(SAMPLES[0].f);
    const idx = pick(SAMPLES.find((s) => s.value === sample)!.f);
    const ref = gradients(group, meanMatrix(group, z, adultIdx), method, sparsity);
    const cur = sample === 'adults' ? ref : gradients(group, meanMatrix(group, z, idx), method, sparsity);
    const shown = align && sample !== 'adults' ? procrustes(ref.gradients, cur.gradients) : cur.gradients;
    const meanFd = idx.reduce((a, i) => a + group.subjects[i].meanFd, 0) / idx.length;
    const byNet = (x: ArrayLike<number>) =>
      group.nets.map((n) => {
        const ii = group.rois.map((r, i) => (r.net === n ? i : -1)).filter((i) => i >= 0);
        return ii.reduce((a, i) => a + x[i], 0) / ii.length;
      });
    return {
      n: idx.length,
      nAdults: adultIdx.length,
      meanFd,
      cur,
      shown,
      ref,
      r11: pearson(shown[0], ref.gradients[0]),
      r12: pearson(shown[0], ref.gradients[1]),
      r21: pearson(shown[1], ref.gradients[0]),
      r22: pearson(shown[1], ref.gradients[1]),
      net1: byNet(shown[0]),
      net2: byNet(shown[1]),
    };
  }, [group, z, sample, method, sparsity, lowFd, align]);

  if (!group) return <GroupLoading error={error} />;
  const sampleLabel = SAMPLES.find((s) => s.value === sample)!.label;
  const ageLabel = sample === 'c68' || sample === 'c912' ? `Children ${sampleLabel}` : sampleLabel;

  return (
    <div>
      <div className="demo-controls">
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Participants"
            options={SAMPLES.map(({ value, label }) => ({ value, label }))}
            value={sample}
            onChange={setSample}
          />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Embedding"
            options={[
              { value: 'diffusion', label: 'Diffusion map' },
              { value: 'laplacian', label: 'Laplacian eigenmaps' },
              { value: 'pca', label: 'PCA' },
            ]}
            value={method}
            onChange={setMethod}
          />
        </div>
        <Slider
          label="Sparsity (weakest connections dropped per row)"
          min={0}
          max={0.9}
          step={0.1}
          value={sparsity}
          onChange={setSparsity}
          format={(v) => `${Math.round(100 * v)} %`}
        />
        <Checkbox label={`Only participants with mean FD < ${LOW_FD} mm`} checked={lowFd} onChange={setLowFd} />
        <Checkbox label="Align to the adults (Procrustes rotation)" checked={align} onChange={setAlign} />
      </div>
      {!z || !res ? (
        <Progress value={progress} label="Cleaning 155 runs (24 motion parameters, WM and CSF) and correlating 780 pairs of regions…" />
      ) : (
        <>
          <div className="demo-pair">
            <Scatter g={group} gx={res.shown[0]} gy={res.shown[1]} title={`${ageLabel} (n = ${res.n}): gradients 1 and 2`} />
            <GlassBrain g={group} values={res.shown[0]} title="Gradient 1 (red +, blue −)" />
          </div>
          <RealNetworkLegend group={group} />
          {res.cur.nGraphComponents > 1 && (
            <p className="demo-note" style={{ color: 'var(--c-pitfall)' }}>
              At this sparsity the affinity graph falls into {res.cur.nGraphComponents} disconnected pieces: the first gradient only labels
              the pieces. With 40 regions, keeping the top 10 % leaves 4 neighbours per region.
            </p>
          )}
          <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
            <table className="demo-table" data-testid="grad-table">
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>network mean</th>
                  {group.nets.map((n) => (
                    <th key={n} style={{ boxShadow: `inset 0 -3px 0 ${NET_COLORS[n]}` }}>
                      {NET_LABELS[n]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[res.net1, res.net2].map((row, r) => (
                  <tr key={r}>
                    <td>gradient {r + 1}</td>
                    {row.map((v, i) => (
                      <td key={i} style={{ textAlign: 'right' }}>
                        {fmt(v, 2)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="demo-readout" data-testid="grad-readout">
            <span>
              share of the first three eigenvalues <b>{res.cur.lambdas.map((l) => `${Math.round(100 * l)} %`).join(' / ')}</b>
            </span>
            <span>
              mean FD <b>{fmt(res.meanFd, 2)} mm</b>
            </span>
            <span>
              participants <b>{res.n}</b>
            </span>
            {sample !== 'adults' &&
              [
                [res.r11, res.r12],
                [res.r21, res.r22],
              ].map(([a, b], i) => (
                <span key={i}>
                  their gradient {i + 1} best matches the adults&apos; gradient <b>{Math.abs(a) >= Math.abs(b) ? 1 : 2}</b> (|r| ={' '}
                  <b>{fmt(Math.max(Math.abs(a), Math.abs(b)), 2)}</b>; with the other, {fmt(Math.min(Math.abs(a), Math.abs(b)), 2)})
                </span>
              ))}
          </div>
        </>
      )}
      <p className="demo-note">
        Real data: 155 participants of OpenNeuro ds000228 (Richardson et al., 2018; fMRIPrep 21.0.2) watching a short animated film, not
        resting; 40 regions of the Seitzman et al. (2020) atlas, 8 in each of 5 networks. Each run is cleaned with drift terms, 24 motion
        parameters and the white-matter and CSF means; correlations are Fisher-z averaged within the chosen group
        {lowFd ? ` (adults as reference: ${res?.nAdults ?? '…'} with low motion)` : ''}. Each row of the mean matrix keeps its strongest
        connections, rows are compared by cosine similarity, and the affinity matrix is embedded (diffusion map α = 0.5; Laplacian eigenmaps
        α = 0; or PCA of the affinity matrix). Gradient signs are arbitrary: gradient 1 is flipped to be positive in the default network and
        gradient 2 positive in the visual network. Children moved about twice as much as adults (mean FD 0.38 vs 0.19 mm).
      </p>
    </div>
  );
}
