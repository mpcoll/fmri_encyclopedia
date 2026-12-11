/**
 * The multiple-comparison corrections arena: family-wise error on random relabellings of real data, and
 * detection of a real adults-versus-children difference in random subsamples, for seven thresholding methods.
 * The repetitions are precomputed (scripts/make_corrections_arena.mjs, same code as the other demos) because
 * each one runs its own permutation test.
 */
import { useEffect, useMemo, useState } from 'react';
import { Segmented } from '../ui';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { MAP_OPTIONS, SurfLoading, pct, useSurfMap } from './ClParts';
import { twoSampleT } from '../../../lib/fmri/groupstats';
import { METHODS, tThreshold, wilson, type MethodKey } from '../../../lib/fmri/group-cluster';
import type { MapName } from '../../../lib/fmri/realsurface';

interface Cell {
  nRef: number;
  refThr: number;
  fwe: Record<MethodKey, number>;
  anyDetect: Record<MethodKey, number>;
  sens: Record<MethodKey, number>;
  sensSd: Record<MethodKey, number>;
  flatShare: Record<MethodKey, number>;
  nDetected: Record<MethodKey, number>;
  freq?: Record<MethodKey, string>;
}
interface Arena {
  reps: number;
  perms: number;
  sizes: number[];
  cells: Record<string, Cell>;
}

let arenaPromise: Promise<Arena> | undefined;
function loadArena(): Promise<Arena> {
  const b = import.meta.env.BASE_URL;
  arenaPromise ??= fetch(`${b.endsWith('/') ? b : b + '/'}demo-data/real-surface/corrections-arena.json`).then((r) => r.json());
  return arenaPromise;
}

function decodeFreq(b64: string): Float64Array {
  const bin = atob(b64);
  return Float64Array.from({ length: bin.length }, (_, i) => bin.charCodeAt(i) / 255);
}

const COLORS: Record<MethodKey, string> = {
  uncorrected: '#9ca3af',
  bonferroni: '#1f77b4',
  fdr: '#2ca02c',
  maxt: '#9467bd',
  cluster01: '#ff7f0e',
  cluster001: '#d62728',
  tfce: '#17becf',
};

function Cellbar({ x, max, color, ci }: { x: number; max: number; color: string; ci?: [number, number] }) {
  const w = 90;
  return (
    <svg width={w} height={12} style={{ display: 'block' }} aria-hidden="true">
      <rect x={0} y={2} width={w} height={8} fill="var(--border)" opacity={0.4} />
      <rect x={0} y={2} width={Math.min(w, (x / max) * w)} height={8} fill={color} />
      {ci && <line x1={(ci[0] / max) * w} x2={Math.min(w, (ci[1] / max) * w)} y1={6} y2={6} stroke="var(--text)" strokeWidth={1.5} />}
      {max === 0.3 && <line x1={(0.05 / max) * w} x2={(0.05 / max) * w} y1={0} y2={12} stroke="var(--c-pitfall)" strokeWidth={1.5} />}
    </svg>
  );
}

export default function ClArenaDemo() {
  const [map, setMap] = useState<MapName>('isc');
  const [size, setSize] = useState('25');
  const [method, setMethod] = useState<MethodKey>('tfce');
  const [arena, setArena] = useState<Arena | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    loadArena()
      .then(setArena)
      .catch(() => setErr(true));
  }, []);
  const { s, Y, error } = useSurfMap(map);
  const cell = arena?.cells[`${map}-${size}`];

  const ref = useMemo(() => {
    if (!s || !Y || !cell) return null;
    const all = s.meta.participants.map((_, i) => i);
    const a = all.filter((i) => s.meta.participants[i].group === 'adult');
    const b = all.filter((i) => s.meta.participants[i].group === 'child');
    const t = twoSampleT(Y, s.nV, a, b).t;
    const thr = tThreshold(0.05 / s.nV, a.length + b.length - 2);
    const verts = Array.from({ length: s.nV }, (_, v) => v).filter((v) => Math.abs(t[v]) > thr);
    const inRef = new Uint8Array(s.nV);
    for (const v of verts) inRef[v] = 1;
    return { outline: verts.filter((v) => Array.from(s.mesh.adj[v]).some((u) => !inRef[u])) };
  }, [s, Y, cell]);

  const freq = useMemo(() => {
    const f = arena?.cells[`${map}-25`]?.freq?.[method];
    return f ? decodeFreq(f) : null;
  }, [arena, map, method]);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Map" options={MAP_OPTIONS} value={map} onChange={setMap} />
        <Segmented
          label="Participants per group"
          options={(arena?.sizes ?? [15, 25]).map((n) => ({ value: String(n), label: String(n) }))}
          value={size}
          onChange={setSize}
        />
      </div>
      {!arena || !cell ? (
        <SurfLoading error={err} what="Loading the precomputed arena…" />
      ) : (
        <>
          <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
            <table className="demo-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Family-wise error (null relabellings; red line 5 %)</th>
                  <th>Reference vertices found</th>
                  <th>Runs detecting anything</th>
                  <th>Detections where the full-sample |t| &lt; 2</th>
                </tr>
              </thead>
              <tbody>
                {METHODS.map((m) => {
                  const fwe = cell.fwe[m.key] / arena.reps;
                  const ci = wilson(cell.fwe[m.key], arena.reps);
                  return (
                    <tr key={m.key}>
                      <td>
                        <span style={{ display: 'inline-block', width: 10, height: 10, background: COLORS[m.key], marginRight: 6 }} />
                        {m.label}
                      </td>
                      <td>
                        <Cellbar x={Math.min(fwe, 0.3)} max={0.3} color={COLORS[m.key]} ci={[ci[0], Math.min(ci[1], 0.3)]} />
                        {pct(fwe)}
                      </td>
                      <td>
                        <Cellbar x={cell.sens[m.key]} max={1} color={COLORS[m.key]} />
                        <span style={{ whiteSpace: 'nowrap' }}>
                          {pct(cell.sens[m.key])} ± {pct(cell.sensSd[m.key])}
                        </span>
                      </td>
                      <td>{pct(cell.anyDetect[m.key] / arena.reps)}</td>
                      <td>{pct(cell.flatShare[m.key])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="demo-readout">
            <span>
              repetitions <b>{arena.reps}</b> null + <b>{arena.reps}</b> signal, <b>{arena.perms}</b> permutations each
            </span>
            <span>
              reference: <b>{cell.nRef}</b> vertices with |t| &gt; {cell.refThr.toFixed(2)} in all 155 (Bonferroni)
            </span>
          </div>
          <div className="demo-controls">
            <Segmented
              label="Detection frequency map (25 per group)"
              options={METHODS.map((m) => ({ value: m.key, label: m.label.replace('Permutation ', '').replace('Uncorrected ', '') }))}
              value={method}
              onChange={setMethod}
            />
          </div>
          {!s || !freq || !ref ? (
            <SurfLoading error={error} />
          ) : (
            <>
              <SurfaceView
                mesh={s.mesh}
                values={freq}
                threshold={0.02}
                vmax={1}
                scale="positive"
                outline={ref.outline}
                title={`${METHODS.find((m) => m.key === method)!.label}: share of subsamples detecting each vertex`}
                ariaLabel="Detection frequency on the cortical surface"
              />
              <SurfColorbar vmax={1} threshold={0.02} scale="positive" label="share of subsamples" />
              <p className="demo-note">Black outline: border of the reference region.</p>
            </>
          )}
        </>
      )}
      <p className="demo-note">
        Real data, precomputed with the code these pages use (scripts/make_corrections_arena.mjs, seeded). Null repetitions draw 2n of the
        155 ds000228 participants and split them at random; any significant vertex is a family-wise error. Signal repetitions draw n adults
        (of 33) and n children (of 122); detections are compared with the reference, the vertices where all 155 participants show an
        adults-versus-children difference at a Bonferroni threshold. The reference contains the subsampled participants and is itself an
        estimate, so &quot;reference vertices found&quot; approximates sensitivity, and detections outside it are not necessarily false. All
        tests are two-sided at α = .05; permutation methods use their own label permutations in every repetition; TFCE uses E = 1, H = 2 and
        25 steps.
      </p>
    </div>
  );
}
