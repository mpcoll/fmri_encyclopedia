/**
 * Graph measures of the real ds000228 group connectome (155 participants, 40 regions): proportional or
 * absolute thresholds, binary or weighted graphs, and how clustering, path length, efficiency and modularity
 * depend on the density chosen, compared with degree-preserving random graphs.
 */
import { useMemo, useState, type ReactElement } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { GroupLoading, RealNetworkLegend, useRealGroup } from '../preproc/RealGroupParts';
import { MatrixView, Progress, connectomeSteps, groupMean, useSteps, type Steps } from './NetParts';
import {
  binarize,
  graphSummary,
  louvain,
  modularity,
  randomizeBinary,
  thresholdAbsolute,
  thresholdDensity,
  type Mat,
} from '../../../lib/fmri/conn-net';
import { NET_COLORS, type RealGroup } from '../../../lib/fmri/realgroup';

const DENSITIES = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5];
const N_RAND = 10;
const MODULE_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#db2777'];

function randomStats(W: Mat): { clustering: number; pathLength: number } {
  let c = 0;
  let l = 0;
  for (let k = 0; k < N_RAND; k++) {
    const s = graphSummary(randomizeBinary(binarize(W), 10, k + 1), false);
    c += s.clustering / N_RAND;
    l += s.pathLength / N_RAND;
  }
  return { clustering: c, pathLength: l };
}

interface Curves {
  clustering: number[];
  randClustering: number[];
  efficiency: number[];
  modularity: number[];
  netModularity: number[];
  connected: number[];
}

function curveSteps(G: Mat, part: number[], weighted: boolean): Steps<Curves> {
  return (function* () {
    const out: Curves = {
      clustering: [],
      randClustering: [],
      efficiency: [],
      modularity: [],
      netModularity: [],
      connected: [],
    };
    for (const [k, d] of DENSITIES.entries()) {
      const W = thresholdDensity(G, d);
      const s = graphSummary(W, weighted);
      out.clustering.push(s.clustering);
      out.efficiency.push(s.efficiency);
      out.modularity.push(s.modularity);
      out.netModularity.push(modularity(weighted ? W : binarize(W), part));
      out.connected.push(s.connected);
      out.randClustering.push(weighted ? NaN : randomStats(W).clustering);
      yield (k + 1) / DENSITIES.length;
    }
    return out;
  })();
}

function Circle({ g, W, colors }: { g: RealGroup; W: Mat; colors: string[] }) {
  const n = W.length;
  const R = 120;
  const pos = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2;
    return [150 + R * Math.cos(a), 150 + R * Math.sin(a)];
  });
  const wmax = Math.max(1e-9, ...W.flat());
  const lines: ReactElement[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (W[i][j] > 0)
        lines.push(
          <line
            key={`${i}-${j}`}
            x1={pos[i][0]}
            y1={pos[i][1]}
            x2={pos[j][0]}
            y2={pos[j][1]}
            stroke={g.rois[i].net === g.rois[j].net ? NET_COLORS[g.rois[i].net] : 'var(--text-muted)'}
            strokeOpacity={0.15 + 0.6 * (W[i][j] / wmax)}
            strokeWidth={0.6 + 1.2 * (W[i][j] / wmax)}
          />,
        );
  return (
    <svg
      className="demo-plot"
      viewBox="0 0 300 300"
      role="img"
      aria-label="Thresholded graph drawn on a circle, regions grouped by network"
    >
      {lines}
      {pos.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={5} fill={colors[i]} stroke="var(--bg)" strokeWidth={1} />
      ))}
    </svg>
  );
}

export default function GraphTheoryDemo() {
  const { group, error } = useRealGroup();
  const [mode, setMode] = useState<'density' | 'absolute'>('density');
  const [dens, setDens] = useState(0.1);
  const [thr, setThr] = useState(0.4);
  const [weighted, setWeighted] = useState<'binary' | 'weighted'>('binary');
  const [colorBy, setColorBy] = useState<'network' | 'module'>('network');
  const { value: conn, progress } = useSteps(group ? 'connectomes|24P+2P' : null, () => connectomeSteps(group!, '24P+2P'));
  const G = useMemo(() => (conn ? groupMean(conn) : null), [conn]);
  const part = useMemo(() => (group ? group.rois.map((r) => group.nets.indexOf(r.net)) : []), [group]);
  const isW = weighted === 'weighted';
  const res = useMemo(() => {
    if (!G) return null;
    const W = mode === 'density' ? thresholdDensity(G, dens) : thresholdAbsolute(G, thr);
    const used = isW ? W : binarize(W);
    const s = graphSummary(W, isW);
    const lv = louvain(used);
    const rnd = isW ? null : randomStats(W);
    const sizes = new Map<number, number>();
    lv.part.forEach((c) => sizes.set(c, (sizes.get(c) ?? 0) + 1));
    const big = [...sizes.entries()].filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1]);
    return { W, s, lv, rnd, netQ: modularity(used, part), big };
  }, [G, mode, dens, thr, isW, part]);
  const { value: curves } = useSteps(G ? `graphcurves|${weighted}` : null, () => curveSteps(G!, part, isW));
  if (!group) return <GroupLoading error={error} />;
  if (!G || !res) return <Progress progress={progress} what="Cleaning 155 runs and averaging their connectomes…" />;

  const { s, rnd, lv, big } = res;
  const colorOf = (i: number) => {
    if (colorBy === 'network') return NET_COLORS[group.rois[i].net];
    const k = big.findIndex(([c]) => c === lv.part[i]);
    return k >= 0 && k < MODULE_COLORS.length ? MODULE_COLORS[k] : 'var(--text-muted)';
  };
  const sigma = rnd ? s.clustering / rnd.clustering / (s.pathLength / rnd.pathLength) : NaN;
  const curDensity = s.density;
  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Threshold"
          options={[
            { value: 'density' as const, label: 'Proportional' },
            { value: 'absolute' as const, label: 'Absolute' },
          ]}
          value={mode}
          onChange={setMode}
        />
        {mode === 'density' ? (
          <Slider
            label="Keep the strongest"
            value={dens}
            min={0.05}
            max={0.5}
            step={0.05}
            format={(v) => `${Math.round(100 * v)} % of edges`}
            onChange={setDens}
          />
        ) : (
          <Slider
            label="Keep edges with r above"
            value={thr}
            min={0.1}
            max={0.7}
            step={0.05}
            format={(v) => v.toFixed(2)}
            onChange={setThr}
          />
        )}
        <Segmented
          label="Edges"
          options={[
            { value: 'binary' as const, label: 'Binary' },
            { value: 'weighted' as const, label: 'Weighted' },
          ]}
          value={weighted}
          onChange={setWeighted}
        />
        <Segmented
          label="Colour regions by"
          options={[
            { value: 'network' as const, label: 'Network' },
            { value: 'module' as const, label: 'Louvain module' },
          ]}
          value={colorBy}
          onChange={setColorBy}
        />
      </div>
      <div className="demo-row">
        <MatrixView
          M={res.W}
          group={group}
          title={`Thresholded group matrix (${Math.round(100 * curDensity)} % of edges)`}
          vmax={0.8}
          label="r"
        />
        <Circle g={group} W={isW ? res.W : binarize(res.W)} colors={group.rois.map((_, i) => colorOf(i))} />
      </div>
      <RealNetworkLegend group={group} />
      <div className="demo-readout">
        <span>
          density <b>{Math.round(100 * curDensity)} %</b>, pairs connected by some path <b>{Math.round(100 * s.connected)} %</b>
        </span>
        <span>
          clustering <b>{fmt(s.clustering, 2)}</b>
          {rnd && (
            <>
              {' '}
              (random graphs with the same degrees: <b>{fmt(rnd.clustering, 2)}</b>)
            </>
          )}
        </span>
        <span>
          characteristic path length <b>{fmt(s.pathLength, 2)}</b>
          {rnd && (
            <>
              {' '}
              (random: <b>{fmt(rnd.pathLength, 2)}</b>)
            </>
          )}
          {isW && ' (lengths are 1/weight)'}
        </span>
        <span>
          global efficiency <b>{fmt(s.efficiency, 2)}</b>
        </span>
        {rnd && (
          <span>
            small-world σ <b>{fmt(sigma, 2)}</b>
          </span>
        )}
        <span>
          modularity: Louvain <b>{fmt(lv.q, 2)}</b> ({big.length} modules with more than one region), the five a-priori networks{' '}
          <b>{fmt(res.netQ, 2)}</b>
        </span>
      </div>
      {curves ? (
        <>
          <LinePlot
            x={DENSITIES.map((d) => 100 * d)}
            series={[
              { y: curves.clustering, color: 'var(--accent)' },
              ...(isW
                ? []
                : [
                    {
                      y: curves.randClustering,
                      color: 'var(--accent)',
                      dashed: true,
                    },
                  ]),
              { y: curves.efficiency, color: 'var(--c-math)' },
              { y: curves.modularity, color: 'var(--c-decide)' },
              { y: curves.connected, color: 'var(--text-muted)', dashed: true },
            ]}
            vlines={[{ x: 100 * curDensity }]}
            yDomain={[0, 1]}
            height={240}
            xLabel="Density of the proportional threshold (%)"
            yLabel="Value"
            title="Every measure changes with the density you pick"
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>clustering{isW ? '' : ' (dashed: random graphs)'}</span>
            <span style={{ ['--sw' as string]: 'var(--c-math)' }}>global efficiency</span>
            <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>Louvain modularity</span>
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>fraction of pairs connected</span>
          </div>
        </>
      ) : (
        <p className="demo-note">Computing measures across densities…</p>
      )}
      <p className="demo-note">
        Group-mean correlation (Fisher z average) of 155 ds000228 participants after 24 motion parameters, WM/CSF and drift regression;
        participants watched a film. Only positive edges are kept. Random graphs: {N_RAND} degree-preserving rewirings (Maslov–Sneppen, 10
        swaps per edge). Path length averages over connected pairs only. Louvain here is a single pass of the greedy move phase, seeded, so
        modules can change slightly with the seed.
      </p>
    </div>
  );
}
