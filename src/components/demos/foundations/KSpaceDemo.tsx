/** An image and its k-space: which parts of k-space carry contrast, edges, and what skipping lines does. */
import { useMemo, useState } from 'react';
import { Segmented, Slider } from '../ui';
import ImageView from '../ImageView';
import { brainPhantom, renderPhantom } from '../../../lib/fmri/image';
import { fft2, fftshift2 } from '../../../lib/fmri/fft';

const N = 128;
type Mode = 'full' | 'centre' | 'edges' | 'skip';

export default function KSpaceDemo() {
  const [mode, setMode] = useState<Mode>('centre');
  const [radius, setRadius] = useState(10);

  const k = useMemo(() => {
    const img = renderPhantom(brainPhantom(N), { csf: 0.3, gm: 0.62, wm: 0.9 });
    const re = Float64Array.from(img);
    const im = new Float64Array(N * N);
    fft2(re, im, N);
    return { img, re, im };
  }, []);

  /** keep[y*N+x] for the *centred* k-space layout. */
  const keep = useMemo(() => {
    const m = new Uint8Array(N * N);
    const r = (radius / 100) * (N / 2);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - N / 2, y - N / 2);
      m[y * N + x] = mode === 'full' ? 1 : mode === 'centre' ? (d <= r ? 1 : 0) : mode === 'edges' ? (d > r ? 1 : 0) : y % 2 === 0 ? 1 : 0;
    }
    return m;
  }, [mode, radius]);

  const { kDisplay, recon } = useMemo(() => {
    const mag = new Float64Array(N * N);
    for (let i = 0; i < N * N; i++) mag[i] = Math.log10(1 + Math.hypot(k.re[i], k.im[i]));
    const centred = fftshift2(mag, N);
    const kDisplay = centred.map((v, i) => (keep[i] ? v : v * 0.12));
    // Apply the mask in the unshifted layout: unshifted index (y, x) ↔ centred ((y + N/2) % N, (x + N/2) % N).
    const re = new Float64Array(N * N);
    const im = new Float64Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = ((y + N / 2) % N) * N + ((x + N / 2) % N);
      if (keep[c]) {
        re[y * N + x] = k.re[y * N + x];
        im[y * N + x] = k.im[y * N + x];
      }
    }
    fft2(re, im, N, true);
    const recon = new Float64Array(N * N);
    for (let i = 0; i < N * N; i++) recon[i] = Math.hypot(re[i], im[i]);
    return { kDisplay, recon };
  }, [k, keep]);

  const kept = keep.reduce((a, b) => a + b, 0) / (N * N);
  const notes: Record<Mode, string> = {
    full: 'All of k-space: the original image.',
    centre: 'Only the centre of k-space (low spatial frequencies): overall contrast survives, edges and fine detail are lost.',
    edges: 'Only the periphery (high spatial frequencies): edges and fine detail, but no overall contrast.',
    skip: 'Every other line skipped: the field of view halves, and the image wraps onto itself (aliasing). Parallel imaging uses coil sensitivities to undo this.',
  };

  return (
    <div>
      <div className="demo-row">
        <ImageView data={kDisplay} w={N} h={N} colormap="viridis" title="k-space (log magnitude; dimmed = not acquired)" pixelated />
        <ImageView data={recon} w={N} h={N} vmin={0} vmax={0.95} title="Image reconstructed from what was kept" />
      </div>
      <div className="demo-controls">
        <Segmented
          label="Which part of k-space to keep"
          options={[
            { value: 'full', label: 'All' },
            { value: 'centre', label: 'Centre' },
            { value: 'edges', label: 'Periphery' },
            { value: 'skip', label: 'Every other line' },
          ]}
          value={mode}
          onChange={setMode}
        />
        {(mode === 'centre' || mode === 'edges') && (
          <Slider label="Radius of the centre" unit="% of k-space" min={2} max={60} step={1} value={radius} onChange={setRadius} />
        )}
      </div>
      <div className="demo-readout">
        <span>
          fraction of k-space kept <b>{(100 * kept).toFixed(1)} %</b>
        </span>
      </div>
      <p className="demo-note">{notes[mode]}</p>
    </div>
  );
}
