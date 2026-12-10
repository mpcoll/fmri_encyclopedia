/** A region-by-region correlation matrix with the four simulated networks outlined. */
import ImageView from '../ImageView';
import { N_ROI, NETWORKS, ROIS, edgeMatrix } from '../../../lib/fmri/connectivity';

const bounds = ROIS.map((r, i) => (i > 0 && r.net !== ROIS[i - 1].net ? i : -1)).filter((i) => i > 0);

export default function FcMatrix(props: { edges: number[]; title: string; note?: string; vmax?: number }) {
  const v = props.vmax ?? 0.8;
  return (
    <ImageView
      data={edgeMatrix(props.edges, NaN)}
      w={N_ROI}
      h={N_ROI}
      colormap="rdbu"
      vmin={-v}
      vmax={v}
      colorbarLabel="r"
      title={props.title}
      note={props.note}
      pixelated
      overlay={
        <g>
          {bounds.map((b) => (
            <g key={b}>
              <line x1={b} x2={b} y1={0} y2={N_ROI} stroke="var(--text)" strokeWidth={0.06} />
              <line y1={b} y2={b} x1={0} x2={N_ROI} stroke="var(--text)" strokeWidth={0.06} />
            </g>
          ))}
          {NETWORKS.map((n, k) => {
            const i0 = ROIS.findIndex((r) => r.net === k);
            return <rect key={n.name} x={-0.0} y={i0} width={0.25} height={4} fill={n.color} />;
          })}
        </g>
      }
    />
  );
}

/** Legend for the networks. */
export function NetworkLegend() {
  return (
    <div className="demo-legend">
      {NETWORKS.map((n) => (
        <span key={n.name} style={{ ['--sw' as string]: n.color }}>
          {n.name}
        </span>
      ))}
    </div>
  );
}
