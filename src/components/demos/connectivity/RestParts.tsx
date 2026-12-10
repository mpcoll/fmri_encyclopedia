/**
 * Shared parts of the resting-state demos on real ds000228 data: loading the three voxel slices, a slice map
 * that can be clicked, and chunked confound regression of the 155-participant group.
 */
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import ImageView from '../ImageView';
import type { ColormapName } from '../../../lib/dsp/colormaps';
import { RUN_IDS, loadRun, pixelMni, type Run, type RunId } from '../../../lib/fmri/realruns';
import { groupCleanProgress, groupCleanStep } from '../../../lib/fmri/conn-rest';
import type { RealGroup, RealModel } from '../../../lib/fmri/realgroup';

export const REST_RUN_OPTIONS = RUN_IDS.map(({ value, label }) => ({
  value,
  label,
}));

/** Loads one run (cached by realruns); null until the run of the current id is in. */
export function useRestRun(id: RunId): { run: Run | null; error: boolean } {
  const [got, setGot] = useState<{ id: RunId; run: Run } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    setError(false);
    loadRun(id).then(
      (run) => live && setGot({ id, run }),
      () => live && setError(true),
    );
    return () => {
      live = false;
    };
  }, [id]);
  return { run: got && got.id === id ? got.run : null, error };
}

/** Loads all three runs (for comparisons across participants). */
export function useRestRuns(): Partial<Record<RunId, Run>> {
  const [runs, setRuns] = useState<Partial<Record<RunId, Run>>>({});
  useEffect(() => {
    let live = true;
    for (const { value } of RUN_IDS)
      loadRun(value).then(
        (r) => live && setRuns((o) => ({ ...o, [value]: r })),
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, []);
  return runs;
}

export function RestLoading({ error, what = 'Loading the real scan (about 0.6 MB)…' }: { error?: boolean; what?: string }) {
  return (
    <p className="demo-note" style={{ minHeight: '14rem' }}>
      {error ? 'Could not load the data. Reload the page to try again.' : what}
    </p>
  );
}

/** Voxel values placed on the slice grid; NaN outside the brain (drawn black). */
export function sliceImage(run: Run, values: ArrayLike<number>): Float64Array {
  const img = new Float64Array(run.nx * run.ny).fill(NaN);
  run.voxels.forEach((p, v) => (img[p] = values[v]));
  return img;
}

/** MNI (x, y) to fractional pixel coordinates (column, row) of the slice grid, for overlays. */
export function mniToGrid(run: Run, x: number, y: number): { c: number; r: number } {
  const o = pixelMni(run, 0);
  return { c: (x - o.x) / run.voxelMm + 0.5, r: (o.y - y) / run.voxelMm + 0.5 };
}

/**
 * A voxel map of the slice (left of the image is the participant's left, top is anterior). With `onPick`,
 * a click reports the MNI (x, y) of the clicked voxel.
 */
export function RestSliceMap(props: {
  run: Run;
  values: ArrayLike<number>;
  colormap: ColormapName;
  vmin: number;
  vmax: number;
  title?: string;
  note?: string;
  colorbarLabel?: string;
  overlay?: ReactNode;
  onPick?: (x: number, y: number) => void;
}) {
  const { run } = props;
  const click = (e: MouseEvent<HTMLDivElement>) => {
    if (!props.onPick) return;
    const svg = e.currentTarget.querySelector('svg');
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const vx = ((e.clientX - rect.left) * vb.width) / rect.width;
    const vy = ((e.clientY - rect.top) * vb.height) / rect.height - (props.title ? 18 : 0);
    const imgH = (300 * run.ny) / run.nx;
    const col = Math.floor((vx / 300) * run.nx);
    const row = Math.floor((vy / imgH) * run.ny);
    if (col < 0 || col >= run.nx || row < 0 || row >= run.ny) return;
    const { x, y } = pixelMni(run, row * run.nx + col);
    props.onPick(x, y);
  };
  return (
    <div onClick={click} style={props.onPick ? { cursor: 'crosshair' } : undefined}>
      <ImageView
        data={sliceImage(run, props.values)}
        w={run.nx}
        h={run.ny}
        colormap={props.colormap}
        vmin={props.vmin}
        vmax={props.vmax}
        title={props.title}
        note={props.note}
        colorbarLabel={props.colorbarLabel}
        overlay={props.overlay}
        pixelated
      />
    </div>
  );
}

/**
 * Cleans the group's region series for the given models a few participants at a time (about 0.7 s per model
 * in all), so the page stays responsive. Returns the fraction done over all models.
 */
export function useGroupCleaning(group: RealGroup | null, models: RealModel[]): number {
  const sig = models.join('|');
  const progress = () => (group ? models.reduce((a, m) => a + groupCleanProgress(group, m), 0) / models.length : 0);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!group) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      if (!live) return;
      const m = models.find((x) => groupCleanProgress(group, x) < 1);
      if (!m) return;
      groupCleanStep(group, m, 40);
      setTick((t) => t + 1);
      timer = setTimeout(step, 0);
    };
    timer = setTimeout(step, 50);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, sig]);
  return progress();
}

/** A number with a fixed number of decimals (the shared `fmt` keeps significant digits instead). */
export const fixed = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '–');
