/** Surface-based processing: smoothing an activation on one sulcal bank in the volume or along the cortical surface. */
import { useMemo, useState } from 'react';
import { LinePlot, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { foldedRibbon } from '../../../lib/fmri/anat';
import { gaussianBlur } from '../../../lib/fmri/image';
import { normCdf } from '../../../lib/fmri/stats';

const RIB = foldedRibbon();
const sAtX = (x: number) => {
  let k = 0;
  while (k < RIB.curve.length - 1 && RIB.curve[k][0] < x) k++;
  return RIB.curveS[k];
};
// The active patch: 6 mm of cortex halfway down the rising bank of the sulcus whose fundus is at
// x = 36 mm; the opposite bank of the same sulcus, about 6 mm away through the sulcus, is at x ≈ 33 mm.
const PATCH_C = sAtX(38.9);
const PATCH = [PATCH_C - 3, PATCH_C + 3];
const OPP_C = sAtX(33.1);
const BIN = 1;
const NB = Math.ceil(RIB.length / BIN);

export default function SurfaceDemo() {
  const [fwhm, setFwhm] = useState(6);
  const sigma = fwhm / 2.355;

  const act = useMemo(() => Float64Array.from(RIB.s, (s, i) => (RIB.inside[i] && s >= PATCH[0] && s <= PATCH[1] ? 1 : 0)), []);
  const vol = useMemo(() => {
    const b = gaussianBlur(act, RIB.w, RIB.h, sigma / RIB.px);
    return b.map((v, i) => (RIB.inside[i] ? v : 0));
  }, [act, sigma]);
  const surf = useMemo(
    () =>
      Float64Array.from(RIB.s, (s, i) => {
        if (!RIB.inside[i]) return 0;
        if (sigma < 1e-3) return s >= PATCH[0] && s <= PATCH[1] ? 1 : 0;
        return normCdf((s - PATCH[0]) / sigma) - normCdf((s - PATCH[1]) / sigma);
      }),
    [sigma],
  );
  const profile = (img: Float64Array) => {
    const sum = new Float64Array(NB);
    const cnt = new Float64Array(NB);
    img.forEach((v, i) => {
      if (!RIB.inside[i]) return;
      const b = Math.min(NB - 1, Math.floor(RIB.s[i] / BIN));
      sum[b] += v;
      cnt[b]++;
    });
    return Array.from(sum, (v, b) => (cnt[b] ? v / cnt[b] : NaN));
  };
  const pv = profile(vol);
  const ps = profile(surf);
  const sAxis = Array.from({ length: NB }, (_, b) => (b + 0.5) * BIN);
  const near = (p: number[], c: number, r: number) => {
    let a = 0;
    let t = 0;
    p.forEach((v, b) => {
      if (!Number.isFinite(v)) return;
      t += v;
      if (Math.abs(sAxis[b] - c) <= r) a += v;
    });
    return a / t;
  };
  const maxNear = (p: number[], c: number, r: number) => Math.max(...p.map((v, b) => (Math.abs(sAxis[b] - c) <= r && Number.isFinite(v) ? v : 0)));
  const peakV = maxNear(pv, PATCH_C, 4);
  const display = (img: Float64Array) => img.map((v, i) => (RIB.inside[i] ? 0.06 + 0.94 * Math.min(1, v / Math.max(1e-6, maxNear(profile(img), PATCH_C, 4))) : 0));

  return (
    <div>
      <div className="demo-row">
        <ImageView data={display(vol)} w={RIB.w} h={RIB.h} colormap="hot" vmin={0} vmax={1} title={`Volume smoothing, ${fwhm} mm`} pixelated />
        <ImageView data={display(surf)} w={RIB.w} h={RIB.h} colormap="hot" vmin={0} vmax={1} title={`Surface smoothing, ${fwhm} mm`} pixelated />
      </div>
      <LinePlot
        x={sAxis}
        xLabel="Position along the cortical surface (mm)"
        yLabel="Smoothed activation"
        height={220}
        yDomain={[0, 1]}
        series={[
          { y: pv, color: 'var(--c-pitfall)' },
          { y: ps, color: 'var(--accent)' },
        ]}
        spans={[
          { x0: PATCH[0], x1: PATCH[1], color: 'var(--c-decide)', label: 'active' },
          { x0: OPP_C - 4, x1: OPP_C + 4, color: 'var(--c-math)', label: 'opposite bank' },
        ]}
        title="The same activation, unfolded along the surface"
      />
      <div className="demo-legend">
        <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>volume smoothing</span>
        <span style={{ ['--sw' as string]: 'var(--accent)' }}>surface smoothing</span>
      </div>
      <div className="demo-controls">
        <Slider label="Smoothing kernel (FWHM)" unit="mm" min={0} max={12} step={1} value={fwhm} onChange={setFwhm} />
      </div>
      <div className="demo-readout">
        <span>
          signal within 5 mm of the patch: volume <b>{Math.round(100 * near(pv, PATCH_C, 5))} %</b>, surface <b>{Math.round(100 * near(ps, PATCH_C, 5))} %</b>
        </span>
        <span>
          opposite bank, relative to the peak: volume <b>{fmt((100 * maxNear(pv, OPP_C, 4)) / Math.max(peakV, 1e-6), 2)} %</b>, surface{' '}
          <b>{fmt((100 * maxNear(ps, OPP_C, 4)) / Math.max(maxNear(ps, PATCH_C, 4), 1e-6), 2)} %</b>
        </span>
      </div>
      <p className="demo-note">
        A 2D section through folded cortex (1 mm pixels, 3 mm thick grey matter, 18 mm deep sulci). The activation covers 6 mm of one
        sulcal bank. Volume smoothing blurs in 2D and keeps only grey-matter pixels; surface smoothing blurs along the mid-cortical
        surface. The images are scaled to each method&apos;s peak.
      </p>
    </div>
  );
}
