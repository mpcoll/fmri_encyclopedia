/** Five smoothing kernels compared on detection of small and large effects, group overlap, peak location and multivariate decoding. */
import { useMemo, useState } from 'react';
import { Slider, fmt } from '../ui';
import ArenaBar from './ArenaBar';
import { gaussianBlur, gaussianNoise, seededRandom } from '../../../lib/fmri/image';

const KERNELS = [0, 4, 6, 8, 10];
const N = 64;
const MM = 2;
const sigPx = (f: number) => f / 2.355 / MM;

function blobImage(blobs: { x: number; y: number; fwhm: number; a: number }[], n = N) {
  const s = new Float64Array(n * n);
  for (const b of blobs) {
    const sg = sigPx(b.fwhm);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) s[y * n + x] += b.a * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * sg * sg));
  }
  return s;
}
function noiseSd(s: number) {
  if (s < 1e-3) return 1;
  const r = Math.ceil(3 * s);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s)));
  const t = k.reduce((a, b) => a + b, 0);
  return k.reduce((a, b) => a + b * b, 0) / (t * t);
}

/** Decoding accuracy (split-half, correlation classifier) for a pattern of the given spatial scale, in correlated noise. */
function decode(fwhm: number, coarse: boolean, smoothNoise: number): number {
  const R = 20;
  let correct = 0;
  let total = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const randn = gaussianNoise(seededRandom(100 + seed));
    const white = () => Float64Array.from({ length: R * R }, () => randn());
    const smoothField = (f: number) => {
      const s = sigPx(f);
      const sd = noiseSd(s);
      return gaussianBlur(white(), R, R, s).map((v) => v / sd);
    };
    const pat = coarse ? smoothField(10).map((v) => 0.7 * v) : white().map((v) => 0.3 * v);
    const trials: { y: number; v: Float64Array }[] = [];
    for (let t = 0; t < 60; t++) {
      const y = t % 2;
      const sn = smoothField(8);
      const wn = white();
      const v = Float64Array.from({ length: R * R }, (_, i) => (y ? 0.5 : -0.5) * pat[i] + wn[i] + smoothNoise * sn[i]);
      trials.push({ y, v: gaussianBlur(v, R, R, sigPx(fwhm)) });
    }
    for (const [tr, te] of [[0, 1], [1, 0]]) {
      const cent = [0, 1].map((c) => {
        const m = new Float64Array(R * R);
        const sel = trials.filter((x, k) => x.y === c && Math.floor(k / 30) === tr);
        sel.forEach((x) => x.v.forEach((v, i) => (m[i] += v / sel.length)));
        return m;
      });
      const corr = (a: Float64Array, b: Float64Array) => {
        const ma = a.reduce((s, v) => s + v, 0) / a.length;
        const mb = b.reduce((s, v) => s + v, 0) / b.length;
        let ab = 0;
        let aa = 0;
        let bb = 0;
        for (let i = 0; i < a.length; i++) {
          ab += (a[i] - ma) * (b[i] - mb);
          aa += (a[i] - ma) ** 2;
          bb += (b[i] - mb) ** 2;
        }
        return ab / Math.sqrt(aa * bb);
      };
      trials.forEach((x, k) => {
        if (Math.floor(k / 30) !== te) return;
        const pred = corr(x.v, cent[1]) > corr(x.v, cent[0]) ? 1 : 0;
        correct += pred === x.y ? 1 : 0;
        total++;
      });
    }
  }
  return correct / total;
}

export default function SmoothingArenaDemo() {
  const [misalign, setMisalign] = useState(4);
  const [smoothNoise, setSmoothNoise] = useState(0.8);

  const rows = useMemo(() => {
    const small = blobImage([{ x: 32, y: 32, fwhm: 4, a: 2 }]);
    const large = blobImage([{ x: 32, y: 32, fwhm: 16, a: 0.5 }]);
    const pair = blobImage([{ x: 24, y: 32, fwhm: 6, a: 1.5 }, { x: 31, y: 32, fwhm: 16, a: 0.6 }]);
    const rand = seededRandom(5);
    const g = gaussianNoise(rand);
    const offs = Array.from({ length: 16 }, () => [g() * (misalign / MM), g() * (misalign / MM)]);
    const groupImg = blobImage(offs.map(([dx, dy]) => ({ x: 32 + dx, y: 32 + dy, fwhm: 6, a: 0.6 })));
    return KERNELS.map((f) => {
      const s = sigPx(f);
      const sd = noiseSd(s);
      const zs = gaussianBlur(small, N, N, s)[32 * N + 32] / sd;
      const zl = gaussianBlur(large, N, N, s)[32 * N + 32] / sd;
      // Group: mean of 16 misaligned participants, each with unit noise; z of the group mean at the true centre.
      const zg = (gaussianBlur(groupImg, N, N, s)[32 * N + 32] / 16 / sd) * Math.sqrt(16);
      // Peak location of the small effect next to a larger one (noise-free).
      const p = gaussianBlur(pair, N, N, s);
      let bx = 24;
      for (let x = 18; x <= 30; x++) if (p[32 * N + x] > p[32 * N + bx]) bx = x;
      let isMax = true;
      if (p[32 * N + bx + 1] >= p[32 * N + bx] || p[32 * N + bx - 1] >= p[32 * N + bx]) isMax = false;
      return {
        f,
        zs,
        zl,
        zg,
        shift: isMax ? Math.abs(bx - 24) * MM : NaN,
        fine: decode(f, false, smoothNoise),
        coarse: decode(f, true, smoothNoise),
      };
    });
  }, [misalign, smoothNoise]);

  const mx = (k: 'zs' | 'zl' | 'zg') => Math.max(...rows.map((r) => r[k]));
  return (
    <div>
      <div className="arena-grid">
        {rows.map((r) => (
          <div key={r.f} className="arena-card">
            <h5>{r.f === 0 ? 'No smoothing' : `${r.f} mm`}</h5>
            <div className="demo-readout" style={{ display: 'block' }}>
              <div>small effect z <b>{fmt(r.zs, 2)}</b></div>
              <ArenaBar value={r.zs} max={mx('zs')} color="var(--c-pitfall)" />
              <div>large effect z <b>{fmt(r.zl, 2)}</b></div>
              <ArenaBar value={r.zl} max={mx('zl')} color="var(--c-math)" />
              <div>group z (misaligned) <b>{fmt(r.zg, 2)}</b></div>
              <ArenaBar value={r.zg} max={mx('zg')} color="var(--c-decide)" />
              <div>small-effect peak shift <b>{Number.isFinite(r.shift) ? `${r.shift} mm` : 'merged'}</b></div>
              <div>decoding, fine pattern <b>{Math.round(100 * r.fine)} %</b></div>
              <ArenaBar value={r.fine - 0.5} max={0.5} color="var(--accent)" />
              <div>decoding, coarse pattern <b>{Math.round(100 * r.coarse)} %</b></div>
              <ArenaBar value={r.coarse - 0.5} max={0.5} color="var(--accent)" />
            </div>
          </div>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Misalignment between participants (SD)" unit="mm" min={0} max={8} step={1} value={misalign} onChange={setMisalign} />
        <Slider label="Spatially smooth noise (relative to white)" min={0} max={1.5} step={0.1} value={smoothNoise} onChange={setSmoothNoise} format={(v) => v.toFixed(1)} />
      </div>
      <p className="demo-note">
        Expected z at the true centre of a 4-mm and a 16-mm effect (unit white noise, 2 mm voxels); group z for a 6-mm effect in 16
        participants whose activations are misaligned by the chosen SD; how far the peak of a 6-mm effect moves towards a weaker 16-mm effect
        14 mm away (&quot;merged&quot; when it is no longer a separate peak); and split-half decoding accuracy
        (chance 50 %) in a 20 × 20 voxel region for a voxel-scale pattern and a pattern with a 10-mm scale, in white plus smooth noise.
        Bars are scaled to the best kernel.
      </p>
    </div>
  );
}
