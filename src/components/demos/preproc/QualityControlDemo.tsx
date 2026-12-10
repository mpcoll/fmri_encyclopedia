/** Quality control: a carpet plot with framewise displacement and DVARS, and the tSNR map, for a run with switchable artifacts. */
import { useMemo, useState } from 'react';
import { Checkbox, Segmented, fmt } from '../ui';
import ImageView from '../ImageView';
import CarpetPlot from './CarpetPlot';
import { carpetRows, simulateRun } from '../../../lib/fmri/runsim';
import { cosineDrift, constant } from '../../../lib/fmri/glm';
import { dvars, makeResidualizer, mean, std } from '../../../lib/fmri/preproc';

const FD_THR = 0.5;

export default function QualityControlDemo() {
  const [moves, setMoves] = useState(true);
  const [breaths, setBreaths] = useState(false);
  const [spike, setSpike] = useState(false);
  const [drift, setDrift] = useState(true);
  const [view, setView] = useState<'raw' | 'clean'>('raw');

  const run = useMemo(
    () =>
      simulateRun({
        seed: 11,
        bursts: moves ? [{ vol: 48, mm: 0.7 }, { vol: 118, mm: 1.6 }, { vol: 171, mm: 0.5 }] : [],
        breaths: breaths ? [80, 150] : [],
        spike: spike ? 135 : null,
        drift: drift ? 0.06 : 0.005,
      }),
    [moves, breaths, spike, drift],
  );

  const cleaned = useMemo(() => {
    const n = run.nVol;
    const col = (a: number[]) => Float64Array.from(a);
    const deriv = (a: number[]) => Float64Array.from(a, (v, t) => (t ? v - a[t - 1] : 0));
    const X = [constant(n), ...cosineDrift(n, run.tr, 1 / 128)];
    for (const a of [run.dx, run.dy]) {
      const c = col(a);
      const d = deriv(a);
      X.push(c, d, c.map((v) => v * v), d.map((v) => v * v));
    }
    run.fd.forEach((f, t) => {
      if (f > FD_THR) {
        const s = new Float64Array(n);
        s[t] = 1;
        X.push(s);
      }
    });
    const res = makeResidualizer(X);
    return run.series.map((v) => {
      const r = res(v);
      const m = mean(v);
      return r.map((x) => x + m);
    });
  }, [run]);

  const data = view === 'raw' ? run.series : cleaned;
  const carpet = useMemo(() => carpetRows(run, data), [run, data]);
  const gmMean = mean(run.series.filter((_, k) => run.tissue[k] === 'gm').map((v) => mean(v)));
  const dv = useMemo(() => dvars(data, run.nVol).map((v) => (100 * v) / gmMean), [data, run, gmMean]);
  const tsnrMap = useMemo(() => {
    const out = new Float64Array(run.n * run.n);
    data.forEach((v, k) => (out[run.idx[k]] = mean(run.series[k]) / std(v)));
    return out;
  }, [data, run]);
  const gmTsnr = (() => {
    const v = run.idx.map((i, k) => (run.tissue[k] === 'gm' ? tsnrMap[i] : NaN)).filter(Number.isFinite).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  })();
  const nHigh = run.fd.filter((f) => f > FD_THR).length;

  return (
    <div>
      <CarpetPlot
        traces={[
          { y: run.fd, label: 'FD', unit: 'mm', threshold: FD_THR, domain: [0, 2], color: 'var(--c-pitfall)' },
          { y: dv, label: 'DVARS', unit: '%', domain: [0, 6], color: 'var(--accent)' },
        ]}
        carpet={carpet.data}
        rows={carpet.rows}
        cols={carpet.cols}
        groups={carpet.groups}
        tr={run.tr}
      />
      <div className="demo-row">
        <ImageView data={tsnrMap} w={run.n} h={run.n} colormap="hot" vmin={0} vmax={120} colorbarLabel="tSNR" title={view === 'raw' ? 'Temporal SNR (raw)' : 'Temporal SNR (after denoising)'} pixelated />
        <div>
          <div className="demo-controls" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <Checkbox label="Head movements" checked={moves} onChange={setMoves} />
            <Checkbox label="Deep breaths" checked={breaths} onChange={setBreaths} />
            <Checkbox label="RF spike" checked={spike} onChange={setSpike} />
            <Checkbox label="Strong scanner drift" checked={drift} onChange={setDrift} />
            <Segmented
              label="Show"
              options={[
                { value: 'raw', label: 'Raw' },
                { value: 'clean', label: 'After denoising' },
              ]}
              value={view}
              onChange={setView}
            />
          </div>
        </div>
      </div>
      <div className="demo-readout">
        <span>
          median grey-matter tSNR <b>{fmt(gmTsnr, 2)}</b>
        </span>
        <span>
          mean FD <b>{fmt(mean(run.fd), 2)} mm</b>
        </span>
        <span>
          volumes with FD &gt; {FD_THR} mm <b>{nHigh}</b>
        </span>
      </div>
      <p className="demo-note">
        A simulated 400-s run on a real 2D brain slice (MNI152 template) (in-plane translations only). Rows of the carpet are voxels, each z-scored, grouped by
        tissue; columns are volumes. Denoising here regresses out cosine drift, the translations with their derivatives and squares,
        and one regressor per volume with FD above {FD_THR} mm. Amplitudes are illustrative.
      </p>
    </div>
  );
}
