/** HRF models side by side: detection, amplitude bias and variance, group statistics and latency estimates in simulated groups. */
import { useMemo, useState } from 'react';
import { Slider, fmt } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import { HRF_MODELS, hrfArena } from '../../../lib/fmri/analysis-hrf';

const COLORS: Record<string, string> = {
  canonical: 'var(--c-pitfall)',
  td: 'var(--c-decide)',
  tdBoost: 'var(--c-choose)',
  tdd: 'var(--c-math)',
  fir: 'var(--accent)',
};
const DESC: Record<string, string> = {
  canonical: 'One column; tests its β (t).',
  td: 'Two columns; tests the canonical β only (t).',
  tdBoost: 'Two columns; amplitude combines both βs; detection by F test.',
  tdd: 'Three columns; amplitude = peak of the fitted shape; F test.',
  fir: 'Twelve columns, one per 2-s bin; amplitude = largest bin; F test.',
};

export default function HrfArenaDemo() {
  const [shift, setShift] = useState(0);
  const [width, setWidth] = useState(1);
  const [shiftSd, setShiftSd] = useState(0.5);
  const [amp, setAmp] = useState(0.6);
  const res = useMemo(() => hrfArena({ shift, width, shiftSd, amp }), [shift, width, shiftSd, amp]);
  const maxT = Math.max(4, ...res.map((r) => r.groupT));
  return (
    <div>
      <div className="arena-grid">
        {res.map((r) => {
          const m = HRF_MODELS.find((x) => x.id === r.id)!;
          const c = COLORS[r.id];
          return (
            <div className="arena-card" key={r.id}>
              <h5 style={{ color: c }}>{m.label}</h5>
              <p className="demo-note" style={{ marginTop: 0 }}>{DESC[r.id]}</p>
              <div>
                detected in a single participant (p &lt; 0.001) <b>{Math.round(100 * r.power)} %</b>
              </div>
              <ArenaBar value={r.power} max={1} color={c} />
              <div>
                {amp > 0 ? (
                  <>
                    mean amplitude estimate <b>{Math.round(100 * r.bias)} % of true</b>
                  </>
                ) : (
                  <>
                    mean amplitude estimate <b>{fmt(r.bias, 2)}</b> (true 0)
                  </>
                )}
              </div>
              <ArenaBar value={amp > 0 ? r.bias : r.bias / 0.6} max={1.5} color={c} />
              <div>
                spread of estimates (SD) <b>{amp > 0 ? `${Math.round(100 * r.sd)} %` : fmt(r.sd, 2)}</b>
              </div>
              <div>
                group t on the amplitude (20 participants) <b>{fmt(r.groupT, 2)}</b>
              </div>
              <ArenaBar value={Math.max(0, r.groupT)} max={maxT} color={c} />
              <div>
                groups significant (p &lt; 0.05) <b>{Math.round(100 * r.groupPower)} %</b>
              </div>
              <div>
                time-to-peak error <b>{Number.isFinite(r.ttpError) ? `${fmt(r.ttpError, 2)} s` : 'not estimated'}</b>
              </div>
              <div>
                task columns <b>{r.nTask}</b>
              </div>
            </div>
          );
        })}
      </div>
      <div className="demo-controls">
        <Slider label="Mean latency shift of the true response" unit="s" min={-3} max={3} step={0.5} value={shift} onChange={setShift} />
        <Slider label="Width of the true response" unit="×" min={0.8} max={1.6} step={0.1} value={width} onChange={setWidth} />
        <Slider label="Latency variability between participants (SD)" unit="s" min={0} max={2} step={0.25} value={shiftSd} onChange={setShiftSd} />
        <Slider label="Effect size (peak / noise SD)" min={0} max={1.2} step={0.1} value={amp} onChange={setAmp} />
      </div>
      <p className="demo-note">
        300 simulated participants (15 groups of 20), each with one 8-minute run of about 65 brief events (TR 2 s, SOA 4–10 s), white
        noise, and a true response delayed by the mean shift plus a random participant-specific shift. Amplitudes are relative to the true
        peak response to a single event. The derivative-boosted amplitude follows Calhoun et al. (2004). Group t is a one-sample t test on
        the participants&apos; amplitude estimates, averaged over the 15 groups.
      </p>
    </div>
  );
}
