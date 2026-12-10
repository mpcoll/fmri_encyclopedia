import { describe, expect, it } from 'vitest';
import { corr, rng } from '../glm';
import { decodeGroup, fmriprepCosines, realBenchmark, realClean, realConfounds } from '../realgroup';

const CONF = ['trans_x', 'trans_y', 'trans_z', 'rot_x', 'rot_y', 'rot_z', 'white_matter', 'csf', 'global_signal', 'framewise_displacement', 'std_dvars'];

function b64(q: Int8Array | Int16Array) {
  const b = new Uint8Array(q.buffer, q.byteOffset, q.byteLength);
  let bin = '';
  for (const v of b) bin += String.fromCharCode(v);
  return btoa(bin);
}

/** Packs time-major columns the way scripts/make_real_group.py does (centred, one scale per column). */
function pack(cols: number[][], bits: 8 | 16) {
  const n = cols[0].length;
  const lim = bits === 8 ? 127 : 32767;
  const centred = cols.map((c) => {
    const m = c.reduce((a, b) => a + b, 0) / n;
    return c.map((v) => v - m);
  });
  const scale = centred.map((c) => Math.max(...c.map(Math.abs)) / lim || 1);
  const q = bits === 8 ? new Int8Array(n * cols.length) : new Int16Array(n * cols.length);
  for (let t = 0; t < n; t++) centred.forEach((c, k) => (q[t * cols.length + k] = Math.round(c[t] / scale[k])));
  return { data: b64(q), scale };
}

/** A small synthetic group: regions share a network signal plus a motion artifact that follows trans_x. */
function synthetic(nSub: number, nVol = 168) {
  const { randn } = rng(3);
  const rois = [0, 1, 2, 3].map((k) => ({ net: k < 2 ? 'A' : 'B', x: 10 * k, y: 0, z: 0 }));
  const subjects = Array.from({ length: nSub }, (_, s) => {
    const motionAmp = 0.05 + (0.5 * s) / nSub;
    const conf: number[][] = CONF.map(() => new Array(nVol).fill(0));
    let tx = 0;
    for (let t = 0; t < nVol; t++) {
      tx += motionAmp * randn();
      conf[0][t] = tx;
      for (let k = 1; k < 9; k++) conf[k][t] = randn();
      conf[9][t] = t ? Math.abs(conf[0][t] - conf[0][t - 1]) : 0;
      conf[10][t] = t ? 1 + 0.1 * randn() : 0;
    }
    const netA = Array.from({ length: nVol }, randn);
    const netB = Array.from({ length: nVol }, randn);
    const ts = rois.map((r) => Array.from({ length: nVol }, (_, t) => (r.net === 'A' ? netA[t] : netB[t]) + randn() + 3 * conf[0][t]));
    const fd = conf[9].slice(1);
    const tsP = pack(ts, 8);
    const cP = pack(conf, 16);
    return {
      id: `s${s}`,
      age: 20 + (s % 7),
      sex: s % 2 ? 'F' : 'M',
      group: 'adult',
      nVol,
      meanFd: fd.reduce((a, b) => a + b, 0) / fd.length,
      nComp: 30,
      nNoise: 10,
      ts: tsP.data,
      tsScale: tsP.scale,
      conf: cP.data,
      confScale: cP.scale,
      raw: { ts, conf },
    };
  });
  return { tr: 2, rois, confNames: CONF, subjects };
}

describe('real group data helpers', () => {
  it('decodes packed series and restores FD and DVARS levels', () => {
    const f = synthetic(2);
    const g = decodeGroup(f as never);
    const s = g.subjects[0];
    const raw = f.subjects[0].raw;
    expect(corr(s.roi[1], raw.ts[1])).toBeGreaterThan(0.999);
    expect(corr(s.conf.trans_x, raw.conf[0])).toBeGreaterThan(0.99999);
    expect(s.fd[0]).toBe(0);
    expect(Math.abs(s.fd[5] - raw.conf[9][5])).toBeLessThan(1e-3);
    expect(Math.abs(s.dvars[5] - raw.conf[10][5])).toBeLessThan(1e-3);
    expect(g.edges).toHaveLength(6);
    expect(g.edges.filter((e) => e.within)).toHaveLength(2);
  });

  it("builds fMRIPrep's cosine basis (4 columns for 168 volumes at TR 2 s)", () => {
    const c = fmriprepCosines(168, 2);
    expect(c).toHaveLength(4);
    expect(corr(c[0], c[1])).toBeCloseTo(0, 10);
    expect(c[0].reduce((a, v) => a + v * v, 0)).toBeCloseTo(1, 10);
  });

  it('removes a motion artifact with the motion regressors and tames QC-FC', () => {
    const g = decodeGroup(synthetic(30) as never);
    const s = g.subjects[29];
    expect(realConfounds(s, '24P')).toHaveLength(4 + 24);
    const drift = realClean(s, 'drift');
    const p24 = realClean(s, '24P');
    expect(Math.abs(corr(drift[0], drift[2]))).toBeGreaterThan(Math.abs(corr(p24[0], p24[2])));
    const before = realBenchmark(g, 'drift', { minVolumes: 100 });
    const after = realBenchmark(g, '24P', { minVolumes: 100 });
    expect(before.nIncluded).toBe(30);
    expect(before.medianAbsQcfc).toBeGreaterThan(after.medianAbsQcfc);
    expect(after.separation).toBeGreaterThan(0.2);
  });

  it('censors volumes and excludes participants left with too little data', () => {
    const g = decodeGroup(synthetic(10) as never);
    const b = realBenchmark(g, '6P', { censor: { fdThr: 0.3 }, minVolumes: 150 });
    expect(b.nIncluded + b.nTooShort).toBe(10);
    expect(b.nTooShort).toBeGreaterThan(0);
  });

  it('ships the packed ds000228 group', async () => {
    const f = (await import('../../../../public/demo-data/real-group/core.json')).default;
    const g = decodeGroup(f as never);
    expect(g.subjects.length).toBeGreaterThan(150);
    expect(g.rois).toHaveLength(40);
    expect(g.nets).toHaveLength(5);
    const s = g.subjects[0];
    expect(s.roi).toHaveLength(40);
    expect(s.fd.length).toBe(s.nVol);
    // Mean FD recomputed from the decoded FD matches the stored value.
    expect(s.fd.slice(1).reduce((a, b) => a + b, 0) / (s.nVol - 1)).toBeCloseTo(s.meanFd, 2);
  });
});
