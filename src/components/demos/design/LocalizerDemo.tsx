/** Selecting voxels with an independent localizer vs with the data being tested (circular analysis). */
import { useMemo, useState } from 'react';
import { Slider } from '../ui';
import { rng } from '../../../lib/fmri/glm';

const N_VOX = 2000;
const N_ROI = 100; // voxels that truly respond to the localizer category
const N_SIM = 200;
const LOC_EFFECT = 1.5; // localizer effect in the true region (in noise SDs of one run's estimate)

const METHODS = [
  { id: 'loc', label: 'Independent localizer run', note: 'selection and test use different data' },
  { id: 'split', label: 'Split half (select runs 1–2, test 3–4)', note: 'independent, half the data for each step' },
  { id: 'xbase', label: 'Select on X vs baseline, same data', note: 'selection shares the noise of X' },
  { id: 'circ', label: 'Select on X − Y, same data', note: 'fully circular' },
] as const;

export default function LocalizerDemo() {
  const [delta, setDelta] = useState(0);
  const [topPct, setTopPct] = useState(5);

  const res = useMemo(() => {
    const { randn } = rng(13);
    const k = Math.round((topPct / 100) * N_VOX);
    const acc = Object.fromEntries(METHODS.map((m) => [m.id, { est: [] as number[], tru: [] as number[], hit: [] as number[] }]));
    for (let s = 0; s < N_SIM; s++) {
      // Per voxel: estimates of X and Y (vs baseline) in each half of the main experiment, plus a localizer run.
      const inRoi = (v: number) => v < N_ROI;
      const X1 = new Float64Array(N_VOX);
      const X2 = new Float64Array(N_VOX);
      const Y1 = new Float64Array(N_VOX);
      const Y2 = new Float64Array(N_VOX);
      const L = new Float64Array(N_VOX);
      for (let v = 0; v < N_VOX; v++) {
        const base = inRoi(v) ? 1 : 0; // X and Y both evoke a response in the region
        const d = inRoi(v) ? delta : 0;
        X1[v] = base + d / 2 + Math.SQRT2 * randn();
        X2[v] = base + d / 2 + Math.SQRT2 * randn();
        Y1[v] = base - d / 2 + Math.SQRT2 * randn();
        Y2[v] = base - d / 2 + Math.SQRT2 * randn();
        L[v] = (inRoi(v) ? LOC_EFFECT : 0) + randn();
      }
      const full = (v: number) => (X1[v] + X2[v]) / 2 - (Y1[v] + Y2[v]) / 2;
      const top = (score: (v: number) => number) =>
        Array.from({ length: N_VOX }, (_, v) => v)
          .sort((a, b) => score(b) - score(a))
          .slice(0, k);
      const sel: Record<string, { vox: number[]; test: (v: number) => number }> = {
        loc: { vox: top((v) => L[v]), test: full },
        split: { vox: top((v) => X1[v] - Y1[v]), test: (v) => X2[v] - Y2[v] },
        xbase: { vox: top((v) => (X1[v] + X2[v]) / 2), test: full },
        circ: { vox: top(full), test: full },
      };
      for (const m of METHODS) {
        const { vox, test } = sel[m.id];
        const mean = (f: (v: number) => number) => vox.reduce((a, v) => a + f(v), 0) / vox.length;
        acc[m.id].est.push(mean(test));
        acc[m.id].tru.push(mean((v) => (inRoi(v) ? delta : 0)));
        acc[m.id].hit.push(vox.filter(inRoi).length / vox.length);
      }
    }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    const sd = (a: number[]) => {
      const m = avg(a);
      return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
    };
    return METHODS.map((m) => ({ ...m, est: avg(acc[m.id].est), sd: sd(acc[m.id].est), tru: avg(acc[m.id].tru), hit: avg(acc[m.id].hit) }));
  }, [delta, topPct]);

  const W = 720;
  const rowH = 62;
  const H = rowH * res.length + 34;
  const left = 320;
  const lo = Math.min(-0.2, ...res.map((r) => r.est - r.sd)) * 1.1;
  const hi = Math.max(0.6, ...res.map((r) => r.est + r.sd), delta) * 1.1;
  const sx = (v: number) => left + ((v - lo) / (hi - lo)) * (W - left - 20);
  return (
    <div>
      <svg className="demo-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Effect measured in the selected voxels, by selection method">
        <line x1={sx(0)} x2={sx(0)} y1={6} y2={H - 26} className="axis" />
        {res.map((r, i) => {
          const y = 22 + i * rowH;
          return (
            <g key={r.id}>
              <text x={0} y={y - 4} className="label" style={{ fill: 'var(--text)' }}>{r.label}</text>
              <text x={0} y={y + 12} className="tick">{r.note}</text>
              <text x={0} y={y + 28} className="tick" style={{ fill: 'var(--text)' }}>
                measured {r.est.toFixed(2)} · true {r.tru.toFixed(2)} · {Math.round(100 * r.hit)} % in region
              </text>
              <line x1={sx(r.est - r.sd)} x2={sx(r.est + r.sd)} y1={y + 8} y2={y + 8} stroke="var(--accent)" strokeWidth={2} />
              <circle cx={sx(r.est)} cy={y + 8} r={5} fill="var(--accent)" />
              <line x1={sx(r.tru)} x2={sx(r.tru)} y1={y - 1} y2={y + 17} stroke="var(--c-classic)" strokeWidth={3} />
            </g>
          );
        })}
        <text x={(left + W) / 2} y={H - 6} className="label" textAnchor="middle">Mean X − Y in the selected voxels</text>
      </svg>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>measured (mean ± SD over {N_SIM} simulated experiments)</span>
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>true mean effect of the selected voxels</span>
      </div>
      <div className="demo-controls">
        <Slider label="True X − Y effect in the region" min={0} max={1} step={0.05} value={delta} onChange={setDelta} />
        <Slider label="Voxels selected" unit="%" min={1} max={20} step={1} value={topPct} onChange={setTopPct} />
      </div>
      <p className="demo-note">
        {N_VOX} voxels, of which {N_ROI} form a region that responds to both conditions and to the localizer. Effects are in units of
        the noise SD of one run's estimate. Start with a true X − Y effect of zero: only the independent selections give zero.
      </p>
    </div>
  );
}
