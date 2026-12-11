/**
 * Granger causality between 40 regions in 155 real ds000228 runs: how often directional tests are significant,
 * how reproducible the group's directional asymmetries are across halves of the sample, and the results for
 * one pair of regions (click a cell of the matrix).
 */
import { useEffect, useMemo, useState } from 'react';
import ImageView from '../ImageView';
import { Segmented } from '../ui';
import { NET_COLORS, NET_LABELS, loadGroup, realClean, type RealGroup, type RealModel } from '../../../lib/fmri/realgroup';
import { grangerMatrix, type GrangerMatrix } from '../../../lib/fmri/conn-task';
import { corr } from '../../../lib/fmri/glm';
import { ProgressBar, pct } from './TaskConnParts';

const CHUNK = 8;
type Who = 'all' | 'child' | 'adult';

function useGranger(model: RealModel): {
  group: RealGroup | null;
  mats: GrangerMatrix[] | null;
  progress: number;
  error: boolean;
} {
  const [group, setGroup] = useState<RealGroup | null>(null);
  const [error, setError] = useState(false);
  const [state, setState] = useState<{
    model: RealModel;
    mats: GrangerMatrix[];
  }>({ model, mats: [] });
  useEffect(() => {
    let live = true;
    loadGroup().then(
      (g) => live && setGroup(g),
      () => live && setError(true),
    );
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!group) return;
    let live = true;
    let i = 0;
    const acc: GrangerMatrix[] = [];
    setState({ model, mats: [] });
    const tick = () => {
      if (!live) return;
      const end = Math.min(group.subjects.length, i + CHUNK);
      for (; i < end; i++) acc.push(grangerMatrix(realClean(group.subjects[i], model)));
      setState({ model, mats: acc.slice() });
      if (i < group.subjects.length) setTimeout(tick, 0);
    };
    const t = setTimeout(tick, 30);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [group, model]);
  const n = group?.subjects.length ?? 1;
  const mats = state.model === model ? state.mats : [];
  return {
    group,
    mats: group && mats.length === n ? mats : null,
    progress: mats.length / n,
    error,
  };
}

export default function GrangerRealDemo() {
  const [model, setModel] = useState<RealModel>('24P+2P');
  const [who, setWho] = useState<Who>('all');
  const [cell, setCell] = useState<[number, number]>([0, 32]);
  const { group, mats, progress, error } = useGranger(model);

  const stats = useMemo(() => {
    if (!group || !mats) return null;
    const N = group.rois.length;
    const idx = group.subjects.map((s, k) => (who === 'all' || s.group === who ? k : -1)).filter((k) => k >= 0);
    const asym = (sel: number[]) => {
      const m = new Float64Array(N * N);
      for (const k of sel) {
        const lr = mats[k].lr;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (i !== j) m[i * N + j] += (lr[i * N + j] - lr[j * N + i]) / sel.length;
      }
      return m;
    };
    const upper = (m: Float64Array) => {
      const out: number[] = [];
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) out.push(m[i * N + j]);
      return out;
    };
    const mean = asym(idx);
    const half = corr(upper(asym(idx.filter((_, q) => q % 2 === 0))), upper(asym(idx.filter((_, q) => q % 2 === 1))));
    let sig = 0;
    let tests = 0;
    let consistent = 0;
    for (const k of idx) {
      const p = mats[k].p;
      for (let q = 0; q < N * N; q++) {
        if (q % (N + 1) === 0) continue;
        tests++;
        if (p[q] < 0.05) sig++;
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = i + 1; j < N; j++) {
        let pos = 0;
        for (const k of idx) if (mats[k].lr[i * N + j] > mats[k].lr[j * N + i]) pos++;
        const z = (pos - idx.length / 2) / Math.sqrt(idx.length / 4);
        if (Math.abs(z) > 3.29) consistent++;
      }
    const [a, b] = cell;
    let ab = 0;
    let ba = 0;
    let both = 0;
    let aFirst = 0;
    for (const k of idx) {
      const sab = mats[k].p[a * N + b] < 0.05;
      const sba = mats[k].p[b * N + a] < 0.05;
      if (sab && sba) both++;
      else if (sab) ab++;
      else if (sba) ba++;
      if (mats[k].lr[a * N + b] > mats[k].lr[b * N + a]) aFirst++;
    }
    const vmax = Math.max(...Array.from(mean, Math.abs)) || 0.01;
    return {
      N,
      n: idx.length,
      mean,
      half,
      sigPct: (100 * sig) / tests,
      consistent,
      pairs: (N * (N - 1)) / 2,
      ab,
      ba,
      both,
      aFirst,
      vmax,
    };
  }, [group, mats, who, cell]);

  if (error) return <p className="demo-note">Could not load the data. Reload the page to try again.</p>;
  if (!group || !stats)
    return (
      <div style={{ minHeight: '20rem' }}>
        <ProgressBar
          value={progress}
          label={group ? 'Cleaning 155 runs and running 1,560 Granger tests in each…' : 'Loading 155 real runs (about 2 MB)…'}
        />
      </div>
    );

  const N = stats.N;
  const name = (i: number) => {
    const r = group.rois[i];
    const k = group.rois.slice(0, i + 1).filter((q) => q.net === r.net).length;
    return `${NET_LABELS[r.net] ?? r.net} ${k}`;
  };
  const [a, b] = cell;
  const bounds = group.rois.map((r, i) => (i > 0 && r.net !== group.rois[i - 1].net ? i : -1)).filter((i) => i > 0);

  // Arrow keys move the selected cell (skipping the diagonal), for readers who cannot click a cell.
  const onKey = (e: React.KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const s = step[e.key];
    if (!s) return;
    e.preventDefault();
    let [i, j] = [Math.min(N - 1, Math.max(0, a + s[0])), Math.min(N - 1, Math.max(0, b + s[1]))];
    if (i === j) [i, j] = [Math.min(N - 1, Math.max(0, i + s[0])), Math.min(N - 1, Math.max(0, j + s[1]))];
    if (i !== j) setCell([i, j]);
  };

  return (
    <div>
      <div className="demo-pair">
        <div
          tabIndex={0}
          className="focus-ring"
          onKeyDown={onKey}
          aria-label={`Granger asymmetry matrix. Selected: ${name(a)} to ${name(b)}. Use the arrow keys to choose another pair.`}
        >
          <ImageView
            data={stats.mean}
            w={N}
            h={N}
            colormap="rdbu"
            vmin={-stats.vmax}
            vmax={stats.vmax}
            colorbarLabel="asymmetry"
            title="Mean Granger asymmetry, row → column"
            note="Red: row → column dominates. Click a cell."
            pixelated
            overlay={
              <g>
                {bounds.map((q) => (
                  <g key={q}>
                    <line x1={q} x2={q} y1={0} y2={N} stroke="var(--text)" strokeWidth={0.12} />
                    <line y1={q} y2={q} x1={0} x2={N} stroke="var(--text)" strokeWidth={0.12} />
                  </g>
                ))}
                {group.nets.map((n) => {
                  const i0 = group.rois.findIndex((r) => r.net === n);
                  const len = group.rois.filter((r) => r.net === n).length;
                  return <rect key={n} x={0} y={i0} width={0.6} height={len} fill={NET_COLORS[n] ?? 'gray'} />;
                })}
                {Array.from({ length: N * N }, (_, q) => {
                  const i = Math.floor(q / N);
                  const j = q % N;
                  if (i === j) return null;
                  return (
                    <rect
                      key={q}
                      x={j}
                      y={i}
                      width={1}
                      height={1}
                      fill="transparent"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setCell([i, j])}
                    />
                  );
                })}
                <rect x={b} y={a} width={1} height={1} fill="none" stroke="var(--text)" strokeWidth={0.25} />
              </g>
            }
          />
        </div>
        <div>
          <div className="demo-panel-title">
            {name(a)} and {name(b)}
          </div>
          <div className="demo-readout" style={{ display: 'block' }}>
            <div>
              {name(a)} → {name(b)} only <b>{pct(stats.ab, stats.n)} %</b>
            </div>
            <div>
              {name(b)} → {name(a)} only <b>{pct(stats.ba, stats.n)} %</b>
            </div>
            <div>
              both directions <b>{pct(stats.both, stats.n)} %</b>
            </div>
            <div>
              asymmetry favours {name(a)} → {name(b)} in <b>{pct(stats.aFirst, stats.n)} %</b> of participants
            </div>
          </div>
          <div className="demo-panel-title" style={{ marginTop: '0.8rem' }}>
            All 780 pairs, {stats.n} participants
          </div>
          <div className="demo-readout" style={{ display: 'block' }}>
            <div>
              directional tests significant (p &lt; 0.05; 5 % expected by chance) <b>{stats.sigPct.toFixed(1)} %</b>
            </div>
            <div>
              split-half reproducibility of the asymmetry pattern r <b>{stats.half.toFixed(2)}</b>
            </div>
            <div>
              pairs whose direction agrees across participants (sign test, p &lt; 0.001) <b>{stats.consistent}</b> of {stats.pairs}
            </div>
          </div>
        </div>
      </div>
      <div className="demo-legend">
        {group.nets.map((n) => (
          <span key={n} style={{ ['--sw' as string]: NET_COLORS[n] ?? 'gray' }}>
            {NET_LABELS[n] ?? n}
          </span>
        ))}
      </div>
      <div className="demo-controls">
        <Segmented
          label="Participants"
          options={[
            { value: 'all', label: 'All 155' },
            { value: 'child', label: 'Children' },
            { value: 'adult', label: 'Adults' },
          ]}
          value={who}
          onChange={setWho}
        />
        <Segmented
          label="Denoising"
          options={[
            { value: '24P+2P', label: '24P + WM/CSF' },
            { value: '24P+2P+GSR', label: '+ global signal' },
          ]}
          value={model}
          onChange={(v) => setModel(v as RealModel)}
        />
      </div>
      <p className="demo-note">
        Real data: 155 participants of OpenNeuro ds000228 (Richardson et al., 2018; 122 children and 33 adults watching a short film, 168
        volumes, TR 2 s, fMRIPrep 21.0.2), 40 regions of the Seitzman et al. (2020) atlas. Each run is cleaned with the chosen confound
        model and cosine drifts; the order-1 Granger test is run in both directions for every pair. The asymmetry is the difference of the
        two log variance ratios. There is no ground truth here: a reproducible asymmetry can come from neural influence or from regional
        differences in haemodynamic timing.
      </p>
    </div>
  );
}
