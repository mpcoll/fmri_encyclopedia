/**
 * Shared parts of the connectivity-estimator, dynamic-connectivity, graph and prediction demos: work split
 * into small steps (generators run between frames, results cached for the page), the cleaned ds000228 region
 * series and connectomes of all 155 participants, and small drawing helpers.
 */
import { useEffect, useState, type ReactNode } from 'react';
import ImageView from '../ImageView';
import { correlation, fisherZ, standardizeSeries, upper, type Mat } from '../../../lib/fmri/conn-net';
import { NET_COLORS, realClean, type RealGroup, type RealModel } from '../../../lib/fmri/realgroup';

const cache = new Map<string, unknown>();

/** A computation split into steps: each `yield` hands control back to the page and reports progress (0–1). */
export type Steps<T> = Generator<number, T, void>;

/** Runs a cached step when its result is known, otherwise runs the steps and caches the result. */
export function* cachedSteps<T>(key: string, make: () => Steps<T>): Steps<T> {
  if (cache.has(key)) return cache.get(key) as T;
  const v = yield* make();
  cache.set(key, v);
  return v;
}

/** Passes the steps of `gen` through, with its progress mapped to the interval [a, b]. */
export function* scaledSteps<T>(gen: Steps<T>, a: number, b: number): Steps<T> {
  let r = gen.next();
  while (!r.done) {
    yield a + (b - a) * r.value;
    r = gen.next();
  }
  return r.value;
}

/**
 * Runs the steps of `make` in slices of about 25 ms between frames so that the page stays responsive, and
 * caches the result under `key` for the page. A null key runs nothing. Changing the key abandons the work.
 */
export function useSteps<T>(key: string | null, make: () => Steps<T>): { value: T | undefined; progress: number } {
  const [state, setState] = useState<{
    key: string | null;
    value?: T;
    progress: number;
  }>({ key: null, progress: 0 });
  useEffect(() => {
    if (!key) return;
    if (cache.has(key)) {
      setState({ key, value: cache.get(key) as T, progress: 1 });
      return;
    }
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const gen = cachedSteps(key, make);
    const run = () => {
      if (!live) return;
      const t0 = performance.now();
      let r = gen.next();
      while (!r.done && performance.now() - t0 < 25) r = gen.next();
      if (r.done) setState({ key, value: r.value, progress: 1 });
      else {
        setState({ key, progress: r.value });
        timer = setTimeout(run, 0);
      }
    };
    timer = setTimeout(run, 40);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (key && cache.has(key)) return { value: cache.get(key) as T, progress: 1 };
  return state.key === key ? { value: state.value, progress: state.progress } : { value: undefined, progress: 0 };
}

export interface Connectomes {
  model: RealModel;
  /** Cleaned, standardized region series of each participant. */
  series: Float64Array[][];
  /** Pearson correlation matrix of each participant. */
  R: Mat[];
  /** Fisher-z edges (i < j order, as group.edges) of each participant. */
  z: number[][];
}

/** Cleans every participant's region series with a confound model and computes their correlation matrices. */
export function connectomeSteps(g: RealGroup, model: RealModel): Steps<Connectomes> {
  return cachedSteps(`connectomes|${model}`, function* () {
    const series: Float64Array[][] = [];
    const R: Mat[] = [];
    const z: number[][] = [];
    for (const [k, s] of g.subjects.entries()) {
      const x = standardizeSeries(realClean(s, model));
      series.push(x);
      const M = correlation(x);
      R.push(M);
      z.push(upper(M).map(fisherZ));
      yield (k + 1) / g.subjects.length;
    }
    return { model, series, R, z };
  });
}

/** Group-mean correlation (mean of Fisher z, back-transformed) as a matrix. */
export function groupMean(c: Connectomes, rows?: number[]): Mat {
  const idx = rows ?? c.R.map((_, i) => i);
  const n = c.R[0].length;
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : Math.tanh(idx.reduce((s, k) => s + fisherZ(c.R[k][i][j]), 0) / idx.length))),
  );
}

export function Progress({ progress, what }: { progress: number; what: string }) {
  return (
    <p className="demo-note" style={{ minHeight: '10rem' }}>
      {what} {Math.round(100 * progress)} %
    </p>
  );
}

/** A square matrix drawn as an image, with optional network bands for the 40 real regions. */
export function MatrixView(props: {
  M: Mat;
  title: string;
  note?: string;
  vmax?: number;
  group?: RealGroup;
  label?: string;
  diagNaN?: boolean;
  colormap?: 'rdbu' | 'gray';
}) {
  const n = props.M.length;
  const v = props.vmax ?? 1;
  const data = new Float64Array(n * n);
  props.M.forEach((r, i) => r.forEach((x, j) => (data[i * n + j] = i === j && props.diagNaN !== false ? NaN : x)));
  const g = props.group;
  const bounds = g ? g.rois.map((r, i) => (i > 0 && r.net !== g.rois[i - 1].net ? i : -1)).filter((i) => i > 0) : [];
  return (
    <ImageView
      data={data}
      w={n}
      h={n}
      colormap={props.colormap ?? 'rdbu'}
      vmin={props.colormap === 'gray' ? 0 : -v}
      vmax={v}
      colorbarLabel={props.label}
      title={props.title}
      note={props.note}
      pixelated
      overlay={
        g ? (
          <g>
            {bounds.map((b) => (
              <g key={b}>
                <line x1={b} x2={b} y1={0} y2={n} stroke="var(--text)" strokeWidth={0.12} />
                <line y1={b} y2={b} x1={0} x2={n} stroke="var(--text)" strokeWidth={0.12} />
              </g>
            ))}
            {g.nets.map((net) => {
              const i0 = g.rois.findIndex((r) => r.net === net);
              const len = g.rois.filter((r) => r.net === net).length;
              return <rect key={net} x={0} y={i0} width={0.6} height={len} fill={NET_COLORS[net] ?? 'gray'} />;
            })}
          </g>
        ) : undefined
      }
    />
  );
}

/** A scatter plot (x vs y) with an optional fitted line, drawn in the style of LinePlot. */
export function Scatter(props: {
  x: number[];
  y: number[];
  colors?: string[];
  xLabel: string;
  yLabel: string;
  title?: string;
  width?: number;
  height?: number;
  identity?: boolean;
  fit?: boolean;
}) {
  const W = props.width ?? 400;
  const H = props.height ?? 260;
  const m = { top: props.title ? 24 : 12, right: 14, bottom: 42, left: 56 };
  const lo = (a: number[]) => Math.min(...a);
  const hi = (a: number[]) => Math.max(...a);
  const pad = (a: number, b: number) => [a - 0.05 * (b - a || 1), b + 0.05 * (b - a || 1)] as const;
  let [x0, x1] = pad(lo(props.x), hi(props.x));
  let [y0, y1] = pad(lo(props.y), hi(props.y));
  if (props.identity) {
    x0 = y0 = Math.min(x0, y0);
    x1 = y1 = Math.max(x1, y1);
  }
  const sx = (v: number) => m.left + ((v - x0) / (x1 - x0)) * (W - m.left - m.right);
  const sy = (v: number) => H - m.bottom - ((v - y0) / (y1 - y0)) * (H - m.top - m.bottom);
  const ticks = (a: number, b: number) => {
    const step = 10 ** Math.floor(Math.log10((b - a) / 4));
    const s = [1, 2, 5, 10].map((k) => k * step).find((k) => (b - a) / k <= 6) ?? step * 10;
    const out: number[] = [];
    for (let t = Math.ceil(a / s) * s; t <= b + 1e-12; t += s) out.push(Math.round(t / s) * s);
    return out;
  };
  const n = props.x.length;
  const mx = props.x.reduce((a, b) => a + b, 0) / n;
  const my = props.y.reduce((a, b) => a + b, 0) / n;
  const sxx = props.x.reduce((a, b) => a + (b - mx) ** 2, 0);
  const slope = sxx > 0 ? props.x.reduce((a, b, i) => a + (b - mx) * (props.y[i] - my), 0) / sxx : 0;
  const fmtT = (t: number) => (Math.abs(t) >= 10 || Number.isInteger(t) ? String(t) : t.toPrecision(2));
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.title ?? `${props.yLabel} vs ${props.xLabel}`}>
      {props.title && (
        <text x={m.left} y={15} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
          {props.title}
        </text>
      )}
      {ticks(x0, x1).map((t) => (
        <g key={`x${t}`}>
          <line x1={sx(t)} x2={sx(t)} y1={m.top} y2={H - m.bottom} stroke="var(--border)" />
          <text x={sx(t)} y={H - m.bottom + 14} textAnchor="middle" className="tick">
            {fmtT(t)}
          </text>
        </g>
      ))}
      {ticks(y0, y1).map((t) => (
        <g key={`y${t}`}>
          <line x1={m.left} x2={W - m.right} y1={sy(t)} y2={sy(t)} stroke="var(--border)" />
          <text x={m.left - 6} y={sy(t) + 4} textAnchor="end" className="tick">
            {fmtT(t)}
          </text>
        </g>
      ))}
      <text x={(m.left + W - m.right) / 2} y={H - 6} textAnchor="middle" className="label">
        {props.xLabel}
      </text>
      <text transform={`translate(14 ${(m.top + H - m.bottom) / 2}) rotate(-90)`} textAnchor="middle" className="label">
        {props.yLabel}
      </text>
      {props.identity && <line x1={sx(x0)} y1={sy(x0)} x2={sx(x1)} y2={sy(x1)} stroke="var(--text-muted)" strokeDasharray="4 3" />}
      {props.fit && sxx > 0 && (
        <line
          x1={sx(x0)}
          y1={sy(my + slope * (x0 - mx))}
          x2={sx(x1)}
          y2={sy(my + slope * (x1 - mx))}
          stroke="var(--text)"
          strokeWidth={1.5}
        />
      )}
      {props.x.map((v, i) => (
        <circle key={i} cx={sx(v)} cy={sy(props.y[i])} r={2.6} fill={props.colors?.[i] ?? 'var(--accent)'} fillOpacity={0.75} />
      ))}
    </svg>
  );
}

/** Colours used for children and adults in scatter plots. */
export const AGE_COLORS = { child: 'var(--c-decide)', adult: 'var(--accent)' };

/** Wraps a control so that it takes a whole row of the controls grid (for segmented controls with many options). */
export function Wide({ children }: { children: ReactNode }) {
  return <div style={{ gridColumn: '1 / -1' }}>{children}</div>;
}
