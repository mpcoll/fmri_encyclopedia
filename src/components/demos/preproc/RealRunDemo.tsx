/**
 * Quality control on real data: one axial slice (4-mm voxels, z ≈ +12 mm in MNI space) of three
 * fMRIPrep-preprocessed runs from OpenNeuro ds000228, with the run's own confounds. The carpet plot,
 * DVARS and the tSNR map are recomputed in the browser for the chosen confound model.
 */
import { useEffect, useMemo, useState } from 'react';
import { Checkbox, Segmented, fmt } from '../ui';
import ImageView from '../ImageView';
import CarpetPlot from './CarpetPlot';
import { dvars, makeResidualizer, mean } from '../../../lib/fmri/preproc';

interface RunFile {
  id: string;
  participant: string;
  label: string;
  tr: number;
  nVol: number;
  nx: number;
  ny: number;
  voxels: number[];
  tissue: number[]; // 1 grey matter, 2 white matter, 3 CSF
  mean: number[];
  scale: number[];
  series: string;
  confounds: Record<string, (number | null)[]>;
}

interface Run extends RunFile {
  data: Float64Array[];
}

const RUNS = [
  { value: 'adult-low', label: 'Adult, little motion' },
  { value: 'child-moderate', label: 'Child, moderate' },
  { value: 'child-high', label: 'Child, a lot' },
] as const;
type RunId = (typeof RUNS)[number]['value'];
const FD_THR = 0.5;
const MAX_ROWS = 360;

function dataUrl(id: string) {
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  return `${base}demo-data/real-runs/${id}.json`;
}

function decode(f: RunFile): Run {
  const bin = atob(f.series);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const q = new Int16Array(bytes.buffer);
  const data = f.voxels.map((_, v) => {
    const out = new Float64Array(f.nVol);
    for (let t = 0; t < f.nVol; t++) out[t] = f.mean[v] + q[v * f.nVol + t] * f.scale[v];
    return out;
  });
  return { ...f, data };
}

const cache = new Map<string, Promise<Run>>();
function loadRun(id: string): Promise<Run> {
  if (!cache.has(id)) cache.set(id, fetch(dataUrl(id)).then((r) => r.json()).then(decode));
  return cache.get(id)!;
}

function column(run: Run, name: string): Float64Array {
  return Float64Array.from(run.confounds[name] ?? [], (v) => (v == null || !Number.isFinite(v) ? 0 : v));
}

export default function RealRunDemo() {
  const [id, setId] = useState<RunId>('child-moderate');
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState(false);
  const [view, setView] = useState<'raw' | 'clean'>('raw');
  const [hp, setHp] = useState(true);
  const [motion, setMotion] = useState<'0' | '6' | '24'>('24');
  const [wmcsf, setWmcsf] = useState(true);
  const [acc, setAcc] = useState(false);
  const [gsr, setGsr] = useState(false);
  const [spikes, setSpikes] = useState(false);

  useEffect(() => {
    let live = true;
    setError(false);
    loadRun(id)
      .then((r) => live && setRun(r))
      .catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [id]);

  const fd = useMemo(() => (run ? Array.from(column(run, 'framewise_displacement')) : []), [run]);
  const censored = useMemo(() => fd.map((f) => f > FD_THR), [fd]);

  const model = useMemo(() => {
    if (!run) return null;
    const n = run.nVol;
    const X: Float64Array[] = [new Float64Array(n).fill(1)];
    const names: string[] = [];
    if (hp) Object.keys(run.confounds).filter((k) => k.startsWith('cosine')).forEach((k) => (X.push(column(run, k)), names.push(k)));
    if (motion !== '0') {
      for (const k of ['trans_x', 'trans_y', 'trans_z', 'rot_x', 'rot_y', 'rot_z']) {
        const c = column(run, k);
        X.push(c);
        if (motion === '24') {
          const d = c.map((v, t) => (t ? v - c[t - 1] : 0));
          X.push(d, c.map((v) => v * v), d.map((v) => v * v));
        }
      }
    }
    if (wmcsf) X.push(column(run, 'white_matter'), column(run, 'csf'));
    if (acc) Object.keys(run.confounds).filter((k) => k.startsWith('a_comp_cor')).forEach((k) => X.push(column(run, k)));
    if (gsr) X.push(column(run, 'global_signal'));
    if (spikes)
      censored.forEach((c, t) => {
        if (!c) return;
        const s = new Float64Array(n);
        s[t] = 1;
        X.push(s);
      });
    // Standardize every column but the constant: confounds range from ~1e-6 (squared derivatives) to ~1e3
    // (global signal), which would make the normal equations look singular. Residuals are unchanged.
    const Xs = X.map((c, j) => {
      if (j === 0) return c;
      const m = mean(c);
      const sd = Math.sqrt(c.reduce((a, v) => a + (v - m) ** 2, 0) / c.length) || 1;
      return c.map((v) => (v - m) / sd);
    });
    return { X: Xs, names };
  }, [run, hp, motion, wmcsf, acc, gsr, spikes, censored]);

  const cleaned = useMemo(() => {
    if (!run || !model) return null;
    const res = makeResidualizer(model.X);
    return run.data.map((v) => {
      const m = mean(v);
      return res(v).map((x) => x + m);
    });
  }, [run, model]);

  const shown = run && (view === 'raw' || !cleaned ? run.data : cleaned);
  // Volumes removed by spike regressors are left out of the summaries (their residual is zero by construction).
  const keep = useMemo(() => (run ? Array.from({ length: run.nVol }, (_, t) => !(view === 'clean' && spikes && censored[t])) : []), [run, view, spikes, censored]);

  const carpet = useMemo(() => {
    if (!run || !shown) return null;
    const groups = [
      { key: 1, label: 'grey matter', color: 'var(--accent)' },
      { key: 2, label: 'white matter', color: 'var(--c-decide)' },
      { key: 3, label: 'CSF', color: 'var(--c-math)' },
    ];
    const total = run.voxels.length;
    const order: number[] = [];
    const out: { label: string; rows: number; color: string }[] = [];
    for (const g of groups) {
      const members = run.tissue.map((t, v) => (t === g.key ? v : -1)).filter((v) => v >= 0);
      if (!members.length) continue;
      const take = Math.min(members.length, Math.max(4, Math.round((members.length / total) * MAX_ROWS)));
      const picked = Array.from({ length: take }, (_, j) => members[Math.floor((j * members.length) / take)]);
      order.push(...picked);
      out.push({ label: g.label, rows: picked.length, color: g.color });
    }
    const cols = run.nVol;
    const data = new Float64Array(order.length * cols);
    order.forEach((v, r) => {
      const y = shown[v];
      const kept = Array.from(y).filter((_, t) => keep[t]);
      const m = mean(kept);
      const sd = Math.sqrt(kept.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, kept.length - 1)) || 1;
      for (let t = 0; t < cols; t++) data[r * cols + t] = keep[t] ? (y[t] - m) / sd : 0;
    });
    return { data, rows: order.length, cols, groups: out };
  }, [run, shown, keep]);

  const stats = useMemo(() => {
    if (!run || !shown) return null;
    const gm = run.data.filter((_, v) => run.tissue[v] === 1);
    const gmMean = mean(gm.map((y) => mean(y)));
    const dv = dvars(shown, run.nVol).map((v, t) => (keep[t] && (t === 0 || keep[t - 1]) ? (100 * v) / gmMean : 0));
    const map = new Float64Array(run.nx * run.ny);
    const gmT: number[] = [];
    // Unbiased noise estimate: divide the residual sum of squares by the degrees of freedom left, so that
    // adding regressors does not raise tSNR merely by fitting noise. Spike regressors remove a volume and a
    // regressor each, so they cancel out of the count.
    const nKept = keep.filter(Boolean).length;
    const nSpikes = run.nVol - nKept;
    const dfLeft = view === 'raw' || !model ? nKept - 1 : nKept - (model.X.length - nSpikes);
    run.voxels.forEach((pix, v) => {
      const y = Array.from(shown[v]).filter((_, t) => keep[t]);
      const m = mean(y);
      const sd = Math.sqrt(y.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, dfLeft));
      const ts = run.mean[v] / (sd || 1);
      map[pix] = ts;
      if (run.tissue[v] === 1) gmT.push(ts);
    });
    gmT.sort((a, b) => a - b);
    return { dv, map, gmTsnr: gmT[Math.floor(gmT.length / 2)] };
  }, [run, shown, keep, view, model]);

  const nRegressors = model ? model.X.length - 1 : 0;
  const loading = !run || run.id !== id;

  return (
    <div>
      <div className="demo-controls">
        <Segmented label="Participant" options={RUNS.map((r) => ({ value: r.value, label: r.label }))} value={id} onChange={setId} />
        <Segmented
          label="Show"
          options={[
            { value: 'raw', label: 'As preprocessed' },
            { value: 'clean', label: 'After confound regression' },
          ]}
          value={view}
          onChange={setView}
        />
      </div>
      {error && <p className="demo-note">The data could not be loaded.</p>}
      {!error && (loading || !carpet || !stats) && <p className="demo-note">Loading the run…</p>}
      {!error && !loading && carpet && stats && run && (
        <>
          <CarpetPlot
            traces={[
              { y: fd, label: 'FD', unit: 'mm', threshold: FD_THR, domain: [0, 3], color: 'var(--c-pitfall)' },
              { y: stats.dv, label: 'DVARS', unit: '%', domain: [0, 4], color: 'var(--accent)' },
            ]}
            carpet={carpet.data}
            rows={carpet.rows}
            cols={carpet.cols}
            groups={carpet.groups}
            tr={run.tr}
            vmin={-2.5}
            vmax={2.5}
            marked={view === 'clean' && spikes ? censored : undefined}
          />
          <div className="demo-row">
            <ImageView
              data={stats.map}
              w={run.nx}
              h={run.ny}
              colormap="hot"
              vmin={0}
              vmax={view === 'raw' ? 150 : 250}
              colorbarLabel="tSNR"
              title={view === 'raw' ? 'Temporal SNR, as preprocessed' : 'Temporal SNR after confound regression'}
              pixelated
            />
            <div className="demo-controls" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
              <span className="demo-sub">Confound model (used for &quot;after confound regression&quot;)</span>
              <Checkbox label="Cosine drift terms (128-s high-pass)" checked={hp} onChange={setHp} />
              <Segmented
                label="Motion parameters"
                options={[
                  { value: '0', label: 'None' },
                  { value: '6', label: '6' },
                  { value: '24', label: '24' },
                ]}
                value={motion}
                onChange={setMotion}
              />
              <Checkbox label="Mean white-matter and CSF signals" checked={wmcsf} onChange={setWmcsf} />
              <Checkbox label="aCompCor (first 5 components)" checked={acc} onChange={setAcc} />
              <Checkbox label="Global signal" checked={gsr} onChange={setGsr} />
              <Checkbox label={`Spike regressors (FD > ${FD_THR} mm)`} checked={spikes} onChange={setSpikes} />
            </div>
          </div>
          <div className="demo-readout">
            <span>
              median grey-matter tSNR <b>{fmt(stats.gmTsnr, 2)}</b>
            </span>
            <span>
              mean FD <b>{fmt(mean(fd), 2)} mm</b>
            </span>
            <span>
              volumes with FD &gt; {FD_THR} mm <b>{censored.filter(Boolean).length}</b> of {run.nVol}
            </span>
            <span>
              regressors <b>{nRegressors}</b> (degrees of freedom left {run.nVol - 1 - nRegressors})
            </span>
          </div>
        </>
      )}
      <p className="demo-note">
        Real data: one axial slice (z ≈ +12 mm, resampled to 4-mm voxels) of three 5.6-minute movie-watching runs (TR 2 s) from
        OpenNeuro ds000228 (Richardson et al., 2018), preprocessed with fMRIPrep 21.0.2 by the OpenNeuro preprocessing team and shown in MNI space with
        each run&apos;s own confounds file. Voxels are labelled by fMRIPrep&apos;s segmentation; rows of the carpet are a sample of the
        slice&apos;s voxels, each z-scored. DVARS is computed from the displayed data, as a percentage of the grey-matter mean. Volumes
        removed by spike regressors are shaded and left out of DVARS and tSNR. After confound regression, tSNR uses the residual
        variance divided by the degrees of freedom left, so that it does not rise just because more regressors are fitted. Released under
        the PDDL.
      </p>
    </div>
  );
}
