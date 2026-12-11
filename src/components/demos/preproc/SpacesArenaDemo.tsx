/** Native, volume-template and surface analyses of the same activation in twelve participants whose folding patterns differ. */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import ArenaBar from './ArenaBar';
import { foldedRibbon } from '../../../lib/fmri/anat';
import { gaussianBlur, seededRandom, gaussianNoise } from '../../../lib/fmri/image';
import { normCdf } from '../../../lib/fmri/stats';

const RIB = foldedRibbon();
const K = 12;
const sAtX = (x: number) => {
  let k = 0;
  while (k < RIB.curve.length - 1 && RIB.curve[k][0] < x) k++;
  return RIB.curveS[k];
};
const PATCH_C = sAtX(38.9);
const OPP_C = sAtX(33.1);
const HALF = 3;
const NB = Math.ceil(RIB.length);
const S_AXIS = Array.from({ length: NB }, (_, b) => b + 0.5);
// Participant-specific folding offsets (uniform in ±1, scaled by the variability setting) and small
// residual errors of surface registration / function–anatomy variability (mm, standard normal).
const rand = seededRandom(8);
const randn = gaussianNoise(rand);
const OFFSETS = Array.from({ length: K }, () => 2 * rand() - 1);
const SURF_JITTER = Array.from({ length: K }, () => randn());

function shiftX(img: Float64Array, w: number, h: number, dx: number): Float64Array {
  const out = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = x - dx;
    const x0 = Math.floor(p);
    const a = p - x0;
    const at = (xx: number) => (xx >= 0 && xx < w ? img[y * w + xx] : 0);
    out[y * w + x] = (1 - a) * at(x0) + a * at(x0 + 1);
  }
  return out;
}

function profile(img: Float64Array): number[] {
  const sum = new Float64Array(NB);
  const cnt = new Float64Array(NB);
  img.forEach((v, i) => {
    if (!RIB.inside[i]) return;
    const b = Math.min(NB - 1, Math.floor(RIB.s[i]));
    sum[b] += v;
    cnt[b]++;
  });
  return Array.from(sum, (v, b) => (cnt[b] ? v / cnt[b] : NaN));
}

function metrics(p: number[], single: number[]) {
  let peak = 0;
  let at = 0;
  let tot = 0;
  let near = 0;
  p.forEach((v, b) => {
    if (!Number.isFinite(v)) return;
    tot += v;
    if (Math.abs(S_AXIS[b] - PATCH_C) <= 5) near += v;
    if (v > peak) {
      peak = v;
      at = S_AXIS[b];
    }
  });
  const opp = Math.max(...p.map((v, b) => (Math.abs(S_AXIS[b] - OPP_C) <= 4 && Number.isFinite(v) ? v : 0)));
  const ref = Math.max(...single.map((v) => (Number.isFinite(v) ? v : 0)));
  return { peak, err: Math.abs(at - PATCH_C), spec: tot ? near / tot : 0, leak: peak ? opp / peak : 0, kept: ref ? peak / ref : 0 };
}

export default function SpacesArenaDemo() {
  const [fwhm, setFwhm] = useState(6);
  const [vari, setVari] = useState(8);
  const [reg, setReg] = useState<'affine' | 'nonlinear'>('nonlinear');
  const sigma = fwhm / 2.355;
  const alpha = reg === 'nonlinear' ? 0.6 : 0;

  const res = useMemo(() => {
    const act = Float64Array.from(RIB.s, (s, i) => (RIB.inside[i] && Math.abs(s - PATCH_C) <= HALF ? 1 : 0));
    const blur = (img: Float64Array) => gaussianBlur(img, RIB.w, RIB.h, sigma);
    // Native: one participant, in their own space, smoothed in the volume.
    const native = profile(blur(act));
    // Volume template: each participant's cortex (and activation) sits offset from the template's by
    // the part of their folding difference that registration did not remove.
    const group = new Float64Array(RIB.w * RIB.h);
    for (let k = 0; k < K; k++) {
      const resid = (1 - alpha) * vari * OFFSETS[k] + 0.7 * SURF_JITTER[k];
      const sm = blur(shiftX(act, RIB.w, RIB.h, resid));
      for (let i = 0; i < group.length; i++) group[i] += sm[i] / K;
    }
    const volume = profile(group);
    // Surface: registration aligns the folds; only a small residual (≈1 mm) remains; smoothing is along the surface.
    const surface = S_AXIS.map((s) => {
      let v = 0;
      for (let k = 0; k < K; k++) {
        const c = PATCH_C + SURF_JITTER[k];
        v += sigma < 1e-3 ? (Math.abs(s - c) <= HALF ? 1 : 0) : normCdf((s - c + HALF) / sigma) - normCdf((s - c - HALF) / sigma);
      }
      return v / K;
    });
    // A single, perfectly aligned participant smoothed along the surface (reference for the surface pipeline).
    const surfSingle = S_AXIS.map((s) => (sigma < 1e-3 ? (Math.abs(s - PATCH_C) <= HALF ? 1 : 0) : normCdf((s - PATCH_C + HALF) / sigma) - normCdf((s - PATCH_C - HALF) / sigma)));
    return { native, volume, surface, surfSingle };
  }, [sigma, vari, alpha]);

  const cards = [
    { id: 'native', name: 'Native space', desc: 'Each participant analysed in their own anatomy; group statistics on ROI values.', p: res.native, color: 'var(--c-decide)', group: false },
    { id: 'volume', name: 'Volume template (MNI)', desc: `Registered ${reg === 'nonlinear' ? 'nonlinearly' : 'affinely'} to a template; smoothed in 3D.`, p: res.volume, color: 'var(--c-pitfall)', group: true },
    { id: 'surface', name: 'Surface (fsaverage, fsLR)', desc: 'Registered by folding pattern on the sphere; smoothed along the surface.', p: res.surface, color: 'var(--accent)', group: true },
  ].map((c) => ({ ...c, m: metrics(c.p, c.id === 'surface' ? res.surfSingle : res.native) }));

  return (
    <div>
      <div className="arena-grid">
        {cards.map((c) => (
          <div key={c.id} className="arena-card">
            <h4 style={{ color: c.color }}>{c.name}</h4>
            <p className="demo-note" style={{ marginTop: 0 }}>{c.desc}</p>
            <div className="demo-readout" style={{ display: 'block' }}>
              <div>
                {c.group ? 'group peak' : 'single-participant peak'} <b>{fmt(c.m.peak, 2)}</b>
              </div>
              <ArenaBar value={c.m.peak} max={1} color={c.color} />
              <div>
                peak kept after alignment <b>{c.group ? `${Math.round(100 * c.m.kept)} %` : '100 % (no alignment)'}</b>
              </div>
              <div>
                signal within 5 mm of the area <b>{Math.round(100 * c.m.spec)} %</b>
              </div>
              <ArenaBar value={c.m.spec} max={1} color={c.color} />
              <div>
                opposite bank / peak <b>{Math.round(100 * c.m.leak)} %</b>
              </div>
              <div>
                peak displaced by <b>{fmt(c.m.err, 2)} mm</b>
              </div>
              <div>
                voxelwise group comparison <b>{c.group ? 'yes' : 'no (ROIs)'}</b>
              </div>
            </div>
          </div>
        ))}
      </div>
      <LinePlot
        x={S_AXIS}
        xLabel="Position along the template's cortical surface (mm)"
        yLabel="Mean activation"
        height={220}
        yDomain={[0, 1]}
        series={cards.map((c) => ({ y: c.p, color: c.color }))}
        spans={[
          { x0: PATCH_C - HALF, x1: PATCH_C + HALF, color: 'var(--c-decide)', label: 'area' },
          { x0: OPP_C - 4, x1: OPP_C + 4, color: 'var(--c-math)', label: 'opposite bank' },
        ]}
        title="Activation profiles along the surface"
      />
      <div className="demo-legend">
        {cards.map((c) => (
          <span key={c.id} style={{ ['--sw' as string]: c.color }}>{c.name}</span>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Smoothing (FWHM)" unit="mm" min={0} max={10} step={1} value={fwhm} onChange={setFwhm} />
        <Slider label="Folding differences between participants" unit="± mm" min={0} max={12} step={1} value={vari} onChange={setVari} />
        <Segmented
          label="Volume registration"
          options={[
            { value: 'affine', label: 'Affine' },
            { value: 'nonlinear', label: 'Nonlinear' },
          ]}
          value={reg}
          onChange={setReg}
        />
      </div>
      <p className="demo-note">
        Twelve participants have the same 6-mm active area on the same sulcal bank, but their folds are offset from the template&apos;s
        by up to the chosen amount. Nonlinear volume registration removes 60 % of each offset, affine registration none; surface
        registration aligns the folds, leaving about 1 mm of error. Peaks are in units of the unsmoothed activation; &quot;peak kept&quot; compares
        the group peak with a single, perfectly aligned participant smoothed the same way, which separates the loss due to misalignment
        from the dilution due to smoothing (in 2D through the volume, or in 1D along the surface). &quot;Opposite bank&quot; is the other wall of the same sulcus, a
        few millimetres away through the sulcus but about 20 mm away along the cortex.
      </p>
    </div>
  );
}
