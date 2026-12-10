/** Functional-to-anatomical registration: four cost functions as a function of misalignment, for clean, noisy or distorted EPI. */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { LABEL, brainPhantom, distortEPI, fieldMap3T, gaussianBlur, renderPhantom } from '../../../lib/fmri/image';
import { rng } from '../../../lib/fmri/glm';
import { downsample, sampleBilinear, unmoveImage } from '../../../lib/fmri/preproc';

const N = 64;
const F = 4;
const MM = 170 / N;
const SHIFTS = Array.from({ length: 49 }, (_, i) => -12 + i * 0.5);
const COSTS = [
  { key: 'nc', label: 'Normalized correlation', color: 'var(--text-muted)' },
  { key: 'cr', label: 'Correlation ratio', color: 'var(--c-decide)' },
  { key: 'mi', label: 'Mutual information', color: 'var(--c-math)' },
  { key: 'bbr', label: 'Boundary-based (BBR)', color: 'var(--accent)' },
] as const;
type CostKey = (typeof COSTS)[number]['key'];

function corr(a: number[], b: number[]) {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
}

const BINS = 24;
const bin = (v: number, lo: number, hi: number) => Math.max(0, Math.min(BINS - 1, Math.floor(((v - lo) / (hi - lo)) * BINS)));

function mutualInfo(a: number[], b: number[]) {
  const j = new Float64Array(BINS * BINS);
  const ha = new Float64Array(BINS);
  const hb = new Float64Array(BINS);
  for (let i = 0; i < a.length; i++) {
    const x = bin(a[i], 0, 1.1);
    const y = bin(b[i], 0, 1.1);
    j[x * BINS + y]++;
    ha[x]++;
    hb[y]++;
  }
  const n = a.length;
  let mi = 0;
  for (let x = 0; x < BINS; x++) for (let y = 0; y < BINS; y++) {
    const p = j[x * BINS + y] / n;
    if (p > 0) mi += p * Math.log(p / ((ha[x] / n) * (hb[y] / n)));
  }
  return mi;
}

function corrRatio(epi: number[], t1: number[]) {
  const n = epi.length;
  const m = epi.reduce((s, v) => s + v, 0) / n;
  const tot = epi.reduce((s, v) => s + (v - m) ** 2, 0);
  const sum = new Float64Array(BINS);
  const sq = new Float64Array(BINS);
  const cnt = new Float64Array(BINS);
  for (let i = 0; i < n; i++) {
    const b = bin(t1[i], 0, 1);
    sum[b] += epi[i];
    sq[b] += epi[i] ** 2;
    cnt[b]++;
  }
  let within = 0;
  for (let b = 0; b < BINS; b++) if (cnt[b]) within += sq[b] - (sum[b] * sum[b]) / cnt[b];
  return within / tot; // 1 − η²: lower is better
}

export default function CoregistrationDemo() {
  const [shift, setShift] = useState(5);
  const [noisy, setNoisy] = useState(false);
  const [distorted, setDistorted] = useState(false);

  const anat = useMemo(() => {
    const lab = brainPhantom(N * F);
    const t1 = downsample(gaussianBlur(renderPhantom(lab, { csf: 0.25, gm: 0.55, wm: 0.85 }), N * F, N * F, 1.5), N, F);
    const epiHi = gaussianBlur(renderPhantom(lab, { csf: 1, gm: 0.78, wm: 0.62 }), N * F, N * F, 3);
    // White-matter boundary points with normals pointing from white matter to grey matter.
    const wm = gaussianBlur(Float64Array.from(lab, (l) => (l === LABEL.wm ? 1 : 0)), N * F, N * F, 2);
    const pts: { x: number; y: number; nx: number; ny: number }[] = [];
    const M = N * F;
    for (let y = 2; y < M - 2; y += 3) for (let x = 2; x < M - 2; x += 3) {
      const i = y * M + x;
      if (lab[i] !== LABEL.wm) continue;
      const nb = [i - 1, i + 1, i - M, i + M, i - 2, i + 2, i - 2 * M, i + 2 * M];
      if (!nb.some((j) => lab[j] === LABEL.gm)) continue;
      const gx = wm[i + 1] - wm[i - 1];
      const gy = wm[i + M] - wm[i - M];
      const g = Math.hypot(gx, gy) || 1;
      pts.push({ x: (x + 0.5) / F - 0.5, y: (y + 0.5) / F - 0.5, nx: -gx / g, ny: -gy / g });
    }
    return { t1, epiHi, pts };
  }, []);

  const epi = useMemo(() => {
    let e = downsample(anat.epiHi, N, F);
    if (distorted) e = distortEPI(e, fieldMap3T(N), N, (0.045 * 3) / MM, -1);
    const { randn } = rng(4);
    return e.map((v) => v + (noisy ? 0.08 : 0.015) * randn());
  }, [anat, noisy, distorted]);

  const curves = useMemo(() => {
    const head: number[] = [];
    for (let i = 0; i < N * N; i++) if (anat.t1[i] > 0.05) head.push(i);
    const t1v = head.map((i) => anat.t1[i]);
    const out: Record<CostKey, number[]> = { nc: [], cr: [], mi: [], bbr: [] };
    for (const s of SHIFTS) {
      const e = unmoveImage(epi, N, { tx: 0, ty: -s / MM, rot: 0 }); // EPI moved by s
      const ev = head.map((i) => e[i]);
      out.nc.push(-corr(ev, t1v));
      out.cr.push(corrRatio(ev, t1v));
      out.mi.push(-mutualInfo(ev, t1v));
      let c = 0;
      const off = 1.5 / MM;
      for (const p of anat.pts) {
        const vw = sampleBilinear(e, N, p.x - off * p.nx, p.y - off * p.ny);
        const vg = sampleBilinear(e, N, p.x + off * p.nx, p.y + off * p.ny);
        const q = (100 * (vw - vg)) / (0.5 * (vw + vg) + 1e-6);
        c += 1 + Math.tanh(0.05 * q); // a shallow slope keeps the cost sensitive to the size of the contrast
      }
      out.bbr.push(c / anat.pts.length);
    }
    return out;
  }, [epi, anat]);

  const norm = (a: number[]) => {
    const lo = Math.min(...a);
    const hi = Math.max(...a);
    return a.map((v) => (v - lo) / (hi - lo || 1));
  };
  const best = (a: number[]) => SHIFTS[a.indexOf(Math.min(...a))];
  const shown = useMemo(() => unmoveImage(epi, N, { tx: 0, ty: -shift / MM, rot: 0 }), [epi, shift]);
  const overlay = (
    <g>
      {anat.pts.map((p, k) => (
        <rect key={k} x={p.x + 0.35} y={p.y + 0.35} width={0.3} height={0.3} fill="#38e0ff" />
      ))}
    </g>
  );

  return (
    <div>
      <div className="demo-row">
        <ImageView data={anat.t1} w={N} h={N} vmin={0} vmax={1} title="T1-weighted, white-matter boundary" overlay={overlay} />
        <ImageView data={shown} w={N} h={N} vmin={0} vmax={1.1} title={`EPI displaced by ${shift} mm, same boundary`} overlay={overlay} />
      </div>
      <LinePlot
        x={SHIFTS}
        xLabel="Displacement of the EPI along the anterior–posterior axis (mm)"
        yLabel="Cost (scaled)"
        height={230}
        yDomain={[0, 1]}
        series={COSTS.map((c) => ({ y: norm(curves[c.key]), color: c.color }))}
        vlines={[{ x: 0, label: 'true' }, { x: shift, color: 'var(--c-pitfall)' }]}
        title="Each cost function across displacements (lower is better)"
      />
      <div className="demo-legend">
        {COSTS.map((c) => (
          <span key={c.key} style={{ ['--sw' as string]: c.color }}>{c.label}</span>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Displacement shown" unit="mm" min={-12} max={12} step={0.5} value={shift} onChange={setShift} />
        <Checkbox label="Noisy EPI (low contrast-to-noise)" checked={noisy} onChange={setNoisy} />
        <Checkbox label="Uncorrected distortion" checked={distorted} onChange={setDistorted} />
      </div>
      <div className="demo-readout">
        {COSTS.map((c) => (
          <span key={c.key}>
            {c.label.split(' (')[0].toLowerCase()} minimum at <b>{fmt(best(curves[c.key]), 2)} mm</b>
          </span>
        ))}
      </div>
      <p className="demo-note">
        A 2D slice; only the anterior–posterior translation is searched. Normalized correlation assumes that the two images have the same
        contrast; the EPI (T2*-weighted: CSF bright, white matter dark) and the T1-weighted image (the reverse) violate that. Correlation
        ratio and mutual information only assume that intensities are predictable from each other. BBR samples the EPI on either side of
        the white-matter surface and rewards a strong, consistent contrast across it.
      </p>
    </div>
  );
}
