/**
 * Animated spins: what T1, T2, T2*, TR and TE mean.
 * A 90° pulse tips the magnetization over, the spins fan out (T2*) or are refocused by a
 * 180° pulse (spin echo, T2), the signal is read at TE, and the magnetization regrows (T1)
 * until the next pulse at TR. Playback is slowed down around the pulses and the readout.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { TISSUES_3T, type Tissue } from '../../../lib/fmri/mr';
import { mxyWithinTR, mzBeforePulse, mzWithinTR, signalAtTE, spinPhases, stateAt, type EchoType, type SequenceParams } from '../../../lib/fmri/spins';

type Key = 'gm' | 'wm' | 'csf';
const KEYS: Key[] = ['gm', 'wm', 'csf'];
const COLORS: Record<Key, string> = { gm: 'var(--accent)', wm: 'var(--c-classic)', csf: 'var(--c-decide)' };
const N_TR = 3;
const PRE = 150; // ms of rest shown before the first pulse
const TIP = 3; // ms over which the 90° pulse is drawn
const FLIP = 3; // ms over which the 180° pulse is drawn
const N_SPINS = 12;
const RATE = 25; // ms of sequence time per second of playback around the pulses and readout

/* ---------- Playback clock: slow around pulses and readout, fast during T1 recovery ---------- */

interface Segment { t0: number; t1: number; s0: number; s1: number }

function zoomEnd(p: SequenceParams) {
  return Math.min(p.tr * 0.6, Math.max(80, 2 * p.te + 20));
}

function buildClock(p: SequenceParams): Segment[] {
  const pieces: [number, number, number][] = [[-PRE, 0, 1.0]];
  const z = zoomEnd(p);
  for (let k = 0; k < N_TR; k++) {
    const b = k * p.tr;
    // [t0, t1, seconds]; t0 === t1 is a pause.
    const pts: [number, number, number][] = [[0, TIP, 0.8], [TIP, TIP, 1.2]];
    if (p.echo === 'se') {
      pts.push([TIP, p.te / 2, (p.te / 2 - TIP) / RATE]);
      pts.push([p.te / 2, p.te / 2 + FLIP, 0.8], [p.te / 2 + FLIP, p.te / 2 + FLIP, 1.0]);
      pts.push([p.te / 2 + FLIP, p.te, (p.te / 2 - FLIP) / RATE]);
    } else {
      pts.push([TIP, p.te, (p.te - TIP) / RATE]);
    }
    pts.push([p.te, p.te, 2.5], [p.te, z, (z - p.te) / RATE]);
    pts.push([z, p.tr, Math.max(1.5, (p.tr - z) / 2000)]);
    for (const [a, c, d] of pts) pieces.push([b + a, b + c, d]);
  }
  let s = 0;
  return pieces.map(([t0, t1, d]) => {
    const seg = { t0, t1, s0: s, s1: s + d };
    s += d;
    return seg;
  });
}

function tOf(clock: Segment[], s: number) {
  const g = clock.find((c) => s <= c.s1) ?? clock[clock.length - 1];
  return g.t0 + ((Math.min(s, g.s1) - g.s0) / (g.s1 - g.s0)) * (g.t1 - g.t0);
}

function sOf(clock: Segment[], t: number) {
  const g = clock.find((c) => t <= c.t1 && c.t1 > c.t0) ?? clock[clock.length - 1];
  return g.s0 + ((Math.min(t, g.t1) - g.t0) / (g.t1 - g.t0)) * (g.s1 - g.s0);
}

/* ---------- Drawing helpers ---------- */

function Arrow(props: { x1: number; y1: number; x2: number; y2: number; color: string; width?: number; opacity?: number; dashed?: boolean }) {
  const { x1, y1, x2, y2, color, width = 2, opacity = 1, dashed } = props;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 0.5) return null;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const h = Math.min(4 + 2.2 * width, len * 0.6);
  const bx = x2 - ux * h;
  const by = y2 - uy * h;
  const w = h * 0.5;
  return (
    <g opacity={opacity}>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={width} strokeDasharray={dashed ? '4 3' : undefined} />
      <polygon points={`${x2},${y2} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`} fill={color} />
    </g>
  );
}

interface Display {
  /** Longitudinal and transverse components drawn in the side view. */
  mz: number;
  mxy: number;
  /** Spins drawn in the top view: unit directions (x, y) and a common length. */
  spins: [number, number][];
  spinLen: number;
}

function displayState(tissue: Tissue, p: SequenceParams, t: number): Display {
  const st = stateAt(tissue, p, t);
  if (st.k < 0) return { mz: tissue.pd, mxy: 0, spins: [], spinLen: 0 };
  const tau = st.tau;
  if (tau < TIP) {
    // The 90° pulse: the vector rotates from B0 into the transverse plane.
    const th = (Math.PI / 2) * (tau / TIP);
    const m = st.tipped;
    return { mz: m * Math.cos(th), mxy: m * Math.sin(th), spins: Array.from({ length: N_SPINS }, () => [1, 0]), spinLen: m * Math.sin(th) };
  }
  const spinLen = st.tipped * Math.exp(-tau / tissue.t2);
  if (p.echo === 'se' && tau >= p.te / 2 && tau < p.te / 2 + FLIP) {
    // The 180° pulse flips the fan over (y → −y) and inverts the longitudinal magnetization.
    const f = Math.cos((Math.PI * (tau - p.te / 2)) / FLIP);
    const pre = spinPhases(tissue, p, p.te / 2 - 1e-9, N_SPINS);
    const mzPre = mzWithinTR(tissue, p, p.te / 2 - 1e-9);
    return {
      mz: mzPre * f,
      mxy: mxyWithinTR(tissue, p, st.tipped, p.te / 2),
      spins: pre.map((ph) => [Math.cos(ph), Math.sin(ph) * f]),
      spinLen,
    };
  }
  const ph = spinPhases(tissue, p, tau, N_SPINS);
  return { mz: st.mz, mxy: st.mxy, spins: ph.map((x) => [Math.cos(x), Math.sin(x)]), spinLen };
}

/* ---------- Narration ---------- */

function narration(tissue: Tissue, p: SequenceParams, t: number): { step: string; text: string } {
  const st = stateAt(tissue, p, t);
  const name = tissue.name.toLowerCase();
  if (st.k < 0)
    return {
      step: 'At rest',
      text: 'The protons behave like tiny magnets. In the scanner they line up slightly more with the main field B0 than against it, giving a net magnetization along B0 (the vertical arrow). It does not rotate in the transverse plane, so the receive coil picks up nothing. Press Play.',
    };
  const tau = st.tau;
  const z = zoomEnd(p);
  if (tau < TIP) {
    if (st.k === 0)
      return { step: '90° pulse', text: 'A radio-frequency pulse tips the magnetization into the transverse plane. There it rotates at the Larmor frequency and induces a current in the receive coil: the MR signal.' };
    return {
      step: `90° pulse, one TR later`,
      text: `Only the magnetization that has regrown along B0 since the last pulse can be tipped over: ${Math.round((100 * st.tipped) / tissue.pd)} % of the maximum for ${name}. The first excitation, from rest, was stronger, which is why the first few volumes of a run are discarded. This is how TR sets T1 weighting.`,
    };
  }
  if (p.echo === 'se' && tau >= p.te / 2 && tau < p.te / 2 + FLIP)
    return { step: '180° refocusing pulse (spin echo)', text: 'A second pulse flips the fan of spins over, like runners on a track turning around: the fastest spins, which were ahead, are now furthest behind.' };
  if (tau < p.te) {
    if (p.echo === 'se' && tau >= p.te / 2)
      return {
        step: 'Refocusing',
        text: `The fast spins catch up with the slow ones, so the fan closes and the net arrow grows back. At TE the spins line up again. What cannot be recovered is the loss from T2 (about ${tissue.t2} ms for ${name}): random interactions between neighbouring spins that no pulse can undo.`,
      };
    return {
      step: p.echo === 'se' ? 'Dephasing' : 'Dephasing (T2*)',
      text: `Each spin sits in a slightly different magnetic field, so the spins rotate at slightly different speeds and fan out. Their contributions cancel, and the net arrow, which is the signal, shrinks. For ${name}, T2* ≈ ${tissue.t2s} ms.${p.echo === 'se' ? ' In a spin echo, the part of this fanning caused by static field differences will be undone.' : ''}`,
    };
  }
  if (tau < p.te + Math.max(8, 0.15 * z)) {
    const val = st.k >= 0 ? mxyWithinTR(tissue, p, st.tipped, p.te) : 0;
    return {
      step: `Echo time: TE = ${p.te} ms`,
      text: `The scanner records the signal now. Its strength is the length of the net arrow at TE: ${fmt(val, 2)} of the maximum. The longer the TE, the more time the signal has to fade, so tissues with a short ${p.echo === 'se' ? 'T2' : 'T2*'} lose more. This is ${p.echo === 'se' ? 'T2' : 'T2*'} weighting.`,
    };
  }
  if (tau < z)
    return { step: 'After the readout', text: 'The transverse signal keeps fading; it is no longer used. Watch the vertical arrow in the side view: the magnetization is starting to grow back along B0.' };
  const rec = mzWithinTR(tissue, p, p.tr) / tissue.pd;
  return {
    step: 'Regrowth (T1)',
    text: `The magnetization grows back along B0 with time constant T1 ≈ ${tissue.t1} ms for ${name}. By the next pulse, at TR = ${p.tr} ms, it will have recovered ${Math.round(100 * rec)} %. Tissues with a long T1, such as CSF, recover less with a short TR.`,
  };
}

/** Rounded for display, without −0 or tiny exponents. */
const show = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2));

/* ---------- Component ---------- */

export default function SpinDemo() {
  const [key, setKey] = useState<Key>('gm');
  const [echo, setEcho] = useState<EchoType>('gre');
  const [tr, setTr] = useState(2000);
  const [te, setTe] = useState(30);
  const [s, setS] = useState(0); // playback position (s); sequence time is derived from it
  const [playing, setPlaying] = useState(false);

  const p: SequenceParams = useMemo(() => ({ tr, te, echo }), [tr, te, echo]);
  const tissue = TISSUES_3T[key];
  const clock = useMemo(() => buildClock(p), [p]);
  const total = clock[clock.length - 1].s1;
  const tEnd = N_TR * tr;
  const t = Math.min(tOf(clock, s), tEnd - 1e-6);
  const atEnd = s >= total - 1e-6;

  // When the sequence changes, stay at the same sequence time.
  const prev = useRef({ clock, t });
  useEffect(() => {
    if (prev.current.clock !== clock) setS(sOf(clock, Math.min(prev.current.t, tEnd - 1e-6)));
    prev.current = { clock, t };
  });

  // Playback: advance the position in real time.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setS((v) => Math.min(total, v + dt));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);
  useEffect(() => {
    if (atEnd && playing) setPlaying(false);
  }, [atEnd, playing]);

  const st = stateAt(tissue, p, t);
  const disp = displayState(tissue, p, t);
  const story = narration(tissue, p, t);
  const kNow = Math.max(0, st.k);
  const z = zoomEnd(p);

  // Plot 1: transverse magnetization after the latest pulse.
  const zoom = useMemo(() => {
    const tau = Array.from({ length: 241 }, (_, i) => (i * z) / 240);
    const ys = KEYS.map((k) => {
      const m = mzBeforePulse(TISSUES_3T[k], p, kNow);
      return tau.map((x) => mxyWithinTR(TISSUES_3T[k], p, m, x));
    });
    return { tau, ys };
  }, [p, kNow, z]);
  const tippedSel = mzBeforePulse(tissue, p, kNow);
  const t2env = zoom.tau.map((x) => tippedSel * Math.exp(-x / tissue.t2));

  // Plot 2: longitudinal magnetization over the whole sequence.
  const full = useMemo(() => {
    const xs: number[] = [];
    for (let i = 0; i <= 600; i++) xs.push(-PRE + ((tEnd + PRE) * i) / 600);
    for (let k = 0; k < N_TR; k++) xs.push(k * tr - 1e-6, k * tr);
    if (echo === 'se') for (let k = 0; k < N_TR; k++) xs.push(k * tr + te / 2 - 1e-6, k * tr + te / 2);
    xs.sort((a, b) => a - b);
    return { xs, ys: KEYS.map((k) => xs.map((x) => stateAt(TISSUES_3T[k], p, Math.min(x, tEnd - 1e-6)).mz)) };
  }, [p, tEnd, tr, te, echo]);

  const sig = (k: Key, n: number) => signalAtTE(TISSUES_3T[k], p, n);

  // Geometry of the two vector views.
  const R = 92;
  const C = 120;
  const sideV = { x: disp.mxy * R, y: -disp.mz * R };

  return (
    <div>
      <div className="spin-story" aria-live="polite">
        <b>{story.step}.</b> {story.text}
      </div>

      <div className="demo-row">
        <svg className="demo-plot" viewBox="0 0 300 250" role="img" aria-label="Magnetization seen from the side">
          <text x={0} y={13} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>Side view</text>
          <g transform="translate(30 0)">
          <line x1={C} y1={C + R + 14} x2={C} y2={C - R - 6} className="axis" />
          <line x1={C - R - 10} y1={C + 14} x2={C + R + 10} y2={C + 14} className="grid" />
          <text x={C + 5} y={C - R - 2 + 14} className="tick">B0 (longitudinal)</text>
          <text x={C + R + 8} y={C + 28} className="tick" textAnchor="end">transverse</text>
          <line x1={C - 8} x2={C + 8} y1={C + 14 - tissue.pd * R} y2={C + 14 - tissue.pd * R} stroke="var(--text-muted)" />
          <text x={C - 11} y={C + 18 - tissue.pd * R} className="tick" textAnchor="end">at rest</text>
          <g transform={`translate(${C} ${C + 14})`}>
            <Arrow x1={0} y1={0} x2={0} y2={sideV.y} color="var(--text-muted)" width={1.2} dashed />
            <Arrow x1={0} y1={0} x2={sideV.x} y2={0} color="var(--text-muted)" width={1.2} dashed />
            <Arrow x1={0} y1={0} x2={sideV.x} y2={sideV.y} color={COLORS[key]} width={3} />
          </g>
          </g>
          <text x={150} y={244} className="tick" textAnchor="middle">longitudinal {show(disp.mz)} · transverse {show(disp.mxy)}</text>
        </svg>

        <svg className="demo-plot" viewBox="0 0 300 250" role="img" aria-label="Spins in the transverse plane, seen from above">
          <text x={0} y={13} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>Transverse plane, seen from above</text>
          <g transform="translate(30 0)">
          <circle cx={C} cy={C + 10} r={R} fill="none" className="grid" />
          <line x1={C - R} x2={C + R} y1={C + 10} y2={C + 10} className="grid" />
          <line x1={C} x2={C} y1={C + 10 - R} y2={C + 10 + R} className="grid" />
          <g transform={`translate(${C} ${C + 10})`}>
            {disp.spins.map(([x, y], i) => (
              <Arrow key={i} x1={0} y1={0} x2={x * disp.spinLen * R} y2={-y * disp.spinLen * R} color={COLORS[key]} width={1} opacity={0.45} />
            ))}
            <Arrow x1={0} y1={0} x2={disp.mxy * R} y2={0} color="var(--text)" width={3} />
          </g>
          </g>
          <text x={150} y={244} className="tick" textAnchor="middle">thin: groups of spins · thick: their sum, the signal</text>
        </svg>
      </div>

      <div className="demo-controls">
        <div className="spin-buttons">
          <button type="button" className="demo-button" onClick={() => { if (atEnd) setS(0); setPlaying(!playing); }}>
            {playing ? 'Pause' : atEnd ? 'Replay' : 'Play'}
          </button>
          <button type="button" className="demo-button" onClick={() => { setPlaying(false); setS(0); }}>Restart</button>
        </div>
        <Slider
          label="Time since the first pulse"
          min={0}
          max={total}
          step={total / 1000}
          value={s}
          onChange={(v) => { setPlaying(false); setS(v); }}
          format={() => `${Math.round(t)} ms`}
        />
      </div>

      <div className="demo-row">
        <LinePlot
          title="Transverse magnetization (the signal) after the latest pulse"
          x={zoom.tau}
          series={[
            ...zoom.ys.map((y, i) => ({ y, color: COLORS[KEYS[i]] })),
            { y: t2env, color: COLORS[key], dashed: true },
          ]}
          xLabel="Time since the latest pulse (ms)"
          yLabel="Signal"
          yDomain={[0, 1.05]}
          vlines={[
            ...(echo === 'se' ? [{ x: te / 2, label: '180°' }] : []),
            { x: te, label: 'TE' },
            ...(st.k >= 0 && st.tau <= z ? [{ x: st.tau, color: 'var(--accent)' }] : []),
          ]}
          dots={KEYS.map((k) => ({ x: te, y: sig(k, kNow), color: COLORS[k] }))}
          width={400}
          height={230}
        />
        <LinePlot
          title="Longitudinal magnetization (along B0)"
          x={full.xs}
          series={full.ys.map((y, i) => ({ y, color: COLORS[KEYS[i]] }))}
          xLabel="Time (ms)"
          yLabel="Magnetization"
          yDomain={[echo === 'se' ? -0.2 : 0, 1.05]}
          vlines={[
            ...Array.from({ length: N_TR }, (_, k) => ({ x: k * tr, label: k === 0 ? '90°' : k === 1 ? 'TR' : '2 TR' })),
            { x: Math.min(t, tEnd), color: 'var(--accent)' },
          ]}
          width={400}
          height={230}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: COLORS.gm }}>grey matter</span>
        <span style={{ ['--sw' as string]: COLORS.wm }}>white matter</span>
        <span style={{ ['--sw' as string]: COLORS.csf }}>CSF</span>
        <span>dashed: T2 decay of the selected tissue (what a spin echo can recover)</span>
      </div>

      <div className="demo-controls">
        <Segmented
          label="Tissue shown in the vector views"
          options={KEYS.map((k) => ({ value: k, label: TISSUES_3T[k].name }))}
          value={key}
          onChange={setKey}
        />
        <Segmented
          label="Echo type"
          options={[
            { value: 'gre', label: 'Gradient echo (T2*)' },
            { value: 'se', label: 'Spin echo (T2)' },
          ]}
          value={echo}
          onChange={setEcho}
        />
        <Slider label="Repetition time (TR)" unit="ms" min={500} max={5000} step={100} value={tr} onChange={setTr} />
        <Slider label="Echo time (TE)" unit="ms" min={10} max={150} step={5} value={te} onChange={setTe} />
      </div>
      <div className="demo-readout">
        <span>
          signal at TE, after the first pulse: GM <b>{fmt(sig('gm', 0), 2)}</b> · WM <b>{fmt(sig('wm', 0), 2)}</b> · CSF <b>{fmt(sig('csf', 0), 2)}</b>
        </span>
        <span>
          after later pulses: GM <b>{fmt(sig('gm', 2), 2)}</b> · WM <b>{fmt(sig('wm', 2), 2)}</b> · CSF <b>{fmt(sig('csf', 2), 2)}</b>
        </span>
      </div>
      <p className="demo-note">
        Seen in a frame that rotates with the spins at the Larmor frequency (about 128 MHz at 3 T), so only the differences between
        spins show. Approximate 3 T relaxation times; pulses are drawn slowly but are treated as instantaneous, and any signal left at the
        end of a TR is assumed to be destroyed (spoiled) before the next pulse.
      </p>
    </div>
  );
}
