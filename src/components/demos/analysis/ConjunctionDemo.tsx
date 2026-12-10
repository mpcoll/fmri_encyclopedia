/** Conjunction inference: the minimum statistic tested against the global null versus the conjunction null (Nichols et al., 2005). */
import { useMemo, useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import { rng } from '../../../lib/fmri/glm';
import { normCdf } from '../../../lib/fmri/stats';

const W = 60;
const H = 40;
// Region layout: left third only A, right third only B, centre both, everything else neither.
function region(x: number, y: number): 'none' | 'A' | 'B' | 'both' {
  const inBand = y >= 8 && y < 32;
  if (!inBand) return 'none';
  if (x >= 4 && x < 20) return 'A';
  if (x >= 22 && x < 38) return 'both';
  if (x >= 40 && x < 56) return 'B';
  return 'none';
}

function normQuantile(p: number): number {
  // Bisection on the normal CDF (accurate enough for thresholds).
  let lo = -10;
  let hi = 10;
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    if (normCdf(m) < p) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

const COLORS = { none: 'var(--bg-muted)', gn: 'var(--c-decide)', cn: 'var(--accent)' };

function Grid({ cells, title }: { cells: ('none' | 'gn' | 'cn')[]; title: string }) {
  const s = 6;
  return (
    <svg className="demo-plot" viewBox={`0 0 ${W * s} ${H * s + 18}`} role="img" aria-label={title}>
      <text x={0} y={12} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>
        {title}
      </text>
      {cells.map((c, i) => (
        <rect key={i} x={(i % W) * s} y={18 + Math.floor(i / W) * s} width={s - 0.6} height={s - 0.6} fill={COLORS[c]} />
      ))}
      {[
        { x0: 4, x1: 20, l: 'A only' },
        { x0: 22, x1: 38, l: 'A and B' },
        { x0: 40, x1: 56, l: 'B only' },
      ].map((r) => (
        <g key={r.l}>
          <rect x={r.x0 * s - 1} y={18 + 8 * s - 1} width={(r.x1 - r.x0) * s + 1} height={24 * s + 1} fill="none" stroke="var(--text)" strokeDasharray="4 3" />
          <text x={((r.x0 + r.x1) / 2) * s} y={18 + 8 * s - 5} textAnchor="middle" className="tick">
            {r.l}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function ConjunctionDemo() {
  const [effect, setEffect] = useState(4);
  const [alpha, setAlpha] = useState<'0.05' | '0.001'>('0.001');

  const z = useMemo(() => {
    const { randn } = rng(4242);
    return Array.from({ length: W * H }, () => [randn(), randn()]);
  }, []);
  const a = Number(alpha);
  const uCN = normQuantile(1 - a);
  const uGN = normQuantile(1 - Math.sqrt(a));
  const res = useMemo(() => {
    const cells: ('none' | 'gn' | 'cn')[] = [];
    const count = { A: [0, 0, 0], B: [0, 0, 0], both: [0, 0, 0], none: [0, 0, 0] } as Record<string, number[]>;
    for (let i = 0; i < W * H; i++) {
      const r = region(i % W, Math.floor(i / W));
      const tA = z[i][0] + (r === 'A' || r === 'both' ? effect : 0);
      const tB = z[i][1] + (r === 'B' || r === 'both' ? effect : 0);
      const m = Math.min(tA, tB);
      const c = m > uCN ? 'cn' : m > uGN ? 'gn' : 'none';
      cells.push(c);
      count[r][0]++;
      if (m > uGN) count[r][1]++;
      if (m > uCN) count[r][2]++;
    }
    return { cells, count };
  }, [z, effect, uCN, uGN]);
  const pct = (r: string, k: number) => `${Math.round((100 * res.count[r][k]) / res.count[r][0])} %`;
  const single = (k: number) => (100 * (res.count.A[k] + res.count.B[k])) / (res.count.A[0] + res.count.B[0]);

  return (
    <div>
      <Grid cells={res.cells} title="Voxels declared active for A AND B" />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: COLORS.cn }}>passes the conjunction-null test (both t above {fmt(uCN, 3)})</span>
        <span style={{ ['--sw' as string]: COLORS.gn }}>passes only the global-null test (minimum t above {fmt(uGN, 3)})</span>
      </div>
      <div className="demo-controls">
        <Slider label="True effect size (in t units)" min={0} max={6} step={0.5} value={effect} onChange={setEffect} />
        <Segmented
          label="Voxelwise α"
          options={[
            { value: '0.001', label: '0.001' },
            { value: '0.05', label: '0.05' },
          ]}
          value={alpha}
          onChange={setAlpha}
        />
      </div>
      <div className="demo-readout">
        <span>
          single-effect voxels called a conjunction: global null <b>{fmt(single(1), 2)} %</b>, conjunction null <b>{fmt(single(2), 2)} %</b>
        </span>
        <span>
          true conjunction detected: global null <b>{pct('both', 1)}</b>, conjunction null <b>{pct('both', 2)}</b>
        </span>
        <span>
          null voxels: <b>{pct('none', 1)}</b> / <b>{pct('none', 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        Two independent t maps (approximated as z), each with an effect in two of the three boxes. The minimum statistic is the smaller of
        the two t values. Tested against the global null (no effect in either map), its threshold is the value u with P(min &gt; u) = α
        when both maps are null, about the (1 − √α) quantile. Tested against the conjunction null (at least one map null), each t must
        exceed the usual α threshold.
      </p>
    </div>
  );
}
