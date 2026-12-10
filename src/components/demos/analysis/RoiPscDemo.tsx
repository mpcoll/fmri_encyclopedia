/** Percent signal change: the same fitted β gives different "PSC" depending on how the regressor is scaled. */
import { useMemo, useState } from 'react';
import { LinePlot, Slider, fmt } from '../ui';
import { regressor, constant, ols } from '../../../lib/fmri/glm';

const TR = 2;
const N = 150;
const BASE = 800;
const A = 1; // sustained activity that would give a 1 % plateau in a long block

export default function RoiPscDemo() {
  const [dur, setDur] = useState(1);
  const [soa, setSoa] = useState(12);
  const res = useMemo(() => {
    const s = Math.max(soa, dur + 1);
    const events = [];
    for (let t = 10; t < N * TR - 30; t += s) events.push({ onset: t, duration: dur });
    const x = regressor(events, TR, N);
    const iso = Math.max(...regressor([{ onset: 10, duration: dur }], TR, 40));
    const y = Float64Array.from(x, (v) => BASE * (1 + (A / 100) * v));
    const fit = ols([x, constant(N)], y);
    const beta = fit.beta[0];
    const base = fit.beta[1];
    return {
      s,
      x,
      yPct: Array.from(y, (v) => (100 * (v - base)) / base),
      beta,
      naive: (100 * beta) / base,
      byMax: (100 * beta * Math.max(...x)) / base,
      byIso: (100 * beta * iso) / base,
      trueIso: A * iso,
      n: events.length,
    };
  }, [dur, soa]);
  const t = Array.from({ length: N }, (_, i) => i * TR);
  return (
    <div>
      <LinePlot
        x={t}
        xLabel="Time (s)"
        yLabel="Signal change (%)"
        height={200}
        series={[{ y: res.yPct, color: 'var(--accent)' }]}
        title={`Noise-free ROI signal: ${fmt(dur, 2)}-s events every ${fmt(res.s, 2)} s`}
      />
      <div className="demo-controls">
        <Slider label="Event duration" unit="s" min={0.5} max={20} step={0.5} value={dur} onChange={setDur} />
        <Slider label="Time between event onsets" unit="s" min={4} max={40} step={1} value={soa} onChange={setSoa} />
      </div>
      <div className="demo-readout">
        <span>
          fitted β <b>{fmt(res.beta, 3)}</b> (baseline {BASE})
        </span>
        <span>
          true peak change for one isolated event <b>{fmt(res.trueIso, 2)} %</b>
        </span>
        <span>
          100·β / baseline <b>{fmt(res.naive, 2)} %</b>
        </span>
        <span>
          × peak of the whole regressor <b>{fmt(res.byMax, 2)} %</b>
        </span>
        <span>
          × peak of an isolated-event regressor <b>{fmt(res.byIso, 2)} %</b>
        </span>
      </div>
      <p className="demo-note">
        The regressor is built as in Nilearn (events convolved with a unit-sum HRF, so a long block plateaus at 1). The data have no noise,
        so β is exact; only the conversion to percent differs. Scaling by the peak of an isolated event&apos;s regressor gives the response
        to one event, whatever the spacing of the events.
      </p>
    </div>
  );
}
