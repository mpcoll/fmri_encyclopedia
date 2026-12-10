/**
 * Real whole-brain maps for the group analysis demos: 155 participants of OpenNeuro ds000228 (Richardson et al.,
 * 2018; 122 children aged 3–12 and 33 adults watching a short animated film), fMRIPrep 21.0.2 derivatives on the
 * fsaverage5 surface, cleaned with non-aggressive ICA-AROMA plus white-matter, CSF and drift regressors and averaged
 * onto the coarser fsaverage4 mesh (scripts/extract_group_surface.py, scripts/make_real_surface.py). Each map is one
 * value per participant per cortical vertex (medial wall removed): seed connectivity with the posterior cingulate
 * (whole film and each half) and leave-one-out intersubject correlation, both as Fisher z.
 */
import type { Adjacency } from './groupstats';

export type MapName = 'seed' | 'seed_h1' | 'seed_h2' | 'isc';
export const MAP_LABELS: Record<MapName, string> = {
  seed: 'Posterior cingulate connectivity',
  seed_h1: 'Posterior cingulate connectivity, first half',
  seed_h2: 'Posterior cingulate connectivity, second half',
  isc: 'Intersubject correlation',
};

export interface Participant {
  id: string;
  age: number;
  sex: 'M' | 'F';
  group: 'child' | 'adult';
  ageGroup: string;
  meanFd: number | null;
  /** Theory-of-mind booklet score (proportion correct, children only). */
  tom: number | null;
  /** Explicit false-belief task: pass, inc(onsistent) or fail (3–5-year-olds only). */
  fb: string | null;
}

export interface SurfMesh {
  /** All fsaverage4 vertices (2 × 2562, left then right). */
  nAll: number;
  /** Cortical vertices: index into the full mesh of each compact (cortex-only) vertex. */
  cortex: Int32Array;
  /** Compact index of each full-mesh vertex, −1 on the medial wall. */
  compact: Int32Array;
  /** Coordinates (x, y, z per vertex, full mesh): inflated for display, mid-thickness in MNI-like space. */
  infl: Float32Array;
  mid: Float32Array;
  faces: Uint32Array;
  sulc: Float32Array;
  /** Vertex area, mm² (full mesh). */
  area: Float32Array;
  /** Yeo 7-network and Desikan–Killiany labels (full mesh) and their names. */
  yeo: Int16Array;
  yeoNames: Record<number, string>;
  dk: Int16Array;
  dkNames: Record<number, string>;
  /** Neighbours of each compact vertex among cortical vertices (compact indices). */
  adj: Adjacency;
  /** Area of each compact vertex. */
  cArea: Float64Array;
  /** Hemisphere of each compact vertex. */
  hemi: Uint8Array;
}

export interface SurfMeta {
  participants: Participant[];
  seed: { centres: number[][]; radiusMm: number; vertices: number[] };
  nVolumes: number;
  tr: number;
  smoothingPasses: number;
  scales: Record<MapName, number>;
}

export interface SurfData {
  mesh: SurfMesh;
  meta: SurfMeta;
  /** Number of participants and cortical vertices. */
  nSub: number;
  nV: number;
}

function base(): string {
  const b = import.meta.env.BASE_URL;
  return `${b.endsWith('/') ? b : b + '/'}demo-data/real-surface/`;
}

interface MeshFile {
  infl: number[][];
  mid: number[][];
  faces: number[][];
  sulc: number[];
  area: number[];
  yeo: number[];
  yeoNames: Record<string, string>;
  dk: number[];
  dkNames: Record<string, string>;
}
interface MetaFile extends SurfMeta {
  nVertices: number;
  cortex: number[];
}

/** Builds the mesh structure from the two JSON files (exported for tests). */
export function buildSurface(m: MeshFile, meta: MetaFile): SurfData {
  const nAll = meta.nVertices;
  const cortex = Int32Array.from(meta.cortex);
  const compact = new Int32Array(nAll).fill(-1);
  cortex.forEach((v, i) => (compact[v] = i));
  const nbr: Set<number>[] = Array.from({ length: cortex.length }, () => new Set());
  for (const [a, b, c] of m.faces) {
    for (const [u, v] of [
      [a, b],
      [b, c],
      [a, c],
    ]) {
      const cu = compact[u];
      const cv = compact[v];
      if (cu >= 0 && cv >= 0) {
        nbr[cu].add(cv);
        nbr[cv].add(cu);
      }
    }
  }
  const half = nAll / 2;
  const mesh: SurfMesh = {
    nAll,
    cortex,
    compact,
    infl: Float32Array.from(m.infl.flat()),
    mid: Float32Array.from(m.mid.flat()),
    faces: Uint32Array.from(m.faces.flat()),
    sulc: Float32Array.from(m.sulc),
    area: Float32Array.from(m.area),
    yeo: Int16Array.from(m.yeo),
    yeoNames: Object.fromEntries(Object.entries(m.yeoNames).map(([k, v]) => [Number(k), v])),
    dk: Int16Array.from(m.dk),
    dkNames: Object.fromEntries(Object.entries(m.dkNames).map(([k, v]) => [Number(k), v])),
    adj: nbr.map((s) => Int32Array.from(s)),
    cArea: Float64Array.from(cortex, (v) => m.area[v]),
    hemi: Uint8Array.from(cortex, (v) => (v < half ? 0 : 1)),
  };
  return { mesh, meta, nSub: meta.participants.length, nV: cortex.length };
}

let surfPromise: Promise<SurfData> | undefined;
const mapPromises: Partial<Record<MapName, Promise<Float32Array>>> = {};

/** Mesh and participant table (about 0.5 MB, cached). */
export function loadSurface(): Promise<SurfData> {
  surfPromise ??= Promise.all([fetch(`${base()}mesh.json`).then((r) => r.json()), fetch(`${base()}meta.json`).then((r) => r.json())]).then(
    ([m, meta]) => buildSurface(m, meta),
  );
  return surfPromise;
}

/** Decodes an int8 map file: participants × cortical vertices, row by row. */
export function decodeMap(bytes: ArrayBuffer, scale: number): Float32Array {
  const q = new Int8Array(bytes);
  const out = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) out[i] = q[i] * scale;
  return out;
}

/** One map for every participant (about 0.75 MB, cached): Y[i * nV + v]. */
export function loadMap(name: MapName): Promise<Float32Array> {
  mapPromises[name] ??= Promise.all([loadSurface(), fetch(`${base()}${name}.bin`).then((r) => r.arrayBuffer())]).then(([s, buf]) =>
    decodeMap(buf, s.meta.scales[name]),
  );
  return mapPromises[name]!;
}

/** Rows (participant indices) matching a filter. */
export function rowsWhere(s: SurfData, f: (p: Participant, i: number) => boolean): number[] {
  const out: number[] = [];
  s.meta.participants.forEach((p, i) => {
    if (f(p, i)) out.push(i);
  });
  return out;
}

/** Mid-thickness coordinate (mm) of a compact vertex. */
export function vertexMni(s: SurfData, v: number): [number, number, number] {
  const f = s.mesh.cortex[v] * 3;
  return [s.mesh.mid[f], s.mesh.mid[f + 1], s.mesh.mid[f + 2]];
}

/** Desikan–Killiany region name of a compact vertex, with a hemisphere prefix. */
export function vertexRegion(s: SurfData, v: number): string {
  const full = s.mesh.cortex[v];
  const name = s.mesh.dkNames[s.mesh.dk[full]] ?? 'unknown';
  return `${s.mesh.hemi[v] ? 'R' : 'L'} ${name}`;
}

/** Yeo 7-network names in the usual order, for labels 1–7. */
export const YEO7 = ['Visual', 'Somatomotor', 'Dorsal attention', 'Ventral attention', 'Limbic', 'Frontoparietal', 'Default'];

/** Yeo network (1–7, 0 if none) of a compact vertex. */
export function vertexNetwork(s: SurfData, v: number): number {
  const name = s.mesh.yeoNames[s.mesh.yeo[s.mesh.cortex[v]]] ?? '';
  const m = /7Networks_(\d)/.exec(name);
  return m ? Number(m[1]) : 0;
}
