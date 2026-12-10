import { describe, expect, it } from 'vitest';
import { brainPhantom, gaussianBlur, renderPhantom } from '../image';
import { constant } from '../glm';
import { dvars, fourierShift, framewiseDisplacement, linearShift, moveImage, realign2D, residualize, sliceTimes, unmoveImage } from '../preproc';

const N = 48;
const img = gaussianBlur(renderPhantom(brainPhantom(N), { csf: 1, gm: 0.7, wm: 0.5 }), N, N, 0.8);

describe('rigid-body motion', () => {
  it('unmove inverts move', () => {
    const m = { tx: 1.3, ty: -0.7, rot: 0.03 };
    const back = unmoveImage(moveImage(img, N, m), N, m);
    let err = 0;
    let tot = 0;
    for (let y = 4; y < N - 4; y++) for (let x = 4; x < N - 4; x++) {
      err += Math.abs(back[y * N + x] - img[y * N + x]);
      tot += img[y * N + x];
    }
    expect(err / tot).toBeLessThan(0.05);
  });
  it('realignment recovers the motion', () => {
    const m = { tx: 1.6, ty: -1.1, rot: 0.04 };
    const est = realign2D(img, moveImage(img, N, m), N);
    expect(est.tx).toBeCloseTo(m.tx, 1);
    expect(est.ty).toBeCloseTo(m.ty, 1);
    expect(est.rot).toBeCloseTo(m.rot, 2);
  });
});

describe('motion summaries', () => {
  it('framewise displacement adds translations and arc length', () => {
    const fd = framewiseDisplacement([[0, 0, 0], [0.1, -0.2, 0]], [[0, 0, 0], [0.002, 0, 0]]);
    expect(fd[0]).toBe(0);
    expect(fd[1]).toBeCloseTo(0.3 + 0.1, 6);
  });
  it('DVARS is the RMS frame difference', () => {
    const d = dvars([Float64Array.from([0, 1, 1]), Float64Array.from([0, 3, 3])], 3);
    expect(d[1]).toBeCloseTo(Math.sqrt(5), 6);
    expect(d[2]).toBe(0);
  });
});

describe('regression and shifts', () => {
  it('residualize removes a regressor exactly', () => {
    const x = Float64Array.from({ length: 50 }, (_, i) => Math.sin(i / 3));
    const y = x.map((v, i) => 2 * v + 5 + (i % 2 ? 0.1 : -0.1));
    const r = residualize(y, [x, constant(50)]);
    expect(Math.max(...r.map(Math.abs))).toBeLessThan(0.2);
  });
  it('Fourier shift delays a smooth signal by a fraction of a sample', () => {
    const f = (t: number) => Math.sin((2 * Math.PI * t) / 20);
    const y = Float64Array.from({ length: 64 }, (_, i) => f(i));
    const s = fourierShift(y, 0.5);
    const l = linearShift(y, 0.5);
    for (let i = 10; i < 54; i++) expect(s[i]).toBeCloseTo(f(i - 0.5), 2);
    // Linear interpolation attenuates: its error is larger than the Fourier shift's.
    const errS = s.slice(10, 54).reduce((a, v, k) => a + Math.abs(v - f(k + 10 - 0.5)), 0);
    const errL = l.slice(10, 54).reduce((a, v, k) => a + Math.abs(v - f(k + 10 - 0.5)), 0);
    expect(errS).toBeLessThan(errL);
  });
  it('slice orders cover the TR', () => {
    const asc = sliceTimes(4, 2, 'ascending');
    expect(asc).toEqual([0, 0.5, 1, 1.5]);
    expect(sliceTimes(5, 2.5, 'interleaved')).toEqual([0, 1.5, 0.5, 2, 1]);
    const mb = sliceTimes(8, 2, 'multiband', 4);
    expect(mb[0]).toBe(mb[2]);
    expect(new Set(mb).size).toBe(2);
  });
});
