/**
 * Caption tests, foundations section: each demo's key caption numbers recomputed with the same library calls and
 * settings as the component (see helpers.ts for the approach). Most foundations captions describe what to try
 * rather than quote computed values; only the three demos below state numbers or numeric relations the model
 * determines. Skipped (no computed numbers in the caption): Shape an HRF, From events to a predicted BOLD signal,
 * An image and its k-space, EPI distortion and dropout, Test the linear prediction, Spins, relaxation, TR and TE,
 * From neural activity to BOLD, step by step.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blockAverage, gaussianBlur } from '../../image';
import { GM_T2S, TISSUES_3T, boldDifference, t1Recovery } from '../../mr';
import { expectInCaption } from './helpers';

/** A numeric `const NAME = value` from a demo component's source, to tie a caption's stated setting to the code. */
function componentConst(file: string, name: string): number {
  const m = readFileSync(`src/components/demos/${file}`, 'utf8').match(new RegExp(`const ${name} = (-?[\\d.]+)`));
  if (!m) throw new Error(`No const ${name} in ${file}`);
  return Number(m[1]);
}

describe('foundations/bold-signal', () => {
  // BoldTEDemo: ΔR2* per field (DR2S in the component), grey-matter T2* from GM_T2S, ×0.45 near the sinuses; the
  // right plot is 100 · boldDifference(TE, T2*, ΔR2*) for TE = 0…150 ms, and the readout gives its peak TE.
  const DR2S = { '1.5': 0.4, '3': 0.8, '7': 1.9 } as const;
  const curve = (field: '1.5' | '3' | '7', region: 'cortex' | 'ofc' = 'cortex') => {
    const t2s = GM_T2S[field] * (region === 'ofc' ? 0.45 : 1);
    const diff = Array.from({ length: 151 }, (_, te) => 100 * boldDifference(te, t2s, DR2S[field]));
    const peak = Math.max(...diff);
    return { t2s, best: diff.indexOf(peak), peak };
  };

  it('Echo time and BOLD sensitivity', () => {
    // "it peaks when TE equals the tissue's T2*": the most sensitive TE is within 1 ms of T2* at every field and region.
    for (const f of ['1.5', '3', '7'] as const)
      for (const r of ['cortex', 'ofc'] as const) {
        const c = curve(f, r);
        expect(Math.abs(c.best - c.t2s), `${f} T ${r}`).toBeLessThanOrEqual(1);
      }
    // "Move to 7 T: T2* is shorter and the effect larger."
    expect(curve('7').t2s).toBeLessThan(curve('3').t2s);
    expect(curve('7').peak).toBeGreaterThan(curve('3').peak);
    // "near the sinuses ... a TE chosen for typical cortex reads the signal after most of it has gone": at the
    // default TE of 30 ms (3 T), less than half of the resting signal is left (readout "signal left at TE").
    const left = Math.exp(-30 / curve('3', 'ofc').t2s);
    expect(left).toBeLessThan(0.5);
    expectInCaption('foundations/bold-signal', 'Echo time and BOLD sensitivity', "TE equals the tissue's T2*", 'Move to 7 T: T2* is shorter and the effect larger');
  });
});

describe('foundations/mr-physics', () => {
  // RelaxationDemo: signal = PD · (1 − e^(−TR/T1)) · e^(−TE/T2*) for gradient echo (a 90° excitation every TR);
  // the readout's grey–white contrast is (GM − WM) / max(GM, WM).
  const gmwm = (tr: number, te: number) => {
    const s = (k: 'gm' | 'wm') => TISSUES_3T[k].pd * t1Recovery(tr, TISSUES_3T[k].t1) * Math.exp(-te / TISSUES_3T[k].t2s);
    return (s('gm') - s('wm')) / Math.max(s('gm'), s('wm'));
  };

  it('TR, TE and tissue contrast', () => {
    // The fMRI preset of the component is TR 2000 ms, TE 30 ms, gradient echo.
    const src = readFileSync('src/components/demos/foundations/RelaxationDemo.tsx', 'utf8');
    expect(src).toMatch(/label: 'fMRI \(gradient-echo EPI\)', tr: 2000, te: 30, echo: 'gre'/);
    // "little grey–white contrast": a few percent with the fMRI preset, against about 20 % with the T1-weighted
    // preset (TR 500 ms, TE 10 ms).
    expect(Math.abs(gmwm(2000, 30))).toBeLessThan(0.05);
    expect(Math.abs(gmwm(500, 10))).toBeGreaterThan(4 * Math.abs(gmwm(2000, 30)));
    expectInCaption('foundations/mr-physics', 'TR, TE and tissue contrast', '90° excitation', 'the fMRI protocol (TR 2 s, TE 30 ms) gives an image with little grey–white contrast');
  });
});

describe('foundations/what-fmri-sees', () => {
  // ResolutionDemo: a 24-mm patch on a 0.1-mm grid; 1-mm columns (2-mm period); Gaussian blur with σ = FWHM / 2.355,
  // then block averaging into voxels; the readout is the SD of the measured pattern over the SD of the neural one.
  const MM = componentConst('foundations/ResolutionDemo.tsx', 'MM');
  const RES = componentConst('foundations/ResolutionDemo.tsx', 'RES');
  const W = Math.round(MM / RES);
  const columns = (() => {
    const out = new Float64Array(W * W);
    for (let iy = 0; iy < W; iy++)
      for (let ix = 0; ix < W; ix++) {
        const phase = (2 * Math.PI * (ix * RES + 0.6 * Math.sin((2 * Math.PI * iy * RES) / 7))) / 2;
        out[iy * W + ix] = Math.sin(phase) > 0 ? 1 : 0;
      }
    return out;
  })();
  const sd = (a: Float64Array) => {
    let m = 0;
    for (const v of a) m += v / a.length;
    let s = 0;
    for (const v of a) s += (v - m) ** 2 / a.length;
    return Math.sqrt(s);
  };
  const kept = (psf: number, voxel: number) =>
    sd(blockAverage(gaussianBlur(columns, W, W, psf / 2.355 / RES), W, W, Math.max(1, Math.round(voxel / RES)))) / sd(columns);

  it('Blurring and sampling a neural pattern', () => {
    // "Columns vanish once the point-spread or voxel size passes about 1–2 mm": at the defaults (1-mm PSF,
    // 0.5-mm voxels) about a third of the contrast survives; with a 2-mm PSF or 2-mm voxels, 5 % or less.
    expect(kept(1, 0.5)).toBeGreaterThan(0.25);
    expect(kept(2, 0.5)).toBeLessThanOrEqual(0.05);
    expect(kept(1, 2)).toBeLessThanOrEqual(0.05);
    expectInCaption('foundations/what-fmri-sees', 'Blurring and sampling a neural pattern', `${MM} × ${MM} mm patch`, '1 mm wide columns', 'passes about 1–2 mm');
  });
});
