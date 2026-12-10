/**
 * Shared parts of the task-connectivity and effective-connectivity demos: a hook that runs many simulated
 * participants in small chunks (so the page stays responsive), a progress bar, a two-condition scatter plot
 * and helpers for condition spans.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LinePlot } from '../ui';
import type { TaskDesign } from '../../../lib/fmri/conn-task';

export const COND_COLORS = ['var(--c-choose)', 'var(--c-decide)'] as const;
export const COND_NAMES = ['A', 'B'] as const;

/**
 * Runs step(0) … step(n − 1) a few at a time between frames. Restarts whenever `key` changes; `items` holds the
 * results so far.
 */
export function useChunked<T>(key: string, n: number, step: (i: number) => T, chunk = 4): { items: T[]; done: boolean } {
  const [state, setState] = useState<{ key: string; items: T[] }>({
    key: '',
    items: [],
  });
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    let live = true;
    let i = 0;
    const acc: T[] = [];
    setState({ key, items: [] });
    const tick = () => {
      if (!live) return;
      const end = Math.min(n, i + chunk);
      for (; i < end; i++) acc.push(stepRef.current(i));
      setState({ key, items: acc.slice() });
      if (i < n) setTimeout(tick, 0);
    };
    const t = setTimeout(tick, 30);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key, n, chunk]);
  const items = state.key === key ? state.items : [];
  return { items, done: items.length >= n };
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div style={{ margin: '0.25rem 0 0.5rem' }}>
      <span className="demo-note" style={{ margin: 0 }}>
        {label}
      </span>
      <div
        style={{
          height: 6,
          background: 'var(--border)',
          borderRadius: 3,
          overflow: 'hidden',
          maxWidth: 320,
        }}
      >
        <div
          style={{
            width: `${Math.round(100 * Math.max(0, Math.min(1, value)))}%`,
            height: '100%',
            background: 'var(--accent)',
          }}
        />
      </div>
    </div>
  );
}

/** Least-squares slope and intercept of y on x. */
export function fitLine(x: ArrayLike<number>, y: ArrayLike<number>): { slope: number; icpt: number } {
  const n = x.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += x[i];
    my += y[i];
  }
  mx /= n;
  my /= n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
  }
  const slope = sxx > 0 ? sxy / sxx : 0;
  return { slope, icpt: my - slope * mx };
}

/** Scatter of two groups of points with their regression lines. */
export function GroupScatter(props: {
  groups: { x: number[]; y: number[]; label: string; color: string }[];
  xLabel: string;
  yLabel: string;
  title?: string;
  width?: number;
  height?: number;
}) {
  const all = props.groups.flatMap((g) => g.x);
  const allY = props.groups.flatMap((g) => g.y);
  const lim = (v: number[]) => {
    const s = [...v].sort((a, b) => a - b);
    const lo = s[Math.floor(0.01 * (s.length - 1))] ?? -1;
    const hi = s[Math.ceil(0.99 * (s.length - 1))] ?? 1;
    const pad = 0.1 * (hi - lo || 1);
    return [lo - pad, hi + pad] as [number, number];
  };
  const xd = lim(all);
  const yd = lim(allY);
  const lines = props.groups.map((g) => {
    const f = fitLine(g.x, g.y);
    return {
      y: [f.icpt + f.slope * xd[0], f.icpt + f.slope * xd[1]],
      color: g.color,
      label: g.label,
    };
  });
  return (
    <LinePlot
      x={xd}
      xDomain={xd}
      yDomain={yd}
      series={lines}
      dots={props.groups.flatMap((g) => g.x.map((x, i) => ({ x, y: g.y[i], color: g.color, r: 2.2 })))}
      xLabel={props.xLabel}
      yLabel={props.yLabel}
      title={props.title}
      width={props.width ?? 400}
      height={props.height ?? 260}
    />
  );
}

/** Shaded spans for the trials of each condition within a time window (s). */
export function conditionSpans(d: TaskDesign, t1: number) {
  return d.events
    .filter((e) => e.onset < t1)
    .map((e) => ({
      x0: e.onset,
      x1: Math.min(t1, e.onset + e.duration),
      color: COND_COLORS[e.cond],
    }));
}

/** Average of a fine-grid series over each TR. */
export function trAverage(x: ArrayLike<number>, sub: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    let s = 0;
    for (let k = 0; k < sub; k++) s += x[i * sub + k];
    return s / sub;
  });
}

export function zs(x: ArrayLike<number>): number[] {
  const a = Array.from(x);
  const m = a.reduce((s, v) => s + v, 0) / a.length;
  const sd = Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length) || 1;
  return a.map((v) => (v - m) / sd);
}

export const pct = (k: number, n: number) => (n ? Math.round((100 * k) / n) : 0);

/** A control that spans the whole width of the demo-controls grid (for segmented controls with long labels). */
export function Wide({ children }: { children: ReactNode }) {
  return <div style={{ gridColumn: '1 / -1' }}>{children}</div>;
}
