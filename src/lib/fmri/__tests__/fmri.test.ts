import { describe, expect, it } from 'vitest';
import ref from './fixtures/hrf_nilearn.json';
import { GLOVER_HRF, SPM_HRF, gammaPdf, hrfSummary, logGamma, nilearnHRF, predictedResponse } from '../hrf';
import { simulateBalloon } from '../balloon';
import { fft, fft2 } from '../fft';
import { ernstAngle, boldDifference, TISSUES_3T, spoiledGRE } from '../mr';
import { brainPhantom, distortEPI, gaussianBlur, LABEL } from '../image';

const maxAbs = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
};
const corr = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i] / n; mb += b[i] / n; }
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return sab / Math.sqrt(saa * sbb);
};

describe('gamma functions', () => {
  it('logGamma matches known values', () => {
    expect(logGamma(1)).toBeCloseTo(0, 12);
    expect(logGamma(6)).toBeCloseTo(Math.log(120), 12);
    expect(logGamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 12);
  });
  it('gammaPdf integrates to 1', () => {
    let s = 0;
    for (let x = 0; x < 60; x += 0.001) s += gammaPdf(x, 6, 1) * 0.001;
    expect(s).toBeCloseTo(1, 4);
  });
});

describe('HRF vs Nilearn', () => {
  it('reproduces spm_hrf and glover_hrf exactly', () => {
    const spm = nilearnHRF(ref.tr, SPM_HRF, ref.oversampling);
    const glover = nilearnHRF(ref.tr, GLOVER_HRF, ref.oversampling);
    expect(spm.length).toBe(ref.spm_hrf.length);
    expect(maxAbs(spm, ref.spm_hrf)).toBeLessThan(1e-10);
    expect(maxAbs(glover, ref.glover_hrf)).toBeLessThan(1e-10);
  });
  it('predicted responses match compute_regressor up to scale', () => {
    const dt = 0.05;
    const n = Math.round(100 / dt);
    const events = ref.events.onsets.map((onset, i) => ({ onset, duration: ref.events.durations[i] }));
    for (const [p, r] of [[SPM_HRF, ref.regressor_spm], [GLOVER_HRF, ref.regressor_glover]] as const) {
      const y = predictedResponse(events, p, dt, n);
      const sampled = ref.frame_times.map((t) => y[Math.round(t / dt)]);
      expect(corr(sampled, r)).toBeGreaterThan(0.999);
    }
  });
  it('summary values of the canonical shapes', () => {
    const s = hrfSummary(SPM_HRF);
    expect(s.peakTime).toBeCloseTo(5.0, 1);
    expect(s.fwhm).toBeCloseTo(5.26, 1);
    expect(s.undershootTime).toBeCloseTo(15.75, 1);
    expect(s.undershootDepth).toBeCloseTo(0.089, 2);
    const g = hrfSummary(GLOVER_HRF);
    expect(g.peakTime).toBeCloseTo(5.0, 1);
    expect(g.undershootTime).toBeCloseTo(12.27, 1);
  });
});

describe('balloon model', () => {
  const dt = 0.01;
  const n = Math.round(40 / dt);
  const u = new Float64Array(n);
  for (let i = Math.round(2 / dt); i < Math.round(3 / dt); i++) u[i] = 1;
  const r = simulateBalloon(u, dt);
  it('peaks a few seconds after a 1 s stimulus and returns to baseline', () => {
    let iMax = 0;
    for (let i = 0; i < n; i++) if (r.bold[i] > r.bold[iMax]) iMax = i;
    const latency = iMax * dt - 2;
    expect(latency).toBeGreaterThan(4);
    expect(latency).toBeLessThan(5.5);
    expect(Math.abs(r.bold[n - 1])).toBeLessThan(0.01 * r.bold[iMax]);
  });
  it('flow rises before deoxyhemoglobin falls', () => {
    const tf = r.f.findIndex((v) => v > 1.05);
    const tq = r.q.findIndex((v) => v < 0.95);
    expect(tf).toBeGreaterThan(0);
    expect(tq).toBeGreaterThan(tf);
  });
});

describe('FFT', () => {
  it('round-trips and matches a direct DFT', () => {
    const n = 16;
    const x = Float64Array.from({ length: n }, (_, i) => Math.sin(i) + 0.3 * i);
    const re = Float64Array.from(x);
    const im = new Float64Array(n);
    fft(re, im);
    for (const k of [0, 3, 7]) {
      let dr = 0, di = 0;
      for (let t = 0; t < n; t++) { dr += x[t] * Math.cos((-2 * Math.PI * k * t) / n); di += x[t] * Math.sin((-2 * Math.PI * k * t) / n); }
      expect(re[k]).toBeCloseTo(dr, 9);
      expect(im[k]).toBeCloseTo(di, 9);
    }
    fft(re, im, true);
    expect(maxAbs(re, x)).toBeLessThan(1e-12);
  });
  it('2D round trip', () => {
    const n = 8;
    const x = Float64Array.from({ length: n * n }, (_, i) => Math.cos(i * 0.7));
    const re = Float64Array.from(x);
    const im = new Float64Array(n * n);
    fft2(re, im, n);
    expect(re[0]).toBeCloseTo(x.reduce((a, b) => a + b, 0), 9);
    fft2(re, im, n, true);
    expect(maxAbs(re, x)).toBeLessThan(1e-12);
  });
});

describe('MR signal and images', () => {
  it('Ernst angle and BOLD sensitivity', () => {
    expect(ernstAngle(2000, 1400)).toBeCloseTo((Math.acos(Math.exp(-2000 / 1400)) * 180) / Math.PI, 10);
    const gm = TISSUES_3T.gm;
    const a = ernstAngle(2000, gm.t1);
    expect(spoiledGRE(gm, 2000, 30, a)).toBeGreaterThan(spoiledGRE(gm, 2000, 30, a - 10));
    expect(spoiledGRE(gm, 2000, 30, a)).toBeGreaterThan(spoiledGRE(gm, 2000, 30, a + 10));
    // BOLD difference peaks near TE = T2* for small ΔR2*
    let best = 0;
    for (let te = 1; te < 150; te++) if (boldDifference(te, 50, 1) > boldDifference(best, 50, 1)) best = te;
    expect(Math.abs(best - 50)).toBeLessThanOrEqual(2);
  });
  it('phantom contains all tissues; distortion and blur conserve signal', () => {
    const n = 64;
    const lab = brainPhantom(n);
    for (const l of [LABEL.csf, LABEL.gm, LABEL.wm]) expect(lab.includes(l)).toBe(true);
    const img = Float64Array.from(lab, (l) => (l ? 1 : 0));
    const field = new Float64Array(n * n).fill(10);
    const sum = (a: Float64Array) => a.reduce((s, v) => s + v, 0);
    expect(sum(distortEPI(img, field, n, 0.1, 1))).toBeCloseTo(sum(img), 6);
    expect(Math.abs(sum(gaussianBlur(img, n, n, 1.5)) / sum(img) - 1)).toBeLessThan(3e-3);
    // Edge renormalization: a uniform image stays uniform (no dark border).
    const flat = gaussianBlur(new Float64Array(n * n).fill(1), n, n, 3);
    expect(Math.min(...flat)).toBeCloseTo(1, 10);
  });
});

describe('unwarpEPI', () => {
  it('approximately undoes a smooth distortion when the field map is correct', async () => {
    const { brainPhantom, renderPhantom, distortEPI, unwarpEPI, fieldMap3T, gaussianBlur } = await import('../image');
    const n = 64;
    const img = gaussianBlur(renderPhantom(brainPhantom(n), { csf: 0.3, gm: 0.6, wm: 0.9 }), n, n, 1);
    const field = fieldMap3T(n).map((v) => v * 0.5);
    const pxPerHz = 0.02;
    const d = distortEPI(img, field, n, pxPerHz, 1);
    const u = unwarpEPI(d, field, n, pxPerHz, 1);
    const err = (a: Float64Array) => a.reduce((s, v, i) => s + Math.abs(v - img[i]), 0) / img.reduce((s, v) => s + v, 0);
    expect(err(u)).toBeLessThan(0.5 * err(d));
  });
});
