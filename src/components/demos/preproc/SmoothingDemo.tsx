/** Spatial smoothing: a noisy statistical map with effects of different sizes, smoothed with a Gaussian kernel; the matched-filter peak and what smoothing does to extent and nearby effects. */
import { useMemo, useState } from 'react';
import { LinePlot, Slider, fmt } from '../ui';
import ImageView from '../ImageView';
import { gaussianBlur, gaussianNoise, seededRandom } from '../../../lib/fmri/image';

const N = 100;
const MM = 2;
const THR = 3.5;
// Effects: centre (px), FWHM (mm), peak amplitude (in units of the voxel noise SD).
const BLOBS = [
  { name: 'small (4 mm)', x: 25, y: 28, fwhm: 4, a: 4.2, color: 'var(--c-pitfall)' },
  { name: 'medium (10 mm)', x: 72, y: 26, fwhm: 10, a: 1.6, color: 'var(--c-decide)' },
  { name: 'large (20 mm)', x: 70, y: 72, fwhm: 20, a: 0.7, color: 'var(--c-math)' },
];
// Two neighbouring 6 mm effects 14 mm apart.
const PAIR = [
  { x: 22, y: 68 },
  { x: 29, y: 68 },
];
const FWHMS = Array.from({ length: 17 }, (_, i) => i);

function signal(): Float64Array {
  const s = new Float64Array(N * N);
  const add = (cx: number, cy: number, fwhm: number, a: number) => {
    const sg = fwhm / 2.355 / MM;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) s[y * N + x] += a * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * sg * sg));
  };
  BLOBS.forEach((b) => add(b.x, b.y, b.fwhm, b.a));
  PAIR.forEach((p) => add(p.x, p.y, 6, 2.2));
  return s;
}

/** Standard deviation of unit white noise after the (edge-renormalized) Gaussian blur, at the image centre. */
function noiseSd(sigmaPx: number): number {
  if (sigmaPx < 1e-3) return 1;
  const r = Math.ceil(3 * sigmaPx);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigmaPx * sigmaPx)));
  const s = k.reduce((a, b) => a + b, 0);
  const s2 = k.reduce((a, b) => a + b * b, 0) / (s * s);
  return s2; // per-axis variance factor Σk²/(Σk)²; the 2D variance is its square, so the SD equals it
}

function components(mask: Uint8Array): number {
  const seen = new Uint8Array(N * N);
  let c = 0;
  for (let i = 0; i < N * N; i++) {
    if (!mask[i] || seen[i]) continue;
    c++;
    const st = [i];
    seen[i] = 1;
    while (st.length) {
      const j = st.pop()!;
      const x = j % N;
      const y = Math.floor(j / N);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx;
        const yy = y + dy;
        const k = yy * N + xx;
        if (xx >= 0 && xx < N && yy >= 0 && yy < N && mask[k] && !seen[k]) {
          seen[k] = 1;
          st.push(k);
        }
      }
    }
  }
  return c;
}

export default function SmoothingDemo() {
  const [fwhm, setFwhm] = useState(6);
  const sig = useMemo(signal, []);
  const noise = useMemo(() => {
    const g = gaussianNoise(seededRandom(17));
    return Float64Array.from({ length: N * N }, () => g());
  }, []);
  const z = useMemo(() => {
    const s = fwhm / 2.355 / MM;
    const sd = noiseSd(s);
    const a = gaussianBlur(sig, N, N, s);
    const b = gaussianBlur(noise, N, N, s);
    return a.map((v, i) => (v + b[i]) / sd);
  }, [fwhm, sig, noise]);
  const curves = useMemo(
    () =>
      BLOBS.map((bl) =>
        FWHMS.map((f) => {
          const s = f / 2.355 / MM;
          return gaussianBlur(sig, N, N, s)[bl.y * N + bl.x] / noiseSd(s);
        }),
      ),
    [sig],
  );
  const supra = z.map((v) => (v > THR ? v : 0));
  const mask = Uint8Array.from(z, (v) => (v > THR ? 1 : 0));
  // Is the pair resolved? Look for a dip between the two centres along their row.
  const row = PAIR[0].y;
  const line = Array.from({ length: PAIR[1].x - PAIR[0].x + 1 }, (_, k) => z[row * N + PAIR[0].x + k]);
  const ends = Math.min(line[0], line[line.length - 1]);
  const mid = Math.min(...line.slice(1, -1));
  const pairState = Math.max(...line) < THR ? 'not detected' : ends > THR && mid < ends - 0.5 ? 'two peaks' : 'merged into one';
  // Apparent width of the medium effect: Gaussians convolve, so FWHMs add in quadrature.
  const apparent = Math.hypot(BLOBS[1].fwhm, fwhm);

  return (
    <div>
      <div className="demo-row">
        <ImageView data={z} w={N} h={N} colormap="rdbu" vmin={-6} vmax={6} colorbarLabel="z" title={fwhm ? `Smoothed map, FWHM ${fwhm} mm` : 'Unsmoothed map'} />
        <ImageView data={supra} w={N} h={N} colormap="hot" vmin={0} vmax={10} colorbarLabel="z" title={`Voxels with z > ${THR}`} note={`${components(mask)} clusters`} />
      </div>
      <LinePlot
        x={FWHMS}
        xLabel="Smoothing kernel FWHM (mm)"
        yLabel="Expected peak z"
        height={210}
        series={curves.map((c, j) => ({ y: c, color: BLOBS[j].color }))}
        vlines={[{ x: fwhm }]}
        title="Sensitivity to each effect as a function of the kernel"
      />
      <div className="demo-legend">
        {BLOBS.map((b) => (
          <span key={b.name} style={{ ['--sw' as string]: b.color }}>{b.name}</span>
        ))}
      </div>
      <div className="demo-controls">
        <Slider label="Smoothing kernel (FWHM)" unit="mm" min={0} max={16} step={1} value={fwhm} onChange={setFwhm} />
      </div>
      <div className="demo-readout">
        {BLOBS.map((b, j) => (
          <span key={b.name}>
            {b.name.split(' ')[0]} peak z <b>{fmt(curves[j][fwhm], 2)}</b>
          </span>
        ))}
        <span>
          neighbouring pair <b>{pairState}</b>
        </span>
        <span>
          medium effect apparent width <b>{fmt(apparent, 1)} mm</b> (true {BLOBS[1].fwhm} mm)
        </span>
      </div>
      <p className="demo-note">
        A 200 × 200 mm map with 2 mm voxels and unit white noise; z is the smoothed map divided by the smoothed noise&apos;s standard
        deviation. Top left: a small, strong effect; top right: medium; bottom right: a large, weak effect; bottom left: two 6-mm effects 14
        mm apart. Real fMRI noise is already spatially correlated, so the benefit of smoothing is smaller than for white noise.
      </p>
    </div>
  );
}
