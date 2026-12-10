import { describe, expect, it } from 'vitest';
import { LAMBDA, aliasFreq, imageSNR, sensitivity, t2sWeights, tSNR, timing } from '../acq';

describe('EPI timing', () => {
  it('gives a TR of about 2 s for a standard 3 mm whole-brain protocol', () => {
    const t = timing({ field: 3, voxel: 3, te: 30 });
    expect(t.matrix).toBe(72);
    expect(t.nSlices).toBe(40);
    expect(t.tr).toBeGreaterThan(1.8);
    expect(t.tr).toBeLessThan(2.6);
  });
  it('divides TR by the multiband factor and the readout by the in-plane factor', () => {
    const base = timing({ field: 3, voxel: 2, te: 30 });
    const mb4 = timing({ field: 3, voxel: 2, te: 30, mb: 4 });
    const r2 = timing({ field: 3, voxel: 2, te: 30, R: 2 });
    expect(mb4.trMin).toBeCloseTo(base.trMin / 4, 6);
    expect(r2.readout).toBeCloseTo(base.readout / 2, 6);
    expect(r2.bwPE).toBeCloseTo(2 * base.bwPE, 6);
  });
  it('never uses a TE shorter than the minimum, and spaces echoes by at least one readout', () => {
    const t = timing({ field: 3, voxel: 2.5, te: 5, echoes: 3, R: 2, mb: 3 });
    expect(t.tes[0]).toBeCloseTo(t.teMin, 9);
    expect(t.tes[1] - t.tes[0]).toBeGreaterThan(t.readout);
  });
});

describe('SNR and sensitivity', () => {
  it('is calibrated at the reference protocol and scales with voxel volume', () => {
    expect(imageSNR({ field: 3, voxel: 3, te: 30, tr: 2 })).toBeCloseTo(140, 6);
    const a = imageSNR({ field: 3, voxel: 3, te: 30, tr: 3 });
    const b = imageSNR({ field: 3, voxel: 2, te: 30, tr: 3 });
    expect(b / a).toBeLessThan(0.5); // (2/3)³ ≈ 0.30, partly offset by the longer readout
  });
  it('saturates temporal SNR below 1/λ', () => {
    expect(tSNR(1e6)).toBeLessThan(1 / LAMBDA);
    expect(tSNR(1e6)).toBeGreaterThan(0.99 / LAMBDA);
    expect(tSNR(10)).toBeCloseTo(10, 0);
  });
  it('reduces to the single-echo formula with one echo', () => {
    const p = { field: 3 as const, voxel: 3, te: 30 };
    const s = sensitivity(p);
    expect(s.tsnr).toBeCloseTo(tSNR(s.snr0), 6);
    expect(s.bold).toBeCloseTo(0.03 * 0.36, 6);
    expect(s.physRatio).toBeCloseTo(LAMBDA * s.snr0, 6);
  });
  it('combines echoes at least as well as the best single echo', () => {
    const p = { field: 3 as const, voxel: 2.5, te: 14, mb: 3, R: 2, echoes: 3 };
    const me = sensitivity(p);
    const tr = me.timing.tr;
    for (const te of me.timing.tes) {
      const single = sensitivity({ ...p, echoes: 1, te, tr });
      expect(me.cnr).toBeGreaterThanOrEqual(single.cnr - 1e-9);
    }
  });
  it('loses signal in regions with strong through-slice field gradients, less with thin slices', () => {
    const thick = sensitivity({ field: 3, voxel: 3, te: 30 }, { gradHzPerMm: 9 });
    const thin = sensitivity({ field: 3, voxel: 2, te: 30, R: 2 }, { gradHzPerMm: 9 });
    expect(thick.dropout).toBeLessThan(thin.dropout);
  });
  it('weights echoes by TE·e^(−TE/T2*), peaking near TE = T2*', () => {
    const w = t2sWeights([15, 50, 85], 50);
    expect(w[1]).toBeGreaterThan(w[0]);
    expect(w[1]).toBeGreaterThan(w[2]);
    expect(w.reduce((a, v) => a + v, 0)).toBeCloseTo(1, 9);
  });
});

describe('aliasing', () => {
  it('folds frequencies above Nyquist back into [0, 1/(2 TR)]', () => {
    expect(aliasFreq(0.3, 2)).toBeCloseTo(0.2, 9); // 0.3 Hz sampled at 0.5 Hz appears at 0.2 Hz
    expect(aliasFreq(1.0, 2)).toBeCloseTo(0, 9); // exactly twice the sampling rate: looks constant
    expect(aliasFreq(1.1, 2)).toBeCloseTo(0.1, 9);
    expect(aliasFreq(0.2, 0.5)).toBeCloseTo(0.2, 9); // below Nyquist: unchanged
  });
});
