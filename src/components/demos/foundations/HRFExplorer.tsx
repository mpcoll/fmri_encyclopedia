/** Shape the hemodynamic response: peak, width and undershoot of a difference-of-gammas HRF. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import CodeBlock from '../CodeBlock';
import { GLOVER_HRF, SPM_HRF, hrfCurve, hrfSummary, type HRFParams } from '../../../lib/fmri/hrf';

type Preset = 'spm' | 'glover' | 'custom';

function code(p: HRFParams) {
  return `import numpy as np
from scipy.stats import gamma
from nilearn.glm.first_level import compute_regressor


def my_hrf(t_r, oversampling=50, time_length=32.0, onset=0.0):
    """Difference of two gamma densities, parametrized as nilearn's spm_hrf."""
    dt = t_r / oversampling
    t = np.linspace(0, time_length, int(round(time_length / dt))) - onset
    peak = gamma.pdf(t, ${p.delay} / ${p.dispersion}, scale=${p.dispersion})
    undershoot = gamma.pdf(t, ${p.undershoot} / ${p.uDispersion}, scale=${p.uDispersion})
    hrf = peak - ${p.ratio} * undershoot
    return hrf / hrf.sum()


# Built-in models: hrf_model="spm" or "glover"; any function like my_hrf also works
frame_times = np.arange(0, 60, 2.0)                       # TR = 2 s
events = np.array([[10.0], [1.0], [1.0]])                  # onset, duration, amplitude
regressor, names = compute_regressor(events, my_hrf, frame_times)`;
}

export default function HRFExplorer() {
  const [preset, setPreset] = useState<Preset>('spm');
  const [p, setP] = useState<HRFParams>(SPM_HRF);
  const set = (k: keyof HRFParams) => (v: number) => {
    setPreset('custom');
    setP((old) => ({ ...old, [k]: v }));
  };
  const choose = (v: Preset) => {
    setPreset(v);
    if (v === 'spm') setP(SPM_HRF);
    if (v === 'glover') setP(GLOVER_HRF);
  };

  const t = useMemo(() => Array.from({ length: 321 }, (_, i) => i * 0.1), []);
  const ref = useMemo(() => hrfCurve(t, SPM_HRF), [t]);
  const y = useMemo(() => hrfCurve(t, p), [t, p]);
  const s = hrfSummary(p);

  return (
    <div>
      <LinePlot
        x={t}
        series={[
          { y: ref, color: 'var(--text-muted)', dashed: true },
          { y, color: 'var(--accent)' },
        ]}
        xLabel="Time after a brief event (s)"
        yLabel="Response (peak = 1)"
        yDomain={[-0.45, 1.1]}
        spans={[{ x0: s.halfMax[0], x1: s.halfMax[1] }]}
        vlines={[{ x: s.peakTime, label: `peak ${s.peakTime.toFixed(1)} s` }]}
        dots={[{ x: s.undershootTime, y: -s.undershootDepth }]}
        height={260}
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>this HRF</span>
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>SPM canonical HRF (reference)</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="Start from"
          options={[
            { value: 'spm', label: 'SPM canonical' },
            { value: 'glover', label: 'Glover' },
            { value: 'custom', label: 'Custom' },
          ]}
          value={preset}
          onChange={choose}
        />
      </div>
      <div className="demo-controls">
        <Slider label="Peak delay parameter" unit="s" min={3} max={10} step={0.1} value={p.delay} onChange={set('delay')} format={(v) => v.toFixed(1)} />
        <Slider label="Peak dispersion" unit="s" min={0.5} max={1.6} step={0.05} value={p.dispersion} onChange={set('dispersion')} format={(v) => v.toFixed(2)} />
        <Slider label="Undershoot delay parameter" unit="s" min={8} max={24} step={0.5} value={p.undershoot} onChange={set('undershoot')} format={(v) => v.toFixed(1)} />
        <Slider label="Undershoot ratio" min={0} max={0.6} step={0.01} value={p.ratio} onChange={set('ratio')} format={(v) => v.toFixed(2)} />
      </div>
      <div className="demo-readout">
        <span>
          time to peak <b>{s.peakTime.toFixed(1)} s</b>
        </span>
        <span>
          width (FWHM) <b>{s.fwhm.toFixed(1)} s</b>
        </span>
        <span>
          undershoot <b>{fmt(100 * s.undershootDepth, 2)} %</b> of the peak at <b>{s.undershootTime.toFixed(1)} s</b>
        </span>
      </div>
      <CodeBlock code={code(p)} title="Use this HRF in Nilearn" />
    </div>
  );
}
