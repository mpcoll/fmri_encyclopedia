/** ICA-based denoising: eight components with their maps, time courses and ICA-AROMA features; classify them and remove the noise components aggressively or non-aggressively. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { AROMA, icaClean, icaScene, taskT } from '../../../lib/fmri/denoise';
import type { Removal } from '../../../lib/fmri/denoise';

function Scatter(props: { pts: { x: number; y: number; noise: boolean; label: string }[] }) {
  const W = 300;
  const H = 230;
  const m = { l: 44, r: 10, t: 12, b: 38 };
  // Rounded so that server and browser render identical attributes.
  const sx = (v: number) => Math.round(10 * (m.l + v * (W - m.l - m.r))) / 10;
  const sy = (v: number) => Math.round(10 * (H - m.b - v * (H - m.t - m.b))) / 10;
  const [a, b, c] = AROMA.lda;
  const yAt = (x: number) => -(a + b * x) / c;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: 360 }} role="img" aria-label="Components plotted by maximum motion correlation and edge fraction">
      <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} fill="none" stroke="var(--border)" />
      <polygon points={`${sx(0)},${sy(yAt(0))} ${sx(1)},${sy(yAt(1))} ${sx(1)},${sy(1)} ${sx(0)},${sy(1)}`} fill="var(--c-pitfall)" opacity={0.08} />
      <line x1={sx(0)} y1={sy(yAt(0))} x2={sx(1)} y2={sy(yAt(1))} stroke="var(--c-pitfall)" strokeDasharray="4 3" />
      <text x={sx(0.98)} y={sy(0.95)} textAnchor="end" fontSize={10} fill="var(--c-pitfall)">motion</text>
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <text x={sx(v)} y={H - m.b + 14} textAnchor="middle" fontSize={10} fill="var(--text-muted)">{v}</text>
          <text x={m.l - 6} y={sy(v) + 3} textAnchor="end" fontSize={10} fill="var(--text-muted)">{v}</text>
        </g>
      ))}
      <text x={(W + m.l) / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--text-muted)">max correlation with motion parameters</text>
      <text x={12} y={(H - m.b + m.t) / 2} textAnchor="middle" fontSize={11} fill="var(--text-muted)" transform={`rotate(-90 12 ${(H - m.b + m.t) / 2})`}>edge fraction</text>
      {props.pts.map((p) => (
        <g key={p.label}>
          <circle cx={sx(p.x)} cy={sy(p.y)} r={8} fill={p.noise ? 'var(--c-pitfall)' : 'var(--accent)'} opacity={0.85} />
          <text x={sx(p.x)} y={sy(p.y) + 3.5} textAnchor="middle" fontSize={10} fill="white">{p.label}</text>
        </g>
      ))}
    </svg>
  );
}

export default function IcaDemo() {
  const [taskMotion, setTaskMotion] = useState(0.4);
  const [mode, setMode] = useState<'aroma' | 'manual'>('aroma');
  const [manual, setManual] = useState<boolean[] | null>(null);
  const [removal, setRemoval] = useState<Removal>('nonaggressive');
  const scene = useMemo(() => icaScene({ taskMotion }), [taskMotion]);
  const aroma = scene.comps.map((c) => c.aromaNoise);
  const labels = mode === 'manual' && manual ? manual : aroma;
  const toggle = (k: number) => {
    const base = mode === 'manual' && manual ? manual : aroma;
    setManual(base.map((v, j) => (j === k ? !v : v)));
    setMode('manual');
  };
  const series = useMemo(
    () => ({
      none: icaClean(scene, labels, 'none'),
      nonaggressive: icaClean(scene, labels, 'nonaggressive'),
      aggressive: icaClean(scene, labels, 'aggressive'),
    }),
    [scene, labels],
  );
  const nRemoved = labels.filter(Boolean).length;
  const t = {
    none: taskT(series.none, scene.taskReg, scene.tr),
    nonaggressive: taskT(series.nonaggressive, scene.taskReg, scene.tr, nRemoved),
    aggressive: taskT(series.aggressive, scene.taskReg, scene.tr, nRemoved),
  };
  const time = Array.from({ length: scene.nVol }, (_, i) => i * scene.tr);
  const z = (y: ArrayLike<number>) => {
    const m = Array.from(y).reduce((a, b) => a + b, 0) / y.length;
    return Array.from(y, (v) => v - m);
  };
  const tReg = (() => {
    const shown = series[removal];
    const sd = Math.sqrt(z(shown).reduce((a, b) => a + b * b, 0) / shown.length) || 1;
    const r = z(scene.taskReg);
    const rs = Math.sqrt(r.reduce((a, b) => a + b * b, 0) / r.length) || 1;
    return r.map((v) => (v / rs) * sd);
  })();

  return (
    <div>
      <div className="arena-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        {scene.comps.map((c, k) => (
          <div key={c.name} className="arena-card" style={{ borderColor: labels[k] ? 'var(--c-pitfall)' : undefined }}>
            <h4>
              {k + 1}. {c.name}
            </h4>
            <ImageView data={c.map} w={scene.n} h={scene.n} colormap="rdbu" vmin={-1.5} vmax={1.5} pixelated />
            <LinePlot x={time} series={[{ y: Array.from(c.tc), color: labels[k] ? 'var(--c-pitfall)' : 'var(--accent)' }]} height={70} width={300} yDomain={[-3.5, 3.5]} />
            <div style={{ fontSize: '0.75rem', lineHeight: 1.35 }}>
              motion r <b>{c.maxRP.toFixed(2)}</b> · HFC <b>{c.hfc.toFixed(2)}</b>
              <br />
              edge <b>{c.edge.toFixed(2)}</b> · CSF <b>{c.csf.toFixed(2)}</b>
              <br />
              AROMA: <b>{c.aromaNoise ? `noise (${c.reason})` : 'kept'}</b>
            </div>
            <button type="button" className="demo-button" onClick={() => toggle(k)} style={{ marginTop: 4, fontSize: '0.75rem' }}>
              {labels[k] ? 'Removing — keep instead' : 'Kept — remove instead'}
            </button>
          </div>
        ))}
      </div>
      <div className="demo-row">
        <div>
          <Scatter pts={scene.comps.map((c, k) => ({ x: c.maxRP, y: c.edge, noise: labels[k], label: String(k + 1) }))} />
          <p className="demo-note" style={{ marginTop: 0 }}>
            AROMA&apos;s motion rule: components above the dashed line are motion. Components with more than {AROMA.csf * 100} % of their
            map in CSF, or high-frequency content above {AROMA.hfc}, are noise whatever their position here.
          </p>
        </div>
        <div>
          <LinePlot
            x={time}
            xLabel="Time (s)"
            yLabel="Signal (a.u.)"
            height={230}
            width={420}
            series={[
              { y: z(series.none), color: 'var(--text-muted)' },
              { y: z(series[removal]), color: 'var(--accent)' },
              { y: tReg, color: 'var(--c-decide)', dashed: true },
            ]}
            title="Task-region signal"
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>raw</span>
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>{removal === 'none' ? 'raw' : `${removal === 'aggressive' ? 'aggressive' : 'non-aggressive'} removal`}</span>
            <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>task model</span>
          </div>
        </div>
      </div>
      <div className="demo-controls">
        <Slider label="Task-locked head motion" min={0} max={0.8} step={0.1} value={taskMotion} onChange={(v) => { setTaskMotion(v); setManual(null); setMode('aroma'); }} format={(v) => fmt(v, 1)} />
        <Segmented
          label="Labels"
          options={[
            { value: 'aroma', label: 'AROMA rules' },
            { value: 'manual', label: 'Your choice' },
          ]}
          value={mode}
          onChange={(v) => {
            setMode(v);
            if (v === 'manual' && !manual) setManual(aroma);
          }}
        />
        <Segmented
          label="Removal"
          options={[
            { value: 'none', label: 'None' },
            { value: 'nonaggressive', label: 'Non-aggressive' },
            { value: 'aggressive', label: 'Aggressive' },
          ]}
          value={removal}
          onChange={setRemoval}
        />
      </div>
      <div className="demo-readout">
        <span>
          task t, raw <b>{t.none.toFixed(1)}</b>
        </span>
        <span>
          non-aggressive <b>{t.nonaggressive.toFixed(1)}</b>
        </span>
        <span>
          aggressive <b>{t.aggressive.toFixed(1)}</b>
        </span>
        <span>
          components removed <b>{nRemoved} of {scene.comps.length}</b>
        </span>
      </div>
      <p className="demo-note">
        A simulated 400-s block-design run on a real 2D brain slice (MNI152 template), written as eight known components plus unstructured noise; real ICA estimates the
        components and does not separate them this cleanly. Motion r is the largest absolute correlation with the realignment parameters and
        their expansions; HFC is the frequency, as a fraction of the range from 0.01 Hz to Nyquist, below which half the power lies; edge and
        CSF are the fractions of the map at the brain edge and in deep CSF. Non-aggressive removal fits all components together and subtracts
        only the noise components&apos; share; aggressive removal regresses the noise time courses out of the data, taking with them any signal
        they share. The task t is for the mean of the task region (both hemispheres), with drift terms and the removed components counted as
        lost degrees of freedom.
      </p>
    </div>
  );
}
