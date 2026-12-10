/** Searchlight mapping: a 2D slab with four kinds of information, mapped with a moving disc and a cross-validated classifier. */
import { useMemo, useState } from 'react';
import { Checkbox, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { SL_N, binomialThreshold, discOffsets, searchlight, searchlightScene } from '../../../lib/fmri/analysis-rep';

const N = SL_N;
const RUNS = 6;

function bbox(cells: number[]) {
  const xs = cells.map((c) => c % N);
  const ys = cells.map((c) => Math.floor(c / N));
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
}

export default function SearchlightDemo() {
  const [radius, setRadius] = useState(2);
  const [trials, setTrials] = useState(4);
  const [smooth, setSmooth] = useState(false);
  const scene = useMemo(() => searchlightScene(), []);
  const res = useMemo(() => searchlight(scene.diff, { radius, trials, runs: RUNS, noiseSmooth: smooth ? 1 : 0 }), [scene, radius, trials, smooth]);
  const thrK = binomialThreshold(res.nTest, 0.5, 0.001);
  const thr = thrK / res.nTest;
  const sig = Array.from(res.acc, (a) => a >= thr);
  const supra = Float64Array.from(res.acc, (a, i) => (sig[i] ? a : 0.5));

  // Assign each significant voxel to the nearest informative voxel's region (within the searchlight radius + 1).
  const info = scene.regions.flatMap((g) => g.cells.map((c) => ({ c, key: g.key })));
  const counts: Record<string, number> = { fine: 0, single: 0, broad: 0, uniform: 0, none: 0 };
  sig.forEach((s, i) => {
    if (!s) return;
    const x = i % N;
    const y = Math.floor(i / N);
    let best = Infinity;
    let key = 'none';
    for (const p of info) {
      const d = Math.hypot((p.c % N) - x, Math.floor(p.c / N) - y);
      if (d < best) {
        best = d;
        key = p.key;
      }
    }
    counts[best <= radius + 1 ? key : 'none']++;
  });
  const broad = scene.regions.find((g) => g.key === 'broad')!;
  const broadHit = broad.cells.filter((c) => sig[c]).length;
  const uniform = scene.regions.find((g) => g.key === 'uniform')!;
  const uniformPeak = Math.max(...uniform.cells.map((c) => res.acc[c]));

  const outlines = (
    <g>
      {scene.regions.map((g) => {
        const b = bbox(g.cells);
        return (
          <rect key={g.key} x={b.x - 0.05} y={b.y - 0.05} width={b.w + 0.1} height={b.h + 0.1} fill="none" stroke={g.color} strokeWidth={0.25} />
        );
      })}
    </g>
  );
  const absDiff = Float64Array.from(scene.diff, (v) => Math.abs(v));

  return (
    <div>
      <div className="demo-row three">
        <ImageView data={absDiff} w={N} h={N} colormap="hot" vmin={0} vmax={1.2} title="True information (|A − B| per voxel)" overlay={outlines} pixelated />
        <ImageView data={res.acc} w={N} h={N} colormap="viridis" vmin={0.4} vmax={1} title="Searchlight accuracy" colorbarLabel="accuracy" pixelated />
        <ImageView
          data={supra}
          w={N}
          h={N}
          colormap="hot"
          vmin={0.5}
          vmax={1}
          title={`Accuracy ≥ ${fmt(thr, 2)} (p < 0.001)`}
          note={`${sig.filter(Boolean).length} significant searchlight centres`}
          overlay={outlines}
          pixelated
        />
      </div>
      <div className="demo-legend">
        {scene.regions.map((g) => (
          <span key={g.key} style={{ ['--sw' as string]: g.color }}>{g.name}</span>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Searchlight radius" unit="voxels" min={1} max={4} step={1} value={radius} onChange={setRadius} />
        <Slider label="Trials per condition per run" min={2} max={10} step={1} value={trials} onChange={setTrials} />
        <Checkbox label="Spatially smooth noise" checked={smooth} onChange={setSmooth} />
      </div>
      <div className="demo-readout">
        <span>
          voxels per searchlight <b>{discOffsets(radius).length}</b>
        </span>
        <span>
          one informative voxel → significant centres <b>{counts.single}</b>
        </span>
        <span>
          16-voxel patch → significant centres <b>{counts.fine}</b>
        </span>
        <span>
          broad weak pattern: voxels detected <b>{broadHit} / 100</b>
        </span>
        <span>
          uniform activation: peak accuracy <b>{fmt(uniformPeak, 2)}</b>
        </span>
        <span>
          significant centres away from any information <b>{counts.none}</b>
        </span>
      </div>
      <p className="demo-note">
        A 32 × 32 slab of voxels, {RUNS} runs, two conditions. Coloured boxes mark the truly informative voxels: a 16-voxel patch with
        a fine-grained pattern (half the voxels prefer A, half B, so its mean does not change), a single strongly informative voxel, a
        broad 10 × 10 region with a weak fine-grained pattern, and a 5 × 5 region that simply responds more to A.
        Each centre&apos;s disc is classified with a nearest-centroid classifier, leaving one run out; the threshold is a one-sided binomial
        test at p &lt; 0.001, uncorrected, which is too lenient for cross-validated accuracies (in this simulation, pure noise exceeds it in
        0.2–0.4 % of centres); permutation tests are safer. Noise is independent between voxels unless smoothed.
      </p>
    </div>
  );
}
