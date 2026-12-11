/**
 * Shared parts of the slice-based connectivity demos (ICA networks, parcellations): loading the three real
 * ds000228 runs once, preparing the cleaned slices, a slice map with an EPI underlay and a thresholded or
 * categorical overlay, and a small progress bar.
 */
import { useEffect, useMemo, useState } from 'react';
import { colormaps } from '../../../lib/dsp/colormaps';
import { RUN_IDS, loadRun, type Run } from '../../../lib/fmri/realruns';
import { prepareSlices, type SliceClean, type SliceData } from '../../../lib/fmri/conn-parc';

export const RUN_LABELS = RUN_IDS.map((r) => r.label);

/** Loads the three runs (adult with little motion, child moderate, child a lot) once per page. */
export function useThreeRuns(): { runs: Run[] | null; error: boolean } {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all(RUN_IDS.map((r) => loadRun(r.value))).then(
      (rs) => live && setRuns(rs),
      () => live && setError(true),
    );
    return () => {
      live = false;
    };
  }, []);
  return { runs, error };
}

const sliceCache = new Map<string, SliceData>();
/** Cleaned slices, prepared after a paint so the loading message shows first. */
export function useSlices(runs: Run[] | null, clean: SliceClean, tissue?: 1 | 2 | 3): SliceData | null {
  const key = `${clean}|${tissue ?? 0}`;
  const [d, setD] = useState<SliceData | null>(() => sliceCache.get(key) ?? null);
  useEffect(() => {
    if (!runs) return;
    if (sliceCache.has(key)) {
      setD(sliceCache.get(key)!);
      return;
    }
    setD(null);
    const id = setTimeout(() => {
      const s = prepareSlices(runs, clean, tissue);
      sliceCache.set(key, s);
      setD(s);
    }, 30);
    return () => clearTimeout(id);
  }, [runs, key, clean, tissue]);
  return d && sliceCache.get(key) === d ? d : null;
}

/** Distinct colours for categorical labels (golden-angle hues). */
export function labelColor(i: number): string {
  const h = (i * 137.508) % 360;
  const l = i % 3 === 0 ? 52 : i % 3 === 1 ? 62 : 44;
  return `hsl(${h.toFixed(0)} 70% ${l}%)`;
}

export interface SliceMapProps {
  d: Pick<SliceData, 'nx' | 'ny' | 'pixels' | 'meanImg'>;
  /** One value per voxel, drawn where |value| ≥ thr (positive warm, negative cool). */
  values?: ArrayLike<number>;
  thr?: number;
  vmax?: number;
  /** One label per voxel (−1 for none), drawn in categorical colours. */
  labels?: ArrayLike<number>;
  /** Continuous values drawn on every voxel with a diverging map (for gradients). */
  diverging?: { values: ArrayLike<number>; vmax: number };
  title?: string;
  note?: string;
  /** Show L/R letters (neurological view: participant's left on the left). */
  lr?: boolean;
  selected?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

/** Bounding box of the voxels (with a 1-voxel margin) so the slice fills the frame. */
function bbox(d: SliceMapProps['d']) {
  let r0 = Infinity;
  let r1 = -Infinity;
  let c0 = Infinity;
  let c1 = -Infinity;
  for (const p of d.pixels) {
    const r = Math.floor(p / d.nx);
    const c = p % d.nx;
    r0 = Math.min(r0, r);
    r1 = Math.max(r1, r);
    c0 = Math.min(c0, c);
    c1 = Math.max(c1, c);
  }
  return {
    r0: Math.max(0, r0 - 1),
    c0: Math.max(0, c0 - 1),
    h: Math.min(d.ny, r1 + 2) - Math.max(0, r0 - 1),
    w: Math.min(d.nx, c1 + 2) - Math.max(0, c0 - 1),
  };
}

export function SliceMap(props: SliceMapProps) {
  const { d, values, labels, diverging, thr = 2.3, title, note, lr, selected, onClick } = props;
  const box = useMemo(() => bbox(d), [d]);
  const vmax = props.vmax ?? 6;
  const [href, setHref] = useState('');
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = box.w;
    canvas.height = box.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, box.w, box.h);
    const sorted = Array.from(d.meanImg).sort((a, b) => a - b);
    const lo = sorted[Math.floor(0.02 * sorted.length)];
    const hi = sorted[Math.floor(0.98 * sorted.length)];
    const hot = colormaps.hot;
    const rdbu = colormaps.rdbu;
    d.pixels.forEach((p, v) => {
      const x = (p % d.nx) - box.c0;
      const y = Math.floor(p / d.nx) - box.r0;
      const g = Math.round(40 + 170 * Math.max(0, Math.min(1, (d.meanImg[v] - lo) / (hi - lo || 1))));
      let fill = `rgb(${g},${g},${g})`;
      if (labels && labels[v] >= 0) fill = labelColor(labels[v]);
      else if (diverging) {
        const k = Math.max(0, Math.min(255, Math.round(((diverging.values[v] / diverging.vmax + 1) / 2) * 255)));
        fill = `rgb(${rdbu[k * 3]},${rdbu[k * 3 + 1]},${rdbu[k * 3 + 2]})`;
      } else if (values) {
        const z = values[v];
        if (z >= thr) {
          const k = Math.round(110 + 145 * Math.min(1, (z - thr) / (vmax - thr || 1)));
          fill = `rgb(${hot[k * 3]},${hot[k * 3 + 1]},${hot[k * 3 + 2]})`;
        } else if (z <= -thr) {
          const a = Math.min(1, (-z - thr) / (vmax - thr || 1));
          fill = `rgb(${Math.round(30 + 60 * a)},${Math.round(90 + 120 * a)},${Math.round(200 + 55 * a)})`;
        }
      }
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, 1, 1);
    });
    setHref(canvas.toDataURL());
  }, [d, values, labels, diverging, thr, vmax, box]);

  const S = 200;
  const imgH = (S * box.h) / box.w;
  const top = title ? 16 : 0;
  const H = top + imgH + (note ? 16 : 2);
  const svg = (
    <svg className="demo-plot" viewBox={`0 0 ${S} ${H}`} role="img" aria-label={props.ariaLabel ?? title ?? 'slice map'}>
      {title && (
        <text x={0} y={12} className="label" style={{ fontWeight: 600, fill: 'var(--text)', fontSize: 11 }}>
          {title}
        </text>
      )}
      {href && (
        <image href={href} x={0} y={top} width={S} height={imgH} preserveAspectRatio="none" style={{ imageRendering: 'pixelated' }} />
      )}
      {lr && (
        <g className="tick" style={{ fill: '#ddd', fontSize: 11 }}>
          <text x={4} y={top + imgH - 5}>
            L
          </text>
          <text x={S - 4} y={top + imgH - 5} textAnchor="end">
            R
          </text>
        </g>
      )}
      {selected && (
        <rect x={0.75} y={top + 0.75} width={S - 1.5} height={imgH - 1.5} fill="none" stroke="var(--accent)" strokeWidth={2.5} />
      )}
      {note && (
        <text x={S / 2} y={top + imgH + 12} className="tick" textAnchor="middle" style={{ fontSize: 10 }}>
          {note}
        </text>
      )}
    </svg>
  );
  if (!onClick) return svg;
  return (
    <button
      type="button"
      className="focus-ring"
      onClick={onClick}
      aria-pressed={selected}
      style={{ all: 'unset', cursor: 'pointer', display: 'block' }}
    >
      {svg}
    </button>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div style={{ minHeight: '4rem' }}>
      <p className="demo-note">{label}</p>
      <div
        style={{
          height: 8,
          background: 'var(--border)',
          borderRadius: 4,
          overflow: 'hidden',
          maxWidth: 360,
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

export const DATA_NOTE =
  'Real data: one axial slice (z ≈ +12 mm, 4-mm voxels) of three 5.6-minute runs (168 volumes, TR 2 s) from OpenNeuro ds000228 (Richardson et al., 2018): an adult who moved little, a child who moved moderately and a child who moved a lot, all watching the same short animated film, not resting. Preprocessed with fMRIPrep 21.0.2 by the OpenNeuro team and shown in MNI space, participant’s left on the left. Released under the PDDL.';

/** A difference with three decimals and an explicit sign ("+0.051", "−0.003", "0.000"). */
export function signed(v: number): string {
  const t = Math.abs(v).toFixed(3);
  if (Number(t) === 0) return '0.000';
  return (v > 0 ? '+' : '−') + t;
}
