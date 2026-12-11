/**
 * Random field theory on simulated 2-D Gaussian fields of known smoothness: the Euler characteristic of the
 * excursion set, its expected value, and the family-wise error threshold from random field theory compared with
 * Bonferroni and with the empirical 95th percentile of the maximum over many simulated fields.
 */
import { useEffect, useMemo, useState } from 'react';
import ImageView from '../ImageView';
import { LinePlot, Slider } from '../ui';
import { McLoading, pct, useChunkedRun } from './McParts';
import { rng } from '../../../lib/fmri/glm';
import { maxOf, quantile } from '../../../lib/fmri/groupstats';
import { bonferroniZ, eulerCharacteristic, expectedEC2D, resels2D, rftThreshold, smoothField } from '../../../lib/fmri/group-mc';

const L = 64;
const NF = 200;
const UGRID = [1, 1.5, 2, 2.5, 3, 3.5, 4];
const FWHMS = Array.from({ length: 16 }, (_, i) => i + 1);

interface Sim {
  maxes: number[];
  ec: number[]; // mean observed EC at UGRID
  example: Float64Array;
}

export default function McRftDemo() {
  const [fwhm, setFwhm] = useState(6);
  const [u, setU] = useState(2.5);
  const [cache, setCache] = useState<Record<number, Sim>>({});
  const run = useChunkedRun();

  useEffect(() => {
    if (cache[fwhm]) return;
    const { randn } = rng(500 + fwhm);
    const maxes: number[] = [];
    const ec = new Array(UGRID.length).fill(0);
    let example: Float64Array | null = null;
    run.start(
      NF,
      (i) => {
        const f = smoothField(L, fwhm, randn);
        if (i === 0) example = f;
        maxes.push(maxOf(f));
        UGRID.forEach((uu, j) => (ec[j] += eulerCharacteristic(f, L, uu) / NF));
      },
      () => setCache((c) => ({ ...c, [fwhm]: { maxes, ec, example: example! } })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fwhm]);

  const zB = useMemo(() => bonferroniZ(L * L), []);
  const rftCurve = useMemo(() => FWHMS.map((f) => rftThreshold(L, f)), []);
  const sim = cache[fwhm];
  const uR = rftCurve[fwhm - 1];
  const res = resels2D(L, fwhm);

  const exampleStats = useMemo(() => {
    if (!sim) return null;
    const f = sim.example;
    const overlay: { i: number; j: number }[] = [];
    for (let i = 0; i < L; i++) for (let j = 0; j < L; j++) if (f[i * L + j] > u) overlay.push({ i, j });
    return { overlay, ec: eulerCharacteristic(f, L, u) };
  }, [sim, u]);

  const empirical = FWHMS.map((f) => (cache[f] ? quantile(cache[f].maxes, 0.95) : NaN));
  const uFine = Array.from({ length: 61 }, (_, i) => 1 + i * 0.05);

  return (
    <div>
      <div className="demo-controls">
        <Slider label="Smoothness (FWHM)" value={fwhm} min={1} max={16} step={1} unit="pixels" onChange={setFwhm} />
        <Slider label="Threshold u for the example" value={u} min={1} max={4.5} step={0.1} format={(v) => v.toFixed(1)} onChange={setU} />
      </div>
      {!sim || !exampleStats ? (
        <McLoading error={null} />
      ) : (
        <>
          <div className="demo-row">
            <div>
              <ImageView
                data={sim.example}
                w={L}
                h={L}
                colormap="rdbu"
                vmin={-3.5}
                vmax={3.5}
                pixelated
                title={`One simulated field, ${L} × ${L}, FWHM ${fwhm}`}
                overlay={exampleStats.overlay.map(({ i, j }) => (
                  <rect key={`${i}-${j}`} x={j} y={i} width={1} height={1} fill="#ffd400" opacity={0.85} />
                ))}
                colorbarLabel="z"
              />
              <p className="demo-note">
                Yellow: pixels above u = {u.toFixed(1)}. Euler characteristic of this field <b>{exampleStats.ec}</b>; expected over fields{' '}
                <b>{expectedEC2D(u, L, fwhm).toFixed(2)}</b>.
              </p>
            </div>
            <div>
              <LinePlot
                title="Expected and observed Euler characteristic"
                x={uFine}
                series={[{ y: uFine.map((x) => expectedEC2D(x, L, fwhm)), label: 'Random field theory', color: 'var(--accent)' }]}
                dots={UGRID.map((x, j) => ({ x, y: sim.ec[j], color: 'var(--c-pitfall)' }))}
                xLabel="threshold u"
                yLabel="Euler characteristic"
                width={420}
                height={220}
              />
              <p className="demo-note">
                Dots: mean over {NF} simulated fields. At high thresholds the Euler characteristic is about the number of blobs, and its
                expectation is about the probability that any pixel exceeds u.
              </p>
            </div>
          </div>
          <LinePlot
            title="One-sided FWE threshold (α = 0.05) for 4096 pixels"
            x={FWHMS}
            series={[
              { y: FWHMS.map(() => zB), label: 'Bonferroni', dashed: true, color: 'var(--text-muted)' },
              { y: rftCurve, label: 'Random field theory', color: 'var(--accent)' },
            ]}
            dots={FWHMS.filter((f) => cache[f]).map((f) => ({ x: f, y: empirical[f - 1], color: 'var(--c-pitfall)' }))}
            vlines={[{ x: fwhm }]}
            yDomain={[2, 5]}
            xLabel="smoothness, FWHM (pixels)"
            yLabel="z threshold"
            width={600}
            height={230}
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>Random field theory</span>
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>Bonferroni (dashed)</span>
            <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>Dots: 95th percentile of the maximum over {NF} simulated fields</span>
          </div>
          <div className="demo-readout">
            <span>
              resels <b>{res[2].toFixed(0)}</b>
            </span>
            <span>
              Bonferroni z <b>{zB.toFixed(2)}</b>, FWE on simulations <b>{pct(sim.maxes.filter((m) => m > zB).length / NF, 1)}</b>
            </span>
            <span>
              Random field theory z <b>{uR.toFixed(2)}</b>, FWE <b>{pct(sim.maxes.filter((m) => m > uR).length / NF, 1)}</b>
            </span>
            <span>
              Empirical z <b>{empirical[fwhm - 1].toFixed(2)}</b>
            </span>
          </div>
        </>
      )}
      {run.progress !== null && (
        <p className="demo-note">
          Simulating {NF} fields… {Math.round(run.progress * 100)} %
        </p>
      )}
    </div>
  );
}
