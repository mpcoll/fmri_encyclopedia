/** Shared parts of the real-data denoising demos (OpenNeuro ds000228): loading, benchmark scheduling, matrix, cards. */
import { useEffect, useState, type ReactNode } from 'react';
import ImageView from '../ImageView';
import ArenaBar from './ArenaBar';
import { fmt } from '../ui';
import {
  NET_COLORS,
  NET_LABELS,
  loadGroup,
  loadGroupWithAroma,
  MIN_QCFC_N,
  realBenchmark,
  realEdgeMatrix,
  type BenchmarkOptions,
  type RealBenchmarks,
  type RealGroup,
  type RealModel,
  type RealSubject,
} from '../../../lib/fmri/realgroup';

export type SampleId = 'all' | 'children' | 'adults';
export const SAMPLE_FILTER: Record<SampleId, ((s: RealSubject) => boolean) | undefined> = {
  all: undefined,
  children: (s) => s.group === 'child',
  adults: (s) => s.group === 'adult',
};
export function sampleOptions(g: RealGroup | null) {
  const n = (f?: (s: RealSubject) => boolean) => (g ? g.subjects.filter((s) => !f || f(s)).length : 0);
  return [
    { value: 'all' as const, label: `All (${n()})` },
    { value: 'children' as const, label: `Children 3–12 (${n(SAMPLE_FILTER.children)})` },
    { value: 'adults' as const, label: `Adults (${n(SAMPLE_FILTER.adults)})` },
  ];
}

export interface Job {
  /** Unique description of the model and every option (results are cached under it). */
  key: string;
  model: RealModel;
  opts?: BenchmarkOptions;
}

const benchCache = new Map<string, RealBenchmarks>();

/**
 * Runs group benchmarks one at a time (about half a second each for 155 participants) so that the page stays
 * responsive; jobs are run in the order given, results are cached for the page, and a burst of changes (a
 * slider being dragged) only starts work once it settles.
 */
export function useBenchmarks(group: RealGroup | null, jobs: Job[]): Record<string, RealBenchmarks | undefined> {
  const [, setTick] = useState(0);
  const sig = jobs.map((j) => j.key).join('|');
  useEffect(() => {
    if (!group) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const pending = jobs.filter((j) => !benchCache.has(j.key));
    if (!pending.length) return;
    const step = () => {
      if (!live) return;
      const j = pending.shift();
      if (!j) return;
      if (!benchCache.has(j.key)) benchCache.set(j.key, realBenchmark(group, j.model, j.opts));
      setTick((t) => t + 1);
      timer = setTimeout(step, 0);
    };
    timer = setTimeout(step, 120);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, sig]);
  return Object.fromEntries(jobs.map((j) => [j.key, benchCache.get(j.key)]));
}

/** One strategy's benchmarks, as a card. */
export function BenchCard(props: { title: string; b?: RealBenchmarks; nTotal: number; highlight?: boolean; color?: string; children?: ReactNode }) {
  const { b } = props;
  const c = props.color ?? 'var(--c-pitfall)';
  return (
    <div className="arena-card" style={props.highlight ? { outline: '2px solid var(--accent)' } : undefined}>
      <h4>{props.title}</h4>
      {props.children}
      {!b ? (
        <div style={{ color: 'var(--text-muted)' }}>computing…</div>
      ) : (
        <div className="demo-readout" style={{ display: 'block' }}>
          <div>
            edges related to motion (QC-FC) <b>{Number.isFinite(b.pctSig) ? `${Math.round(100 * b.pctSig)} %` : `– (fewer than ${MIN_QCFC_N} participants)`}</b>
          </div>
          <ArenaBar value={Number.isFinite(b.pctSig) ? Math.round(1000 * b.pctSig) / 1000 : 0} max={0.6} color={c} />
          <div>
            QC-FC vs distance r <b>{fmt(b.distanceDependence, 2)}</b>
          </div>
          <div>
            within − between network r <b>{fmt(b.separation, 2)}</b>
          </div>
          <div>
            mean connectivity r <b>{fmt(b.meanR, 2)}</b>
          </div>
          <div>
            degrees of freedom lost <b>{Math.round(b.dofLost)}</b>
          </div>
          <ArenaBar value={Math.round(b.dofLost)} max={120} color="var(--c-decide)" />
          <div>
            participants analysed <b>{b.nIncluded}</b> of {props.nTotal}
          </div>
        </div>
      )}
    </div>
  );
}

/** Loads the group data (and the ICA-AROMA series if asked) once per page. */
export function useRealGroup(aroma = false): { group: RealGroup | null; error: boolean } {
  const [group, setGroup] = useState<RealGroup | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    (aroma ? loadGroupWithAroma() : loadGroup()).then(
      (g) => live && setGroup(g),
      () => live && setError(true),
    );
    return () => {
      live = false;
    };
  }, [aroma]);
  return { group, error };
}

export default function RealFcMatrix(props: { group: RealGroup; edges: number[]; title: string; note?: string; vmax?: number }) {
  const { group: g } = props;
  const N = g.rois.length;
  const v = props.vmax ?? 0.6;
  const bounds = g.rois.map((r, i) => (i > 0 && r.net !== g.rois[i - 1].net ? i : -1)).filter((i) => i > 0);
  return (
    <ImageView
      data={realEdgeMatrix(g, props.edges)}
      w={N}
      h={N}
      colormap="rdbu"
      vmin={-v}
      vmax={v}
      colorbarLabel="r"
      title={props.title}
      note={props.note}
      pixelated
      overlay={
        <g>
          {bounds.map((b) => (
            <g key={b}>
              <line x1={b} x2={b} y1={0} y2={N} stroke="var(--text)" strokeWidth={0.12} />
              <line y1={b} y2={b} x1={0} x2={N} stroke="var(--text)" strokeWidth={0.12} />
            </g>
          ))}
          {g.nets.map((n) => {
            const i0 = g.rois.findIndex((r) => r.net === n);
            const len = g.rois.filter((r) => r.net === n).length;
            return <rect key={n} x={0} y={i0} width={0.6} height={len} fill={NET_COLORS[n] ?? 'gray'} />;
          })}
        </g>
      }
    />
  );
}

export function RealNetworkLegend({ group }: { group: RealGroup }) {
  return (
    <div className="demo-legend">
      {group.nets.map((n) => (
        <span key={n} style={{ ['--sw' as string]: NET_COLORS[n] ?? 'gray' }}>
          {NET_LABELS[n] ?? n}
        </span>
      ))}
    </div>
  );
}

/** Placeholder shown while the group data load. */
export function GroupLoading({ error }: { error?: boolean }) {
  return (
    <p className="demo-note" style={{ minHeight: '12rem' }}>
      {error ? 'Could not load the data. Reload the page to try again.' : 'Loading 155 real runs (about 2 MB)…'}
    </p>
  );
}
