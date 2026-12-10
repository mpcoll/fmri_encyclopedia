/** T1 recovery and T2/T2* decay for three tissues: how TR and TE set image contrast. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { TISSUES_3T, t1Recovery, type Tissue } from '../../../lib/fmri/mr';
import { brainPhantom, renderPhantom } from '../../../lib/fmri/image';

const N = 128;
const TISSUE_COLORS = { gm: 'var(--accent)', wm: 'var(--c-classic)', csf: 'var(--c-decide)' };
const PRESETS = [
  { id: 't1', label: 'T1-weighted', tr: 500, te: 10, echo: 'gre' as const },
  { id: 'pd', label: 'Proton density', tr: 5000, te: 10, echo: 'gre' as const },
  { id: 't2', label: 'T2-weighted (spin echo)', tr: 5000, te: 100, echo: 'se' as const },
  { id: 'bold', label: 'fMRI (gradient-echo EPI)', tr: 2000, te: 30, echo: 'gre' as const },
];

export default function RelaxationDemo() {
  const [tr, setTr] = useState(2000);
  const [te, setTe] = useState(30);
  const [echo, setEcho] = useState<'gre' | 'se'>('gre');
  const lab = useMemo(() => brainPhantom(N), []);
  const decayT = (t: Tissue) => (echo === 'gre' ? t.t2s : t.t2);

  const tissues = TISSUES_3T;
  const keys = ['gm', 'wm', 'csf'] as const;
  const sig = Object.fromEntries(keys.map((k) => [k, tissues[k].pd * t1Recovery(tr, tissues[k].t1) * Math.exp(-te / decayT(tissues[k]))])) as Record<
    (typeof keys)[number],
    number
  >;

  const rec = useMemo(() => {
    const t = Array.from({ length: 301 }, (_, i) => i * 20);
    return { t, ys: keys.map((k) => t.map((ti) => tissues[k].pd * t1Recovery(ti, tissues[k].t1))) };
  }, []);
  const dec = useMemo(() => {
    const t = Array.from({ length: 201 }, (_, i) => i);
    return { t, ys: keys.map((k) => t.map((ti) => tissues[k].pd * t1Recovery(tr, tissues[k].t1) * Math.exp(-ti / decayT(tissues[k])))) };
  }, [tr, echo]);

  const img = useMemo(() => renderPhantom(lab, sig), [lab, sig.gm, sig.wm, sig.csf]);
  const order = [...keys].sort((a, b) => sig[a] - sig[b]).join('<');
  const weighting =
    order === 'csf<gm<wm' ? 'T1-weighted pattern: CSF dark, white matter brighter than grey matter'
    : order === 'wm<gm<csf' ? (echo === 'gre' ? 'T2*-weighted pattern: CSF bright, grey matter brighter than white matter' : 'T2-weighted pattern: CSF bright, grey matter brighter than white matter')
    : 'Mixed / proton-density-like contrast';
  const gmwm = (sig.gm - sig.wm) / Math.max(sig.gm, sig.wm);

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          title="1. Longitudinal recovery (sets T1 weighting)"
          x={rec.t}
          series={rec.ys.map((y, i) => ({ y, color: TISSUE_COLORS[keys[i]] }))}
          xLabel="Time after excitation (ms)"
          yLabel="Magnetization"
          yDomain={[0, 1.05]}
          vlines={[{ x: tr, label: `TR ${tr} ms` }]}
          width={400}
          height={240}
        />
        <LinePlot
          title={`2. Decay after the next excitation (${echo === 'gre' ? 'T2*' : 'T2'})`}
          x={dec.t}
          series={dec.ys.map((y, i) => ({ y, color: TISSUE_COLORS[keys[i]] }))}
          xLabel="Time after excitation (ms)"
          yLabel="Signal"
          yDomain={[0, 1.05]}
          vlines={[{ x: te, label: `TE ${te} ms` }]}
          width={400}
          height={240}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: TISSUE_COLORS.gm }}>grey matter</span>
        <span style={{ ['--sw' as string]: TISSUE_COLORS.wm }}>white matter</span>
        <span style={{ ['--sw' as string]: TISSUE_COLORS.csf }}>CSF</span>
      </div>
      <div className="demo-row" style={{ alignItems: 'center', marginTop: '0.6rem' }}>
        <ImageView data={img} w={N} h={N} vmin={0} vmax={Math.max(sig.gm, sig.wm, sig.csf)} title="3. Resulting image" ariaLabel="Simulated brain image" />
        <div>
          <div className="demo-sub">Start from a typical protocol</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="demo-button"
                onClick={() => {
                  setTr(p.tr);
                  setTe(p.te);
                  setEcho(p.echo);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="demo-controls" style={{ gridTemplateColumns: '1fr' }}>
            <Slider label="Repetition time (TR)" unit="ms" min={200} max={6000} step={100} value={tr} onChange={setTr} />
            <Slider label="Echo time (TE)" unit="ms" min={5} max={150} step={1} value={te} onChange={setTe} />
            <Segmented
              label="Echo type"
              options={[
                { value: 'gre', label: 'Gradient echo (T2*)' },
                { value: 'se', label: 'Spin echo (T2)' },
              ]}
              value={echo}
              onChange={setEcho}
            />
          </div>
          <div className="demo-readout">
            <span>
              GM <b>{fmt(sig.gm, 2)}</b> · WM <b>{fmt(sig.wm, 2)}</b> · CSF <b>{fmt(sig.csf, 2)}</b>
            </span>
            <span>
              grey–white contrast <b>{(100 * gmwm).toFixed(0)} %</b>
            </span>
          </div>
          <p className="demo-note">{weighting}.</p>
        </div>
      </div>
    </div>
  );
}
