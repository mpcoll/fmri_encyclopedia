/** From neural activity to BOLD: the balloon model's flow, volume and deoxyhemoglobin responses. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Slider, fmt } from '../ui';
import { simulateBalloon } from '../../../lib/fmri/balloon';
import { SPM_HRF, predictedResponse } from '../../../lib/fmri/hrf';

const DT = 0.02;
const T = 40;
const ONSET = 2;

export default function BalloonDemo() {
  const [dur, setDur] = useState(2);
  const [efficacy, setEfficacy] = useState(0.3);
  const [tau, setTau] = useState(2);
  const [showHRF, setShowHRF] = useState(true);

  const sim = useMemo(() => {
    const n = Math.round(T / DT);
    const u = new Float64Array(n);
    for (let i = Math.round(ONSET / DT); i < Math.round((ONSET + dur) / DT); i++) u[i] = 1;
    const r = simulateBalloon(u, DT, { efficacy, tau });
    const t = Array.from({ length: n }, (_, i) => i * DT - ONSET);
    const lin = predictedResponse([{ onset: ONSET, duration: dur }], SPM_HRF, DT, n);
    const peakB = Math.max(...r.bold);
    const peakL = Math.max(...lin);
    return { t, r, lin: Array.from(lin, (v) => (v * peakB) / peakL) };
  }, [dur, efficacy, tau]);

  const { t, r } = sim;
  const iPeak = r.bold.indexOf(Math.max(...r.bold));
  let iMin = iPeak;
  for (let i = iPeak; i < r.bold.length; i++) if (r.bold[i] < r.bold[iMin]) iMin = i;
  const fPeak = Math.max(...r.f);
  const qMin = Math.min(...r.q);
  const spans = [{ x0: 0, x1: dur, label: 'stimulus', color: 'var(--c-math)' }];

  return (
    <div>
      <LinePlot
        title="Blood flow, volume and deoxyhemoglobin (1 = rest)"
        x={t}
        series={[
          { y: Array.from(r.f), color: 'var(--c-decide)' },
          { y: Array.from(r.v), color: 'var(--c-choose)' },
          { y: Array.from(r.q), color: 'var(--c-classic)' },
        ]}
        xLabel="Time from stimulus onset (s)"
        yDomain={[0.6, Math.max(1.8, fPeak + 0.05)]}
        spans={spans}
        height={220}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>blood inflow</span>
        <span style={{ ['--sw' as string]: 'var(--c-choose)' }}>venous blood volume</span>
        <span style={{ ['--sw' as string]: 'var(--c-classic)' }}>deoxyhemoglobin content</span>
      </div>
      <LinePlot
        title="BOLD signal"
        x={t}
        series={[
          { y: Array.from(r.bold), color: 'var(--accent)' },
          ...(showHRF ? [{ y: sim.lin, color: 'var(--text-muted)', dashed: true }] : []),
        ]}
        xLabel="Time from stimulus onset (s)"
        yLabel="% signal change"
        spans={spans}
        vlines={[{ x: t[iPeak], label: `peak ${t[iPeak].toFixed(1)} s` }]}
        height={220}
      />
      {showHRF && (
        <div className="demo-legend">
          <span style={{ ['--sw' as string]: 'var(--accent)' }}>balloon model</span>
          <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>canonical HRF convolved with the stimulus (scaled to the same peak)</span>
        </div>
      )}
      <div className="demo-controls">
        <Slider label="Stimulus duration" unit="s" min={0.5} max={20} step={0.5} value={dur} onChange={setDur} />
        <Slider label="Neural efficacy" min={0.1} max={0.6} step={0.05} value={efficacy} onChange={setEfficacy} format={(v) => v.toFixed(2)} />
        <Slider label="Transit time τ" unit="s" min={1} max={3} step={0.1} value={tau} onChange={setTau} format={(v) => v.toFixed(1)} />
      </div>
      <Checkbox label="Compare with the canonical HRF" checked={showHRF} onChange={setShowHRF} />
      <div className="demo-readout">
        <span>
          peak inflow <b>+{fmt(100 * (fPeak - 1), 2)} %</b>
        </span>
        <span>
          deoxyhemoglobin <b>{fmt(100 * (qMin - 1), 2)} %</b>
        </span>
        <span>
          BOLD peak <b>{fmt(r.bold[iPeak], 2)} %</b> at <b>{t[iPeak].toFixed(1)} s</b>
        </span>
        <span>
          undershoot <b>{fmt(r.bold[iMin], 2)} %</b> at <b>{t[iMin].toFixed(1)} s</b>
        </span>
      </div>
    </div>
  );
}
