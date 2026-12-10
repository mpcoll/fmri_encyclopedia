/**
 * A 2D image (row-major, w × h) drawn as an SVG with an embedded bitmap, with an optional
 * title, overlay outline and colorbar. Used for MR images, k-space and maps.
 */
import { useEffect, useMemo, useState } from 'react';
import { colormaps, type ColormapName } from '../../lib/dsp/colormaps';

export interface ImageViewProps {
  data: ArrayLike<number>;
  w: number;
  h: number;
  colormap?: ColormapName;
  vmin?: number;
  vmax?: number;
  title?: string;
  /** Caption under the image (e.g. a value readout). */
  note?: string;
  /** Pixel-art rendering (no smoothing): use for coarse voxel grids and k-space. */
  pixelated?: boolean;
  /** Optional overlay drawn on top, in image pixel coordinates. */
  overlay?: React.ReactNode;
  /** Show a colorbar with this label. */
  colorbarLabel?: string;
  ariaLabel?: string;
}

export default function ImageView(props: ImageViewProps) {
  const { data, w, h, colormap = 'gray', title, note, pixelated, overlay, colorbarLabel } = props;
  const [vmin, vmax] = useMemo(() => {
    if (props.vmin !== undefined && props.vmax !== undefined) return [props.vmin, props.vmax];
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      if (Number.isFinite(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    return [props.vmin ?? lo, props.vmax ?? hi];
  }, [data, props.vmin, props.vmax]);

  const [href, setHref] = useState('');
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    const map = colormaps[colormap];
    const span = vmax - vmin || 1;
    for (let i = 0; i < w * h; i++) {
      const k = Math.max(0, Math.min(255, Math.round(((data[i] - vmin) / span) * 255)));
      img.data[i * 4] = map[k * 3];
      img.data[i * 4 + 1] = map[k * 3 + 1];
      img.data[i * 4 + 2] = map[k * 3 + 2];
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    setHref(canvas.toDataURL());
  }, [data, w, h, colormap, vmin, vmax]);

  const cb = colorbarLabel !== undefined;
  const top = title ? 18 : 0;
  const S = 300;
  const imgW = S;
  const imgH = (S * h) / w;
  const W = imgW + (cb ? 64 : 0);
  const H = top + imgH + (note ? 20 : 4);
  const cmap = colormaps[colormap];
  const gradId = useMemo(() => `iv-${Math.random().toString(36).slice(2)}`, []);
  return (
    <svg className="demo-plot image-view" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.ariaLabel ?? title ?? 'image'}>
      {title && <text x={0} y={13} className="label" style={{ fontWeight: 600, fill: 'var(--text)' }}>{title}</text>}
      <rect x={0} y={top} width={imgW} height={imgH} fill="#000" />
      {href && (
        <image href={href} x={0} y={top} width={imgW} height={imgH} preserveAspectRatio="none" style={{ imageRendering: pixelated ? 'pixelated' : 'auto' }} />
      )}
      {overlay && <g transform={`translate(0 ${top}) scale(${imgW / w} ${imgH / h})`}>{overlay}</g>}
      {cb && (
        <g>
          <defs>
            <linearGradient id={gradId} x1="0" x2="0" y1="1" y2="0">
              {Array.from({ length: 11 }, (_, i) => {
                const k = Math.round((i / 10) * 255);
                return <stop key={i} offset={i / 10} stopColor={`rgb(${cmap[k * 3]},${cmap[k * 3 + 1]},${cmap[k * 3 + 2]})`} />;
              })}
            </linearGradient>
          </defs>
          <rect x={imgW + 10} y={top} width={10} height={imgH} fill={`url(#${gradId})`} stroke="var(--border)" />
          <text x={imgW + 24} y={top + 9} className="tick">{Number(vmax.toPrecision(3))}</text>
          <text x={imgW + 24} y={top + imgH} className="tick">{Number(vmin.toPrecision(3))}</text>
          <text transform={`translate(${imgW + 52} ${top + imgH / 2}) rotate(90)`} className="tick" textAnchor="middle">{colorbarLabel}</text>
        </g>
      )}
      {note && <text x={imgW / 2} y={top + imgH + 15} className="tick" textAnchor="middle">{note}</text>}
    </svg>
  );
}
