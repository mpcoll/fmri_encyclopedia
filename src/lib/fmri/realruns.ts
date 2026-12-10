/**
 * Three real fMRI runs from OpenNeuro ds000228 (Richardson et al., 2018; fMRIPrep 21.0.2, PDDL), written by
 * scripts/make_real_runs.py: one axial slice (z = +11.5 mm in MNI152NLin2009cAsym) block-averaged to 4-mm
 * voxels on a 48 × 57 grid, with each voxel's series, tissue label and the run's fMRIPrep confounds.
 * Display grid: row 0 = anterior, column 0 = participant's left.
 */

export interface RunFile {
  id: string;
  participant: string;
  label: string;
  tr: number;
  nVol: number;
  nx: number;
  ny: number;
  voxelMm: number;
  zMm: number;
  /** Pixel index (row * nx + column) of each voxel. */
  voxels: number[];
  /** 1 grey matter, 2 white matter, 3 CSF. */
  tissue: number[];
  mean: number[];
  scale: number[];
  series: string;
  confounds: Record<string, (number | null)[]>;
}

export interface Run extends RunFile {
  /** One series per voxel, in the order of `voxels`. */
  data: Float64Array[];
}

export const RUN_IDS = [
  { value: 'adult-low', label: 'Adult, little motion', participant: 'sub-pixar129' },
  { value: 'child-moderate', label: 'Child, moderate', participant: 'sub-pixar047' },
  { value: 'child-high', label: 'Child, a lot', participant: 'sub-pixar012' },
] as const;
export type RunId = (typeof RUN_IDS)[number]['value'];

export function decodeRun(f: RunFile): Run {
  const bin = atob(f.series);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const q = new Int16Array(bytes.buffer);
  const data = f.voxels.map((_, v) => {
    const out = new Float64Array(f.nVol);
    for (let t = 0; t < f.nVol; t++) out[t] = f.mean[v] + q[v * f.nVol + t] * f.scale[v];
    return out;
  });
  return { ...f, data };
}

function dataUrl(id: string) {
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  return `${base}demo-data/real-runs/${id}.json`;
}

const cache = new Map<string, Promise<Run>>();
/** Fetches and decodes a run once per page. */
export function loadRun(id: RunId | string): Promise<Run> {
  if (!cache.has(id))
    cache.set(
      id,
      fetch(dataUrl(id))
        .then((r) => r.json())
        .then(decodeRun),
    );
  return cache.get(id)!;
}

/** A confound column with missing values (the first FD or DVARS) set to 0. */
export function runColumn(run: RunFile, name: string): Float64Array {
  return Float64Array.from(run.confounds[name] ?? [], (v) => (v == null || !Number.isFinite(v) ? 0 : v));
}

/** MNI coordinates (mm) of the centre of a display pixel. */
export function pixelMni(run: Pick<RunFile, 'nx' | 'ny' | 'zMm'>, pixel: number): { x: number; y: number; z: number } {
  const col = pixel % run.nx;
  const row = Math.floor(pixel / run.nx);
  return { x: -95.5 + 4 * col, y: -131.5 + 4 * (run.ny - 1 - row), z: run.zMm };
}

/** Display pixel containing an MNI (x, y) position, or -1 outside the grid. */
export function mniPixel(run: Pick<RunFile, 'nx' | 'ny'>, x: number, y: number): number {
  const col = Math.round((x + 95.5) / 4);
  const row = run.ny - 1 - Math.round((y + 131.5) / 4);
  return col < 0 || col >= run.nx || row < 0 || row >= run.ny ? -1 : row * run.nx + col;
}
