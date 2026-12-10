/** Spatial normalization: twelve participants' brains brought into template space with no, affine or nonlinear registration; grey-matter overlap and the overlap of a functional area. */
import { useMemo, useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { LABEL, gaussianBlur, seededRandom } from '../../../lib/fmri/image';
import { TEMPLATE, randomSubjects, subjectLabel, templateToSubject, type Normalization } from '../../../lib/fmri/anat';

const N = 80;
const K = 12;
const SUBJECTS = randomSubjects(K, seededRandom(21));
const coord = (i: number) => [((i % N) + 0.5) / N * 2 - 1, 1 - (Math.floor(i / N) + 0.5) / N * 2] as const;

export default function NormalizationDemo() {
  const [method, setMethod] = useState<Normalization>('nonlinear');
  const [fold, setFold] = useState(0.6);
  const [smooth, setSmooth] = useState(0);

  const template = useMemo(() => {
    const lab = new Uint8Array(N * N);
    const img = new Float64Array(N * N);
    const area = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const [x, y] = coord(i);
      const r = subjectLabel(x, y, TEMPLATE);
      lab[i] = r.label;
      area[i] = r.area ? 1 : 0;
      img[i] = r.label === LABEL.wm ? 0.85 : r.label === LABEL.gm ? 0.55 : r.label === LABEL.csf ? 0.25 : 0;
    }
    return { lab, img, area };
  }, []);

  const res = useMemo(() => {
    const gm = new Float64Array(N * N);
    const area = new Float64Array(N * N);
    let dice = 0;
    for (const p of SUBJECTS) {
      let inter = 0;
      let a = 0;
      let b = 0;
      const subjArea = new Float64Array(N * N);
      for (let i = 0; i < N * N; i++) {
        const [x, y] = coord(i);
        const [xs, ys] = templateToSubject(x, y, p, method, fold);
        const r = subjectLabel(xs, ys, p);
        const isGm = r.label === LABEL.gm ? 1 : 0;
        gm[i] += isGm / K;
        subjArea[i] = r.area ? 1 : 0;
        const tg = template.lab[i] === LABEL.gm ? 1 : 0;
        inter += isGm * tg;
        a += isGm;
        b += tg;
      }
      dice += (2 * inter) / (a + b) / K;
      // Smoothing each participant's map (FWHM in mm, 170 mm field of view) before averaging.
      const sig = smooth / 2.355 / (170 / N);
      const sm = gaussianBlur(subjArea, N, N, sig);
      const peak = sig > 0 ? gaussianBlur(Float64Array.from(template.area), N, N, sig).reduce((m, v) => Math.max(m, v), 0) : 1;
      for (let i = 0; i < N * N; i++) area[i] += sm[i] / peak / K;
    }
    return { gm, area, dice };
  }, [method, fold, smooth, template]);

  const peak = res.area.reduce((m, v) => Math.max(m, v), 0);
  let atPeakTemplate = 0;
  let nT = 0;
  template.area.forEach((v, i) => {
    if (v) {
      atPeakTemplate += res.area[i];
      nT++;
    }
  });

  return (
    <div>
      <div className="demo-row three">
        <ImageView data={template.img} w={N} h={N} vmin={0} vmax={1} title="Template" />
        <ImageView data={res.gm} w={N} h={N} vmin={0} vmax={1} colorbarLabel="fraction" title="Grey matter, 12 participants" />
        <ImageView data={res.area} w={N} h={N} colormap="hot" vmin={0} vmax={1} colorbarLabel="overlap" title="Functional area overlap" />
      </div>
      <div className="demo-controls">
        <Segmented
          label="Registration to the template"
          options={[
            { value: 'none', label: 'None (centred)' },
            { value: 'affine', label: 'Affine' },
            { value: 'nonlinear', label: 'Nonlinear' },
          ]}
          value={method}
          onChange={setMethod}
        />
        {method === 'nonlinear' && (
          <Slider label="Folding pattern matched" unit="%" min={0} max={100} step={10} value={Math.round(fold * 100)} onChange={(v) => setFold(v / 100)} />
        )}
        <Slider label="Smoothing before averaging" unit="mm" min={0} max={12} step={1} value={smooth} onChange={setSmooth} />
      </div>
      <div className="demo-readout">
        <span>
          grey-matter overlap with the template (Dice) <b>{fmt(res.dice, 2)}</b>
        </span>
        <span>
          peak overlap of the area <b>{Math.round(100 * Math.min(1, peak))} %</b>
        </span>
        <span>
          mean overlap inside the template&apos;s area <b>{Math.round((100 * atPeakTemplate) / nT)} %</b>
        </span>
      </div>
      <p className="demo-note">
        Each participant differs in head size, ventricle size and folding pattern (two folding components with random phases), and their
        functional area sits on a particular gyrus, with a little extra variability. Affine registration undoes global size; the nonlinear
        model also matches the ventricles and a chosen fraction of the main folding component, but never the second one, as a smooth
        deformation cannot match every fold. Overlap is the fraction of participants whose (smoothed) area covers a point.
      </p>
    </div>
  );
}
