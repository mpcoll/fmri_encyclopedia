/**
 * Circular analysis on real maps: in the children of ds000228, correlate every cortical vertex's map value with a
 * score (theory-of-mind booklet, age, or shuffled scores), select the vertices that pass a threshold, and estimate
 * the brain–score correlation in the same participants (circular) or in the other half of the sample (independent).
 */
import { useMemo, useState } from 'react';
import { Segmented, Slider } from '../ui';
import SurfaceView, { SurfColorbar } from './SurfaceView';
import { Scatter, Wide } from '../connectivity/NetParts';
import { useSurfaceMaps, VaLoading, f2 } from './VaParts';
import { rng } from '../../../lib/fmri/glm';
import { shuffled } from '../../../lib/fmri/groupstats';
import { rowsWhere, type SurfData } from '../../../lib/fmri/realsurface';
import {
  alignedMean,
  criticalR,
  sample,
  selectVertices,
  selectedScore,
  vertexCorr,
  type Selection,
} from '../../../lib/fmri/group-validity';

type MapKey = 'isc' | 'seed';
type Score = 'tom' | 'age' | 'shuffled';
type Rule = 'p001' | 'top10';
const SPLITS = 50;

interface Split {
  A: number[];
  B: number[];
  xA: number[];
  xB: number[];
  rA: Float64Array;
  sel: Selection;
  circular: number;
  independent: number;
}

function scoreOf(s: SurfData, rows: number[], score: Score, rand: () => number): number[] {
  const base = rows.map((i) => (score === 'age' ? s.meta.participants[i].age : (s.meta.participants[i].tom ?? NaN)));
  return score === 'shuffled' ? shuffled(base, rand) : base;
}

function runSplit(s: SurfData, Y: Float32Array, kids: number[], n: number, score: Score, rule: Rule, seed: number): Split {
  const { rand } = rng(seed);
  const pick = sample(kids, n, rand);
  const x = scoreOf(s, pick, score, rand);
  const h = Math.floor(n / 2);
  const A = pick.slice(0, h);
  const B = pick.slice(h, 2 * h);
  const xA = x.slice(0, h);
  const xB = x.slice(h, 2 * h);
  const rA = vertexCorr(Y, s.nV, A, xA);
  const sel = selectVertices(rA, rule === 'p001' ? criticalR(h, 0.001) : Infinity, 10);
  const rB = vertexCorr(Y, s.nV, B, xB);
  return { A, B, xA, xB, rA, sel, circular: alignedMean(rA, sel), independent: alignedMean(rB, sel) };
}

export default function VaCircularityDemo() {
  const { s, maps, error } = useSurfaceMaps<MapKey>(['isc', 'seed']);
  const [mapKey, setMapKey] = useState<MapKey>('isc');
  const [score, setScore] = useState<Score>('tom');
  const [rule, setRule] = useState<Rule>('p001');
  const [n, setN] = useState(40);
  const [seed, setSeed] = useState(1);

  const kids = useMemo(() => (s ? rowsWhere(s, (p) => p.group === 'child') : []), [s]);
  const cur = useMemo(
    () => (s && maps ? runSplit(s, maps[mapKey], kids, n, score, rule, seed) : null),
    [s, maps, mapKey, kids, n, score, rule, seed],
  );
  const summary = useMemo(() => {
    if (!s || !maps) return null;
    let c = 0,
      ind = 0,
      passed = 0,
      nSel = 0;
    for (let k = 0; k < SPLITS; k++) {
      const sp = runSplit(s, maps[mapKey], kids, n, score, rule, 1000 + k);
      c += sp.circular / SPLITS;
      ind += sp.independent / SPLITS;
      if (!sp.sel.fallback) passed++;
      nSel += sp.sel.vertices.length / SPLITS;
    }
    return { c, ind, passed, nSel };
  }, [s, maps, mapKey, kids, n, score, rule]);

  if (!s || !maps || !cur || !summary) return <VaLoading error={error} />;
  const yA = selectedScore(maps[mapKey], s.nV, cur.A, cur.sel);
  const yB = selectedScore(maps[mapKey], s.nV, cur.B, cur.sel);
  const xLabel = score === 'age' ? 'Age (years)' : score === 'tom' ? 'Theory-of-mind booklet score' : 'Shuffled booklet score';
  const yLabel = `Mean ${mapKey === 'isc' ? 'ISC' : 'seed'} z, selected vertices`;
  const h = cur.A.length;
  // Selected vertices and their neighbours, so that isolated selections remain visible on the mesh.
  const ring = Array.from(new Set(cur.sel.vertices.flatMap((v) => [v, ...Array.from(s.mesh.adj[v])])));

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Map"
          value={mapKey}
          onChange={setMapKey}
          options={[
            { value: 'isc', label: 'Intersubject correlation' },
            { value: 'seed', label: 'Posterior cingulate seed' },
          ]}
        />
        <Segmented
          label="Score correlated with the map"
          value={score}
          onChange={setScore}
          options={[
            { value: 'tom', label: 'ToM booklet' },
            { value: 'age', label: 'Age' },
            { value: 'shuffled', label: 'Shuffled (null)' },
          ]}
        />
        <Segmented
          label="Selection"
          value={rule}
          onChange={setRule}
          options={[
            { value: 'p001', label: 'p < 0.001' },
            { value: 'top10', label: 'Top 10 vertices' },
          ]}
        />
        <Slider label="Children drawn (split in two halves)" value={n} min={20} max={122} step={2} onChange={setN} />
        <Wide>
          <button type="button" className="demo-button" onClick={() => setSeed(seed + 1)}>
            Draw another sample
          </button>
        </Wide>
      </div>
      <div className="demo-row" style={{ marginTop: '0.6rem' }}>
        <div>
          <SurfaceView
            mesh={s.mesh}
            values={cur.rA}
            vmax={0.7}
            outline={ring}
            title={`Correlation with the score, selection half (n = ${h}); selected vertices (and neighbours) in black`}
            viewWidth={170}
          />
          <SurfColorbar vmax={0.7} label="r" />
        </div>
        <div className="demo-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <Scatter
            x={cur.xA}
            y={yA}
            xLabel={xLabel}
            yLabel={yLabel}
            title={`Selection half: mean vertex r ${f2(cur.circular)}`}
            fit
            width={320}
            height={240}
          />
          <Scatter
            x={cur.xB}
            y={yB}
            xLabel={xLabel}
            yLabel={yLabel}
            title={`Other half, same vertices: ${f2(cur.independent)}`}
            fit
            width={320}
            height={240}
          />
        </div>
      </div>
      <div className="demo-readout">
        <span>
          This sample: <b>{cur.sel.vertices.length}</b> vertices selected{cur.sel.fallback ? ' (none passed; top 10 taken)' : ''}; mean r
          where selected <b>{f2(cur.circular)}</b>, same vertices in the other half <b>{f2(cur.independent)}</b>
        </span>
        <span>
          Average of {SPLITS} random splits: circular <b>{f2(summary.c)}</b>, independent <b>{f2(summary.ind)}</b>; some vertex passed p
          &lt; 0.001 in <b>{summary.passed}</b> of {SPLITS}
        </span>
      </div>
      <p className="demo-note">
        Correlations are signed in the direction found in the selection half (positive = same direction). In the scatter plots each point is
        a child; the line is the least-squares fit.
      </p>
    </div>
  );
}
