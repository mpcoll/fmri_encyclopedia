/** fMRI adaptation: a voxel of tuned neurons adapted by S1; its release from adaptation as S2 differs, under different adaptation mechanisms. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { adaptedResponse, populationProfile, type AdaptModel } from '../../../lib/fmri/analysis-hrf';

const DELTAS = Array.from({ length: 91 }, (_, i) => i);

export default function AdaptationDemo() {
  const [tuning, setTuning] = useState(30);
  const [model, setModel] = useState<AdaptModel>('fatigue');
  const [strength, setStrength] = useState(0.6);
  const [invariant, setInvariant] = useState(0);
  const [delta, setDelta] = useState(30);
  const o = { tuning, strength, model, invariant };
  const curve = useMemo(() => DELTAS.map((d) => adaptedResponse(d, o)), [tuning, strength, model, invariant]);
  const tuningCurve = DELTAS.map((d) => Math.exp(-(d * d) / (2 * tuning * tuning)));
  const r0 = curve[0];
  const rMax = adaptedResponse(180, o);
  // Release from adaptation, scaled 0 (identical stimuli) to 1 (the response to a very different S2).
  const release = curve.map((v) => (v - r0) / (rMax - r0 || 1));
  const halfIdx = release.findIndex((v) => v >= 0.5);
  const halfRelease = halfIdx < 0 ? NaN : halfIdx;
  const neuronHalf = tuning * Math.sqrt(2 * Math.log(2));
  const prof = useMemo(() => populationProfile(delta, { tuning, strength, model }), [delta, tuning, strength, model]);

  return (
    <div>
      <div className="demo-row">
        <LinePlot
          x={DELTAS}
          xLabel="Difference between S1 and S2 (degrees)"
          yLabel="Relative value"
          height={230}
          yDomain={[0, 1.05]}
          series={[
            { y: curve, color: 'var(--accent)' },
            { y: release, color: 'var(--c-decide)', dashed: true },
            { y: tuningCurve, color: 'var(--text-muted)', dashed: true },
          ]}
          vlines={[{ x: delta }]}
          title="Voxel response to S2 after adaptation to S1"
        />
        <LinePlot
          x={prof.prefs}
          xLabel="Preferred feature of the neurons (degrees; S1 at 0)"
          yLabel="Response to S2"
          height={230}
          yDomain={[0, 1.05]}
          series={[
            { y: prof.before, color: 'var(--text-muted)', dashed: true },
            { y: prof.after, color: 'var(--accent)' },
          ]}
          vlines={[{ x: 0, label: 'S1' }, { x: delta, label: 'S2', color: 'var(--c-pitfall)' }]}
          title={`Neurons responding to S2 at ${delta}°`}
        />
      </div>
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>adapted response (relative to unadapted)</span>
        <span style={{ ['--sw' as string]: 'var(--c-decide)' }}>release from adaptation (0 = repeat, 1 = very different S2)</span>
        <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>single-neuron tuning curve / unadapted response</span>
      </div>
      <div className="demo-controls">
        <Segmented
          label="Adaptation mechanism"
          options={[
            { value: 'fatigue', label: 'Fatigue (response-proportional)' },
            { value: 'specific', label: 'Stimulus-specific' },
          ]}
          value={model}
          onChange={setModel}
        />
        <Slider label="Neuronal tuning width (SD)" unit="°" min={10} max={60} step={5} value={tuning} onChange={setTuning} />
        <Slider label="Adaptation strength" min={0.2} max={0.9} step={0.1} value={strength} onChange={setStrength} />
        <Slider label="Share of invariant neurons" unit="%" min={0} max={60} step={10} value={Math.round(invariant * 100)} onChange={(v) => setInvariant(v / 100)} />
        <Slider label="S2 shown in the right plot" unit="°" min={0} max={90} step={5} value={delta} onChange={setDelta} />
      </div>
      <div className="demo-readout">
        <span>
          response to a repeat <b>{Math.round(100 * r0)} %</b>
        </span>
        <span>
          response to a very different S2 <b>{Math.round(100 * rMax)} %</b>
        </span>
        <span>
          half release at <b>{Number.isFinite(halfRelease) ? `${halfRelease}°` : 'never'}</b>
        </span>
        <span>
          single-neuron half-width <b>{fmt(neuronHalf, 2)}°</b>
        </span>
        <span>
          ratio <b>{Number.isFinite(halfRelease) ? fmt(halfRelease / neuronHalf, 2) : '—'}</b>
        </span>
      </div>
      <p className="demo-note">
        A voxel contains neurons with Gaussian tuning to one stimulus feature (for example viewpoint) and preferences spread evenly. Fatigue:
        each neuron&apos;s gain falls in proportion to how strongly S1 drove it. Stimulus-specific: the gain loss also requires S2 to resemble
        S1 (a Gaussian of half the tuning width), as single-cell recordings in macaque inferior temporal cortex suggest. Invariant neurons
        respond equally to every stimulus. Half release is where the response has recovered half of the way from the repeat level to the level for a very different S2.
      </p>
    </div>
  );
}
