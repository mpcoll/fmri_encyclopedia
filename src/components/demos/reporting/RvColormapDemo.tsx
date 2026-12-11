/**
 * How colour maps encode values: each map's colour strip, the same strip as perceived lightness (as in a greyscale
 * print), the lightness profile along the scale, and a smooth synthetic bump drawn with the chosen map. Rainbow maps
 * add apparent edges where the hue changes quickly and flatten where lightness stalls.
 */
import { useEffect, useRef, useState } from 'react';
import { colormaps } from '../../../lib/dsp/colormaps';
import { flatShare, jet, lightnessProfile, peakPosition, turningPoints } from '../../../lib/fmri/reporting-vis';
import { LinePlot, Segmented } from '../ui';

type Name = 'jet' | 'rdbu' | 'viridis' | 'hot' | 'gray';
const MAPS: Record<Name, { lut: Uint8ClampedArray; label: string; color: string }> = {
  jet: { lut: jet, label: 'Rainbow (jet)', color: '#d97706' },
  rdbu: { lut: colormaps.rdbu, label: 'Blue–red (diverging)', color: '#b91c1c' },
  viridis: { lut: colormaps.viridis, label: 'Viridis', color: '#15803d' },
  hot: { lut: colormaps.hot, label: 'Hot', color: '#7c2d12' },
  gray: { lut: colormaps.gray, label: 'Grey', color: '#6b7280' },
};
const NAMES = Object.keys(MAPS) as Name[];
const profiles = Object.fromEntries(NAMES.map((n) => [n, lightnessProfile(MAPS[n].lut)])) as Record<Name, number[]>;

function Strip(props: { name: Name; grey?: boolean }) {
  const { lut } = MAPS[props.name];
  const L = profiles[props.name];
  const stops = Array.from({ length: 33 }, (_, i) => {
    const k = Math.min(255, i * 8);
    if (props.grey) {
      const g = Math.round(2.55 * L[k]);
      return `rgb(${g},${g},${g}) ${(i / 32) * 100}%`;
    }
    return `rgb(${lut[k * 3]},${lut[k * 3 + 1]},${lut[k * 3 + 2]}) ${(i / 32) * 100}%`;
  });
  return <div style={{ height: 14, borderRadius: 2, background: `linear-gradient(to right, ${stops.join(',')})` }} />;
}

/** A smooth synthetic field (a broad Gaussian bump on a gentle slope) drawn with a colour map. */
function Field(props: { name: Name; grey: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const N = 160;
    cv.width = N;
    cv.height = N;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(N, N);
    const { lut } = MAPS[props.name];
    const L = profiles[props.name];
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const v = 0.75 * Math.exp(-((x - 95) ** 2 + (y - 70) ** 2) / (2 * 30 ** 2)) + 0.25 * (x / N);
        const k = Math.max(0, Math.min(255, Math.round(v * 255)));
        const o = (y * N + x) * 4;
        if (props.grey) {
          const g = Math.round(2.55 * L[k]);
          img.data.set([g, g, g, 255], o);
        } else img.data.set([lut[k * 3], lut[k * 3 + 1], lut[k * 3 + 2], 255], o);
      }
    ctx.putImageData(img, 0, 0);
  }, [props.name, props.grey]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`A smooth bump drawn with the ${MAPS[props.name].label} colour map${props.grey ? ', as lightness only' : ''}`}
      style={{ width: 160, height: 160, imageRendering: 'pixelated', borderRadius: 4 }}
    />
  );
}

export default function RvColormapDemo() {
  const [name, setName] = useState<Name>('jet');
  const x = Array.from({ length: 256 }, (_, i) => i / 255);
  const L = profiles[name];
  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Colour map for the bump"
          options={NAMES.map((n) => ({ value: n, label: MAPS[n].label }))}
          value={name}
          onChange={setName}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div>
          {NAMES.map((n) => (
            <div key={n} style={{ marginBottom: 6, fontSize: '0.78rem' }}>
              <div style={{ color: 'var(--text-muted)' }}>{MAPS[n].label}: colour, then lightness only</div>
              <Strip name={n} />
              <div style={{ height: 2 }} />
              <Strip name={n} grey />
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <figure style={{ margin: 0, textAlign: 'center', fontSize: '0.75rem' }}>
            <Field name={name} grey={false} />
            <figcaption>{MAPS[name].label}</figcaption>
          </figure>
          <figure style={{ margin: 0, textAlign: 'center', fontSize: '0.75rem' }}>
            <Field name={name} grey />
            <figcaption>Lightness only</figcaption>
          </figure>
        </div>
      </div>
      <LinePlot
        x={x}
        series={NAMES.map((n) => ({ y: profiles[n], label: MAPS[n].label, color: MAPS[n].color, dashed: n !== name }))}
        xLabel="Position along the scale (low → high value)"
        yLabel="Lightness L*"
        yDomain={[0, 100]}
        height={220}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.9rem', fontSize: '0.75rem' }}>
        {NAMES.map((n) => (
          <span key={n}>
            <span
              style={{ display: 'inline-block', width: 14, height: 3, background: MAPS[n].color, verticalAlign: 'middle', marginRight: 4 }}
            />
            {MAPS[n].label}
          </span>
        ))}
      </div>
      <div className="demo-readout">
        <div>
          {MAPS[name].label}: lightness from <b>{L[0].toFixed(0)}</b> to <b>{L[255].toFixed(0)}</b>, lightest at{' '}
          <b>{(100 * peakPosition(L)).toFixed(0)} %</b> of the scale, <b>{turningPoints(L, 2)}</b> reversal
          {turningPoints(L, 2) === 1 ? '' : 's'} of direction, nearly flat (under 0.1 L* per step) along{' '}
          <b>{(100 * flatShare(L)).toFixed(0)} %</b> of it
        </div>
      </div>
    </div>
  );
}
