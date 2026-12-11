/** Four acquisition protocols side by side, in typical cortex and in a region with short T2* and strong field gradients. */
import { useState } from 'react';
import { Segmented, fmt } from '../ui';
import { sensitivity, type Protocol } from '../../../lib/fmri/acq';

const PROTOCOLS: { id: string; name: string; desc: string; p: Protocol }[] = [
  { id: 'sb', name: 'Single-band', desc: '3 T · 3 mm · TE 30 ms', p: { field: 3, voxel: 3, te: 30 } },
  { id: 'mb', name: 'Multiband, high resolution', desc: '3 T · 2 mm · MB 8 · partial Fourier 6/8', p: { field: 3, voxel: 2, te: 33, mb: 8, pf: 0.75 } },
  { id: 'me', name: 'Multiband multi-echo', desc: '3 T · 2.5 mm · MB 3 · ×2 in-plane · 3 echoes', p: { field: 3, voxel: 2.5, te: 12, mb: 3, R: 2, echoes: 3 } },
  { id: 'hf', name: '7 T, high resolution', desc: '7 T · 1.5 mm · MB 2 · ×3 in-plane · TE 22 ms', p: { field: 7, voxel: 1.5, te: 22, mb: 2, R: 3 } },
];

const REGIONS = {
  cortex: { label: 'Typical cortex' },
  ofc: { label: 'Orbitofrontal cortex' },
} as const;

function Bar(props: { value: number; max: number; color: string }) {
  const w = Math.max(0, Math.min(1, props.value / props.max));
  return (
    <div style={{ height: 8, background: 'var(--border)', borderRadius: 4, overflow: 'hidden', margin: '2px 0 8px' }}>
      <div style={{ width: `${100 * w}%`, height: '100%', background: props.color }} />
    </div>
  );
}

export default function ProtocolArenaDemo() {
  const [region, setRegion] = useState<keyof typeof REGIONS>('cortex');
  const rows = PROTOCOLS.map((pr) => {
    const f = pr.p.field;
    // Orbitofrontal: T2* about 40% of typical grey matter and a through-slice gradient of ~3 Hz/mm per tesla.
    const opts = region === 'ofc' ? { t2s: (f === 7 ? 28 : 50) * 0.4, gradHzPerMm: 3 * f } : {};
    const s = sensitivity(pr.p, opts);
    const t = s.timing;
    const vols = 3600 / t.tr;
    const gbPerHour = (t.matrix * t.matrix * t.nSlices * vols * 2) / 1e9;
    return { ...pr, s, t, gbPerHour };
  });
  const maxMin = Math.max(...rows.map((r) => r.s.perMinute));
  const maxT = Math.max(...rows.map((r) => r.s.tsnr));

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Region"
          options={[
            { value: 'cortex', label: REGIONS.cortex.label },
            { value: 'ofc', label: REGIONS.ofc.label },
          ]}
          value={region}
          onChange={setRegion}
        />
      </div>
      <div className="arena-grid">
        {rows.map((r) => (
          <div key={r.id} className="arena-card">
            <h4>{r.name}</h4>
            <p className="demo-note" style={{ marginTop: 0 }}>{r.desc}</p>
            <div className="demo-readout" style={{ display: 'block' }}>
              <div>
                TR <b>{fmt(r.t.tr, 3)} s</b> · voxel <b>{fmt(r.p.voxel ** 3, 2)} mm³</b>
              </div>
              <div>
                temporal SNR <b>{fmt(r.s.tsnr, 2)}</b>
              </div>
              <Bar value={r.s.tsnr} max={maxT} color="var(--c-decide)" />
              <div>
                BOLD sensitivity per minute <b>{fmt(r.s.perMinute, 2)}</b>
              </div>
              <Bar value={r.s.perMinute} max={maxMin} color="var(--accent)" />
              {region === 'ofc' && (
                <div>
                  signal left after dropout <b>{Math.round(100 * r.s.dropout)} %</b>
                </div>
              )}
              <div>
                displacement near the sinuses <b>{fmt(r.s.distortion, 2)} mm</b>
              </div>
              <div>
                data <b>{fmt(r.gbPerHour, 2)} GB/hour</b>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="demo-note">
        The same simplified model as on the acquisition pages: whole-brain coverage, Ernst flip angle, physiological noise
        proportional to the signal with a 2-s correlation time, illustrative g-factors. Sensitivity per minute is for one voxel; it
        does not reward the finer spatial detail of small voxels, which is often the point of choosing them. The orbitofrontal
        setting shortens T2* to 40 % of typical cortex and adds a through-slice field gradient that grows with field strength.
      </p>
    </div>
  );
}
