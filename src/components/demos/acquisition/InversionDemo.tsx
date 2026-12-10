/** T1-weighted structural scans: inversion recovery (MPRAGE), choosing TI, and how MP2RAGE removes the receive bias. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider } from '../ui';
import ImageView from '../ImageView';
import { brainPhantom, renderPhantom, LABEL, sliceFractions } from '../../../lib/fmri/image';

const N = 96;
const T1 = {
  '3': { wm: 850, gm: 1400, csf: 4200 },
  '7': { wm: 1200, gm: 2000, csf: 4400 },
} as const;
const PD = { wm: 0.7, gm: 0.8, csf: 1.0 };
const TR_INV = 2300; // MPRAGE inversion-to-inversion time (ms)
const TRAIN = 800; // readout train, centred on TI, treated as saturating
const MP2 = { '3': { tr: 5000, ti1: 700, ti2: 2500 }, '7': { tr: 5000, ti1: 800, ti2: 2700 } } as const;
type T = 'wm' | 'gm' | 'csf';
const TISSUES: T[] = ['wm', 'gm', 'csf'];
const COLORS: Record<T, string> = { wm: 'var(--c-classic)', gm: 'var(--accent)', csf: 'var(--c-decide)' };
const NAMES: Record<T, string> = { wm: 'white matter', gm: 'grey matter', csf: 'CSF' };

/** Longitudinal magnetization (fraction of M0) a time t after the inversion, given the magnetization just before it. */
const mz = (t: number, t1: number, mPre: number) => 1 - (1 + mPre) * Math.exp(-t / t1);

export default function InversionDemo() {
  const [field, setField] = useState<'3' | '7'>('3');
  const [ti, setTi] = useState(900);
  const [bias, setBias] = useState(false);
  const [view, setView] = useState<'mprage' | 'mp2rage'>('mprage');

  const t1 = T1[field];
  // MPRAGE: the readout train leaves little longitudinal magnetization; it recovers until the next inversion.
  const mPre = (t: T) => 1 - Math.exp(-Math.max(0, TR_INV - ti - TRAIN / 2) / t1[t]);
  const mpr = (t: T) => PD[t] * Math.abs(mz(ti, t1[t], mPre(t)));
  // MP2RAGE: two low-flip readouts at TI1 and TI2; UNI = S1·S2 / (S1² + S2²) cancels PD and receive bias.
  const p2 = MP2[field];
  const uni = (t: T) => {
    const pre = 1 - Math.exp(-(p2.tr - p2.ti2) / t1[t]);
    const s1 = mz(p2.ti1, t1[t], pre);
    const s2 = mz(p2.ti2, t1[t], pre);
    return (s1 * s2) / (s1 * s1 + s2 * s2);
  };

  const lab = useMemo(() => brainPhantom(N), []);
  const biasMap = useMemo(
    () =>
      Float64Array.from({ length: N * N }, (_, i) => {
        const x = ((i % N) + 0.5) / N - 0.5;
        const y = (Math.floor(i / N) + 0.5) / N - 0.5;
        return 0.65 + 0.75 * Math.exp(-(x * x + y * y) / (2 * 0.22 * 0.22)) + 0.25 * y;
      }),
    [],
  );
  const img = useMemo(() => {
    const vals = view === 'mprage' ? { wm: mpr('wm'), gm: mpr('gm'), csf: mpr('csf') } : { wm: uni('wm'), gm: uni('gm'), csf: uni('csf') };
    const im = renderPhantom(lab, vals);
    // The receive bias multiplies both MP2RAGE images and cancels in their ratio.
    if (bias && view === 'mprage') return im.map((v, i) => v * biasMap[i]);
    return im;
  }, [lab, view, field, ti, bias, biasMap]);

  const tAxis = Array.from({ length: 121 }, (_, i) => i * 20);
  const series = TISSUES.map((t) => ({ y: tAxis.map((x) => mz(x, t1[t], mPre(t))), color: COLORS[t] }));
  const nullTi = (t: T) => {
    // Find TI where Mz crosses zero, scanning (mPre depends on TI).
    for (let x = 50; x < 2000; x += 5) {
      const pre = 1 - Math.exp(-Math.max(0, TR_INV - x - TRAIN / 2) / t1[t]);
      if (mz(x, t1[t], pre) >= 0) return x;
    }
    return NaN;
  };
  const wmV = view === 'mprage' ? mpr('wm') : uni('wm');
  const gmV = view === 'mprage' ? mpr('gm') : uni('gm');
  const contrast = wmV - gmV;
  // Nearly pure white-matter pixels only, so that the variation reflects the bias field, not partial volume.
  const wmFrac = sliceFractions(N).wm;
  const wmVals: number[] = [];
  lab.forEach((l, i) => {
    if (l === LABEL.wm && wmFrac[i] > 0.9) wmVals.push(img[i]);
  });
  const mean = wmVals.reduce((a, v) => a + v, 0) / wmVals.length;
  // Spread of white matter relative to the grey–white difference: what makes segmentation hard.
  const cv = Math.sqrt(wmVals.reduce((a, v) => a + (v - mean) ** 2, 0) / wmVals.length) / Math.max(1e-9, Math.abs(contrast));

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          width={400}
          height={250}
          x={tAxis}
          xLabel="Time after the inversion pulse (ms)"
          yLabel="Longitudinal magnetization"
          yDomain={[-1, 1]}
          series={[...series, { y: tAxis.map(() => 0), color: 'var(--text-muted)', dashed: true }]}
          vlines={[{ x: ti, label: 'TI', color: 'var(--text)' }]}
          title="Recovery after inversion (MPRAGE)"
        />
        <ImageView
          data={img}
          w={N}
          h={N}
          vmin={view === 'mprage' ? 0 : -0.5}
          vmax={view === 'mprage' ? (bias ? 0.45 : 0.32) : 0.5}
          title={view === 'mprage' ? `MPRAGE, TI ${ti} ms` : `MP2RAGE uniform image (TI ${p2.ti1} and ${p2.ti2} ms)`}
        />
      </div>
      <div className="demo-legend">
        {TISSUES.map((t) => (
          <span key={t} style={{ ['--sw' as string]: COLORS[t] }}>
            {NAMES[t]} (T1 {t1[t]} ms)
          </span>
        ))}
      </div>
      <div className="demo-controls">
        <Segmented
          label="Field strength"
          options={[
            { value: '3', label: '3 T' },
            { value: '7', label: '7 T' },
          ]}
          value={field}
          onChange={setField}
        />
        <Slider label="Inversion time (TI)" unit="ms" min={300} max={1500} step={10} value={ti} onChange={setTi} />
        <Segmented
          label="Sequence"
          options={[
            { value: 'mprage', label: 'MPRAGE' },
            { value: 'mp2rage', label: 'MP2RAGE' },
          ]}
          value={view}
          onChange={setView}
        />
        <Checkbox label="Receive-coil bias (strong at 7 T)" checked={bias} onChange={setBias} />
      </div>
      <div className="demo-readout">
        <span>
          white − grey signal difference <b>{contrast.toFixed(3)}</b>
        </span>
        <span>
          white-matter spread / grey–white difference <b>{Math.round(100 * cv)} %</b>
        </span>
        <span>
          nulled at TI ≈ <b>{nullTi('wm')}</b> (WM), <b>{nullTi('gm')}</b> (GM), <b>{nullTi('csf') || '> 2000'}</b> (CSF) ms
        </span>
      </div>
      <p className="demo-note">
        A simplified model: inversion every {TR_INV} ms, and the {TRAIN}-ms readout train treated as resetting the magnetization, after
        which it recovers until the next inversion. The MPRAGE image is the magnitude at TI; MP2RAGE combines two signed images so that
        proton density and receive bias cancel. Real sequences differ in their details. The
        signal difference is in units of M0 for MPRAGE and on the [−0.5, 0.5] scale of the uniform image for MP2RAGE. The spread is the standard deviation across nearly pure white-matter pixels divided by the white − grey difference: the larger it is, the harder it is to separate the tissues.
      </p>
    </div>
  );
}
