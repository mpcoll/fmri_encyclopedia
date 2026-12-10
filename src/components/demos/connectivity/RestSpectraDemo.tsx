/**
 * Spontaneous fluctuations in a real scan: power spectra of grey matter, white matter and CSF in one axial
 * slice of three ds000228 runs, as preprocessed or after confound regression, with the tissue-mean signals.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented } from '../ui';
import { REST_RUN_OPTIONS, RestLoading, useRestRun, fixed } from './RestParts';
import { ALFF_BAND, cleanSlice, shareBelow, tissueSpectrum, type SliceModel } from '../../../lib/fmri/conn-rest';
import { mean } from '../../../lib/fmri/preproc';
import type { RunId } from '../../../lib/fmri/realruns';

const TISSUES = [
  { t: 1, label: 'grey matter', color: 'var(--accent)' },
  { t: 2, label: 'white matter', color: 'var(--c-math)' },
  { t: 3, label: 'CSF', color: 'var(--c-pitfall)' },
];
const MODELS: { value: SliceModel; label: string }[] = [
  { value: 'none', label: 'As preprocessed' },
  { value: '24P+2P', label: '24 motion + WM/CSF regressed' },
];
const smooth3 = (a: number[]) => a.map((v, i) => (i === 0 ? v : (a[Math.max(1, i - 1)] + v + a[Math.min(a.length - 1, i + 1)]) / 3));

export default function RestSpectraDemo() {
  const [id, setId] = useState<RunId>('adult-low');
  const [model, setModel] = useState<SliceModel>('none');
  const { run, error } = useRestRun(id);

  const res = useMemo(() => {
    if (!run) return null;
    const s = cleanSlice(run, model);
    const spectra = TISSUES.map(({ t }) => tissueSpectrum(run, s, t, true));
    // Tissue-mean signals in percent of their mean.
    const signals = TISSUES.map(({ t }) => {
      const idx = run.tissue.flatMap((x, v) => (x === t ? [v] : []));
      const m = Array.from({ length: run.nVol }, (_, k) => mean(idx.map((v) => s[v][k])));
      const mu = mean(m);
      return m.map((v) => (100 * (v - mu)) / mu);
    });
    const counts = TISSUES.map(({ t }) => run.tissue.filter((x) => x === t).length);
    const shown = spectra.map((sp) => smooth3(sp.a).map((v) => 100 * v));
    return { spectra, signals, counts, shown };
  }, [run, model]);

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Participant" options={REST_RUN_OPTIONS} value={id} onChange={setId} />
        <Segmented label="Signal" options={MODELS} value={model} onChange={setModel} />
      </div>
      {!run || !res ? (
        <RestLoading error={error} />
      ) : (
        <>
          <div className="demo-row">
            <LinePlot
              x={res.spectra[0].f}
              series={res.shown.map((y, i) => ({ y, color: TISSUES[i].color }))}
              spans={[{ x0: ALFF_BAND[0], x1: ALFF_BAND[1], label: '0.01–0.08 Hz' }]}
              xDomain={[0, 0.25]}
              yDomain={[0, 6]}
              width={400}
              height={240}
              xLabel="Frequency (Hz)"
              yLabel="% of power"
              title="Power spectrum by tissue (mean over voxels)"
            />
            <LinePlot
              x={Array.from({ length: run.nVol }, (_, k) => k * run.tr)}
              series={res.signals.map((y, i) => ({
                y,
                color: TISSUES[i].color,
              }))}
              yDomain={[-1.5, 1.5]}
              width={400}
              height={240}
              xLabel="Time (s)"
              yLabel="% signal change"
              title="Tissue-mean signals in this slice"
            />
          </div>
          <div className="demo-legend">
            {TISSUES.map((t, i) => (
              <span key={t.t} style={{ ['--sw' as string]: t.color }}>
                {t.label} ({res.counts[i]} voxels)
              </span>
            ))}
          </div>
          <div className="demo-readout">
            <span>
              power below 0.1 Hz: GM <b>{Math.round(100 * shareBelow(res.spectra[0], 0.1))} %</b> · WM{' '}
              <b>{Math.round(100 * shareBelow(res.spectra[1], 0.1))} %</b> · CSF{' '}
              <b>{Math.round(100 * shareBelow(res.spectra[2], 0.1))} %</b>
            </span>
            <span>
              (a flat, white-noise spectrum would put{' '}
              {fixed(shareBelow({ f: res.spectra[0].f, a: res.spectra[0].f.map(() => 1) }, 0.1) * 100, 0)} % there)
            </span>
          </div>
          <p className="demo-note">
            Real data: one axial slice (z = +11.5 mm, 4-mm voxels) of fMRIPrep-preprocessed runs from OpenNeuro ds000228, 168 volumes at TR
            = 2 s (5.6 min), so frequencies run up to 0.25 Hz in steps of 0.003 Hz. Spectra are averaged over the voxels of each tissue,
            normalized to sum to 100 % and lightly smoothed for display; the lowest frequencies (mostly slow drift) can run off the top of
            the plot. These participants watched a short animated film rather than resting, so part of the slow fluctuation is driven by the
            film.
          </p>
        </>
      )}
    </div>
  );
}
