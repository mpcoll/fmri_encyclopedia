/** Functional alignment: hyperalignment estimated from a movie, tested by between-subject classification of categories. */
import { useMemo, useState } from 'react';
import { Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import ArenaBar from '../preproc/ArenaBar';
import { FA_CATS, alignmentSim } from '../../../lib/fmri/analysis-rep';

const V = 40;

export default function AlignmentDemo() {
  const [idio, setIdio] = useState(0.7);
  const [movieT, setMovieT] = useState(200);
  const sim = useMemo(() => alignmentSim({ idio, movieT, voxels: V }), [idio, movieT]);
  const bars = [
    { label: 'Within-subject classification', v: sim.wsc, color: 'var(--text-muted)' },
    { label: 'Between-subject, anatomical alignment', v: sim.bscAnat, color: 'var(--c-pitfall)' },
    { label: 'Between-subject, hyperaligned', v: sim.bscHyper, color: 'var(--accent)' },
  ];
  const vmax = Math.max(...sim.examples.flatMap((e) => [...e.anat, ...e.hyper].map(Math.abs)));

  return (
    <div>
      <div className="demo-row three">
        {sim.examples.map((e, j) => (
          <ImageView key={`a${j}`} data={e.anat} w={8} h={5} colormap="rdbu" vmin={-vmax} vmax={vmax} title={`Participant ${j + 1}, anatomical`} pixelated />
        ))}
      </div>
      <div className="demo-row three">
        {sim.examples.map((e, j) => (
          <ImageView key={`h${j}`} data={e.hyper} w={8} h={5} colormap="rdbu" vmin={-vmax} vmax={vmax} title={`Participant ${j + 1}, hyperaligned`} pixelated />
        ))}
      </div>
      <div style={{ maxWidth: 560 }}>
        {bars.map((b) => (
          <div key={b.label}>
            <div>
              {b.label} <b>{Math.round(100 * b.v)} %</b>
            </div>
            <ArenaBar value={b.v} max={1} color={b.color} />
          </div>
        ))}
        <div className="demo-note" style={{ marginTop: 0 }}>
          chance {Math.round(100 / FA_CATS)} %
        </div>
      </div>
      <div className="demo-controls">
        <Slider label="Idiosyncrasy of functional topography" min={0} max={1} step={0.1} value={idio} onChange={setIdio} />
        <Slider label="Movie time points used for alignment" min={45} max={800} step={5} value={movieT} onChange={setMovieT} />
      </div>
      <div className="demo-readout">
        <span>
          voxelwise ISC on a new movie segment: anatomical <b>{fmt(sim.iscAnat, 2)}</b>
        </span>
        <span>
          hyperaligned <b>{fmt(sim.iscHyper, 2)}</b>
        </span>
        <span>
          hyperalignment gain in between-subject accuracy <b>{Math.round(100 * sim.bscHyper) - Math.round(100 * sim.bscAnat)} points</b>
        </span>
      </div>
      <p className="demo-note">
        Eight simulated participants with 40 voxels each (shown as 8 × 5 grids) share a 12-dimensional representational space; each
        participant&apos;s voxels mix those dimensions differently. With zero idiosyncrasy every participant has the same topography, so
        voxel <i>i</i> means the same thing in everyone; with full idiosyncrasy the mappings are unrelated. Top: the mean pattern for one of
        seven categories in three participants, in their own voxels. Hyperalignment rotates each participant&apos;s voxel space (orthogonal
        Procrustes) to best match a common template built from the movie data; the rotations are then applied to independent category
        data (bottom). Between-subject classification trains a correlation classifier on seven participants and tests the eighth.
      </p>
    </div>
  );
}
