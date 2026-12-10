/** Design efficiency explorer: block length, SOA, jitter, null events, contrast and high-pass filter. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { makeEvents, scoreDesign, type DesignSpec } from '../../../lib/fmri/designs';
import { regressor, rng, type JitterKind } from '../../../lib/fmri/glm';

const TR = 2;
const DUR = 480;
const N = DUR / TR;
const SEEDS = [1, 2, 3, 4];
const FIR = 10;
type Family = 'block' | 'event';
type Contrast = 'a' | 'a-b';
type HP = '64' | '128' | 'none';

const hpHz = (hp: HP) => (hp === 'none' ? 0 : 1 / Number(hp));

export default function EfficiencyDemo() {
  const [family, setFamily] = useState<Family>('event');
  const [contrast, setContrast] = useState<Contrast>('a');
  const [blockLen, setBlockLen] = useState(16);
  const [restLen, setRestLen] = useState(16);
  const [soa, setSoa] = useState(4);
  const [jitter, setJitter] = useState<JitterKind>('fixed');
  const [nullPct, setNullPct] = useState(0);
  const [hp, setHp] = useState<HP>('128');
  const nCond = contrast === 'a' ? 1 : 2;

  const spec = (x: number): DesignSpec =>
    family === 'block'
      ? { kind: 'block', blockLen: x, restLen, nCond }
      : { kind: 'event', meanSoa: x, minSoa: Math.min(2, x), jitter, nullFrac: nullPct / 100, nCond };

  const score = (sp: DesignSpec) => {
    const seeds = sp.kind === 'event' && (sp.jitter !== 'fixed' || sp.nullFrac > 0 || nCond === 2) ? SEEDS : [1];
    let d = 0;
    let e = 0;
    for (const s of seeds) {
      const r = scoreDesign(makeEvents(sp, DUR, rng(s).rand), nCond, contrast, TR, N, FIR, hpHz(hp));
      d += r.detection / seeds.length;
      e += r.estimation / seeds.length;
    }
    return { d, e };
  };

  const current = family === 'block' ? blockLen : soa;
  const sweep = useMemo(() => {
    const xs = family === 'block' ? [4, 6, 8, 10, 12, 16, 20, 25, 30, 40, 50, 60] : [2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12, 16, 20];
    const r = xs.map((x) => score(spec(x)));
    return { xs, d: r.map((v) => v.d), e: r.map((v) => v.e) };
  }, [family, contrast, restLen, jitter, nullPct, hp]);
  const now = useMemo(() => score(spec(current)), [family, contrast, blockLen, restLen, soa, jitter, nullPct, hp]);

  const preview = useMemo(() => {
    const ev = makeEvents(spec(current), 160, rng(1).rand);
    const n = 320;
    const t = Array.from({ length: n }, (_, i) => i * 0.5);
    const ys = Array.from({ length: nCond }, (_, c) => Array.from(regressor(ev.filter((e) => e.cond === c), 0.5, n)));
    return { ev, t, ys };
  }, [family, contrast, blockLen, restLen, soa, jitter, nullPct]);

  const dMax = Math.max(...sweep.d, now.d, 1e-9);
  const eMax = Math.max(...sweep.e, now.e, 1e-9);
  const colors = ['var(--accent)', 'var(--c-classic)'];
  return (
    <div>
      <LinePlot
        title="The first 160 s of the design"
        x={preview.t}
        series={preview.ys.map((y, c) => ({ y, color: colors[c] }))}
        spans={preview.ev.map((e) => ({ x0: e.onset, x1: e.onset + e.duration, color: colors[e.cond] }))}
        xLabel="Time (s)"
        yLabel="Predicted response"
        height={200}
      />
      {nCond === 2 && (
        <div className="demo-legend">
          <span style={{ ['--sw' as string]: colors[0] }}>condition A</span>
          <span style={{ ['--sw' as string]: colors[1] }}>condition B</span>
        </div>
      )}
      <div className="demo-controls">
        <Segmented label="Design" options={[{ value: 'event', label: 'Event-related' }, { value: 'block', label: 'Blocked' }]} value={family} onChange={setFamily} />
        <Segmented label="Contrast of interest" options={[{ value: 'a', label: 'A vs baseline' }, { value: 'a-b', label: 'A − B' }]} value={contrast} onChange={setContrast} />
        <Segmented label="High-pass filter" options={[{ value: '64', label: '64 s' }, { value: '128', label: '128 s' }, { value: 'none', label: 'none' }]} value={hp} onChange={setHp} />
        {family === 'block' ? (
          <>
            <Slider label="Block length" unit="s" min={4} max={60} step={2} value={blockLen} onChange={setBlockLen} />
            <Slider label={contrast === 'a' ? 'Rest between blocks' : 'Rest between A and B blocks'} unit="s" min={0} max={30} step={2} value={restLen} onChange={setRestLen} />
          </>
        ) : (
          <>
            <Slider label="Mean interval between trial onsets (SOA)" unit="s" min={2} max={20} step={0.5} value={soa} onChange={setSoa} />
            <Segmented label="Jitter" options={[{ value: 'fixed', label: 'None' }, { value: 'uniform', label: 'Uniform' }, { value: 'exponential', label: 'Exponential' }]} value={jitter} onChange={setJitter} />
            <Slider label="Null events" unit="%" min={0} max={75} step={5} value={nullPct} onChange={setNullPct} />
          </>
        )}
      </div>
      <div className="demo-readout">
        <span>
          detection efficiency <b>{fmt(now.d, 2)}</b>
        </span>
        <span>
          estimation efficiency <b>{now.e > 0 ? fmt(now.e, 2) : '0 (not estimable)'}</b>
        </span>
      </div>
      <LinePlot
        title={family === 'block' ? 'Efficiency vs block length (relative to the best value shown)' : 'Efficiency vs mean SOA (relative to the best value shown)'}
        x={sweep.xs}
        series={[
          { y: sweep.d.map((v) => v / dMax), color: 'var(--accent)' },
          { y: sweep.e.map((v) => v / eMax), color: 'var(--c-classic)' },
        ]}
        dots={[
          { x: current, y: now.d / dMax, color: 'var(--accent)' },
          { x: current, y: now.e / eMax, color: 'var(--c-classic)' },
        ]}
        xLabel={family === 'block' ? 'Block length (s)' : 'Mean SOA (s)'}
        yLabel="Relative efficiency"
        yDomain={[0, 1.05]}
        height={220}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>detection (canonical HRF)</span>
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>estimation (FIR, 20 s)</span>
      </div>
      <p className="demo-note">
        An 8-minute run with TR 2 s and 1-s trials; blocks are made of trials every 2 s. Efficiency is 1 / (cᵀ(XᵀX)⁻¹c) with the
        drift terms in the model, averaged over four random sequences when the order or timing is random. Jittered intervals are at
        least 2 s. Values are in arbitrary units: compare designs with each other, not across contrasts. Without jitter, the shape
        is estimable only when the SOA is not a multiple of the TR (5 s with TR 2 s, for example), because the scans then fall
        at different delays after successive trials.
      </p>
    </div>
  );
}
