import { describe, expect, it } from 'vitest';
import { decodeRun, mniPixel, pixelMni, runColumn, type RunFile } from '../realruns';

describe('real runs (ds000228 slices)', () => {
  it('maps display pixels to MNI coordinates and back', () => {
    const g = { nx: 48, ny: 57, zMm: 11.5 };
    for (const p of [0, 47, 48 * 56, 1234, 48 * 57 - 1]) {
      const { x, y } = pixelMni(g, p);
      expect(mniPixel(g, x, y)).toBe(p);
    }
    // Row 0 is anterior, column 0 is the participant's left.
    expect(pixelMni(g, 0).y).toBeGreaterThan(pixelMni(g, 48 * 56).y);
    expect(pixelMni(g, 0).x).toBeLessThan(pixelMni(g, 47).x);
  });

  it('decodes a shipped run: brain centred on the midline, plausible confounds', async () => {
    const f = (await import('../../../../public/demo-data/real-runs/adult-low.json')).default as unknown as RunFile;
    const run = decodeRun(f);
    expect(run.data).toHaveLength(run.voxels.length);
    const xs = run.voxels.map((p) => pixelMni(run, p).x);
    const ys = run.voxels.map((p) => pixelMni(run, p).y);
    expect(Math.abs(Math.min(...xs) + Math.max(...xs))).toBeLessThan(12);
    expect(Math.min(...xs)).toBeLessThan(-55);
    expect(Math.max(...ys)).toBeGreaterThan(45);
    expect(Math.min(...ys)).toBeLessThan(-80);
    expect(runColumn(run, 'framewise_displacement')[0]).toBe(0);
  });
});
