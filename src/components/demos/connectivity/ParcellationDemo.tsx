/**
 * Parcellating real grey matter: geometric, spatially constrained Ward and unconstrained k-means parcels
 * fitted on one ds000228 slice and scored on held-out data (the same person's second half, or other people)
 * against the homogeneity that compact parcels of the same number get for free.
 */
import { useEffect, useMemo, useState } from 'react';
import { LinePlot, Segmented, fmt } from '../ui';
import { DATA_NOTE, Progress, signed, RUN_LABELS, SliceMap, useSlices, useThreeRuns } from './ConnSliceParts';
import {
  adjustedRand,
  geometricNull,
  homogeneity,
  meanBetweenR,
  nParcels,
  parcelSpread,
  parcellate,
  runChunked,
  splitHalf,
  type Labels,
  type ParcMethod,
  type SliceData,
} from '../../../lib/fmri/conn-parc';

export type ParcTest = 'half' | 'others';
const KS = [10, 20, 40, 80] as const;
const METHODS: { value: ParcMethod; label: string; color: string }[] = [
  { value: 'geometric', label: 'Geometric', color: 'var(--text-muted)' },
  { value: 'ward', label: 'Ward (contiguous)', color: 'var(--accent)' },
  { value: 'kmeans', label: 'k-means (time series)', color: 'var(--c-decide)' },
];

interface Score {
  lab: Labels;
  fitH: number;
  testH: number;
  ari: number;
  spread: number;
  betweenR: number;
  n: number;
}

/** Fit and test sets for participant p. */
function sets(d: SliceData, halves: [Float64Array[], Float64Array[]][], p: number, test: ParcTest) {
  if (test === 'half') return { fit: halves[p][0], tests: [halves[p][1]], repro: [halves[p][1]] };
  const others = [0, 1, 2].filter((q) => q !== p);
  return {
    fit: d.series[p],
    tests: others.map((q) => d.series[q]),
    repro: others.map((q) => d.series[q]),
  };
}

const scoreCache = new Map<string, Score>();
const nullCache = new Map<string, { mean: number; sd: number }>();

export function scoreOne(
  d: SliceData,
  halves: [Float64Array[], Float64Array[]][],
  method: ParcMethod,
  k: number,
  p: number,
  test: ParcTest,
): Score {
  const key = `${method}|${k}|${p}|${test}`;
  if (scoreCache.has(key)) return scoreCache.get(key)!;
  const s = sets(d, halves, p, test);
  const fitOn = (series: Float64Array[]) => parcellate(method, { series, pixels: d.pixels, nx: d.nx }, k, 1);
  const lab = fitOn(s.fit);
  const testH = s.tests.reduce((a, t) => a + homogeneity(t, lab), 0) / s.tests.length;
  const ari = s.repro.reduce((a, r) => a + adjustedRand(lab, fitOn(r)), 0) / s.repro.length;
  const out = {
    lab,
    fitH: homogeneity(s.fit, lab),
    testH,
    ari,
    spread: parcelSpread(lab, d.pixels, d.nx),
    betweenR: meanBetweenR(s.fit, lab),
    n: nParcels(lab),
  };
  scoreCache.set(key, out);
  return out;
}

export function nullOne(d: SliceData, halves: [Float64Array[], Float64Array[]][], k: number, p: number, test: ParcTest) {
  const key = `${k}|${p}|${test}`;
  if (nullCache.has(key)) return nullCache.get(key)!;
  const s = sets(d, halves, p, test);
  const parts = s.tests.map((t) => geometricNull(t, d.pixels, d.nx, k, 20));
  const out = {
    mean: parts.reduce((a, x) => a + x.mean, 0) / parts.length,
    sd: parts.reduce((a, x) => a + x.sd, 0) / parts.length,
  };
  nullCache.set(key, out);
  return out;
}

interface Curve {
  test: ParcTest;
  /** Held-out homogeneity averaged over the three participants: method → value per k. */
  lines: Record<ParcMethod, number[]>;
  fit: Record<ParcMethod, number[]>;
  nul: number[];
}
const curveCache = new Map<string, Curve>();

function* curveSteps(d: SliceData, halves: [Float64Array[], Float64Array[]][], test: ParcTest): Generator<number, Curve> {
  const lines = { geometric: [], ward: [], kmeans: [] } as Record<ParcMethod, number[]>;
  const fit = { geometric: [], ward: [], kmeans: [] } as Record<ParcMethod, number[]>;
  const nul: number[] = [];
  const total = KS.length * 4 * 3;
  let done = 0;
  for (const k of KS) {
    for (const m of METHODS) {
      let a = 0;
      let b = 0;
      for (let p = 0; p < 3; p++) {
        const sc = scoreOne(d, halves, m.value, k, p, test);
        a += sc.testH / 3;
        b += sc.fitH / 3;
        yield ++done / total;
      }
      lines[m.value].push(a);
      fit[m.value].push(b);
    }
    let a = 0;
    for (let p = 0; p < 3; p++) {
      a += nullOne(d, halves, k, p, test).mean / 3;
      yield ++done / total;
    }
    nul.push(a);
  }
  return { test, lines, fit, nul };
}

export default function ParcellationDemo() {
  const { runs, error } = useThreeRuns();
  const d = useSlices(runs, '24P+2P', 1);
  const [method, setMethod] = useState<ParcMethod>('ward');
  const [k, setK] = useState<'10' | '20' | '40' | '80'>('40');
  const [p, setP] = useState<'0' | '1' | '2'>('0');
  const [test, setTest] = useState<ParcTest>('half');
  const halves = useMemo(() => (d ? d.series.map(splitHalf) : null), [d]);
  const [score, setScore] = useState<{
    key: string;
    s: Score;
    nul: { mean: number; sd: number };
  } | null>(null);
  const [curveState, setCurve] = useState<Curve | null>(null);
  const [progress, setProgress] = useState(0);
  const key = `${method}|${k}|${p}|${test}`;

  useEffect(() => {
    if (!d || !halves) return;
    let live = true;
    const id = setTimeout(() => {
      const s = scoreOne(d, halves, method, Number(k), Number(p), test);
      const nul = nullOne(d, halves, Number(k), Number(p), test);
      if (live) setScore({ key, s, nul });
    }, 20);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [d, halves, key, method, k, p, test]);

  useEffect(() => {
    if (!d || !halves) return;
    if (curveCache.has(test)) {
      setCurve(curveCache.get(test)!);
      return;
    }
    setCurve(null);
    setProgress(0);
    let live = true;
    runChunked(
      curveSteps(d, halves, test),
      (v) => live && setProgress(Number(v)),
      40,
      () => !live,
    )
      .then((c) => {
        curveCache.set(test, c);
        if (live) setCurve(c);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [d, halves, test]);

  const s = score && score.key === key ? score : null;
  const curve = curveState && curveState.test === test ? curveState : null;
  const fitLabel = test === 'half' ? `${RUN_LABELS[Number(p)]}, first half` : RUN_LABELS[Number(p)];

  return (
    <div>
      <div className="demo-controls">
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented label="Method" options={METHODS.map(({ value, label }) => ({ value, label }))} value={method} onChange={setMethod} />
        </div>
        <Segmented
          label="Parcels"
          options={KS.map((v) => ({
            value: String(v) as '10',
            label: String(v),
          }))}
          value={k}
          onChange={setK}
        />
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Fit on"
            options={RUN_LABELS.map((l, i) => ({
              value: String(i) as '0',
              label: l,
            }))}
            value={p}
            onChange={setP}
          />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <Segmented
            label="Test on"
            options={[
              { value: 'half', label: 'Same person, second half' },
              { value: 'others', label: 'The other two people' },
            ]}
            value={test}
            onChange={setTest}
          />
        </div>
      </div>
      {error && <p className="demo-note">The data could not be loaded.</p>}
      {!error && !s && <Progress value={0} label={!runs ? 'Loading three real runs…' : 'Parcellating…'} />}
      {!error && s && d && (
        <>
          <div className="demo-pair">
            <SliceMap
              d={d}
              labels={s.s.lab}
              title={`${METHODS.find((m) => m.value === method)!.label}: ${s.s.n} parcels`}
              note={`fitted on: ${fitLabel}`}
              lr
            />
            <div className="demo-readout" style={{ display: 'block' }} data-testid="parc-readout">
              <div>
                homogeneity on the fitting data <b>{fmt(s.s.fitH, 2)}</b>
              </div>
              <div>
                homogeneity on held-out data <b>{s.s.testH.toFixed(3)}</b>
              </div>
              <div>
                geometric parcels, same number (20 random starts) <b>{s.nul.mean.toFixed(3)}</b> ± {s.nul.sd.toFixed(3)}
              </div>
              <div>
                held-out gain over geometric <b>{signed(s.s.testH - s.nul.mean)}</b>
              </div>
              <div>
                same method refitted on the {test === 'half' ? 'second half' : 'other people'}: adjusted Rand <b>{fmt(s.s.ari, 2)}</b>
              </div>
              <div>
                mean distance to parcel centre <b>{fmt(s.s.spread, 2)} mm</b>
              </div>
              <div>
                mean r between parcels <b>{fmt(s.s.betweenR, 2)}</b>
              </div>
            </div>
          </div>
          {!curve ? (
            <Progress value={progress} label="Scoring every method at 10, 20, 40 and 80 parcels on all three people…" />
          ) : (
            <LinePlot
              x={[...KS]}
              series={[
                ...METHODS.map((m) => ({
                  y: curve.lines[m.value],
                  label: m.label,
                  color: m.color,
                })),
                {
                  y: curve.nul,
                  label: 'geometric null',
                  color: 'var(--text)',
                  dashed: true,
                },
              ]}
              dots={METHODS.flatMap((m) =>
                curve.lines[m.value].map((y, i) => ({
                  x: KS[i],
                  y,
                  color: m.color,
                  r: 3,
                })),
              )}
              xLabel="number of parcels"
              yLabel="held-out homogeneity"
              height={230}
              title={`Held-out homogeneity, mean of the three people (${test === 'half' ? 'fit on first half, test on second' : 'fit on one person, test on the other two'})`}
            />
          )}
          {curve && (
            <table className="demo-table" data-testid="parc-curve">
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>parcels</th>
                  {KS.map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {METHODS.map((m) => (
                  <tr key={m.value}>
                    <td style={{ color: m.color }}>{m.label}: held-out (fit)</td>
                    {curve.lines[m.value].map((v, i) => (
                      <td key={i} style={{ textAlign: 'right' }}>
                        {v.toFixed(3)} <span style={{ color: 'var(--text-muted)' }}>({curve.fit[m.value][i].toFixed(2)})</span>
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td>geometric null</td>
                  {curve.nul.map((v, i) => (
                    <td key={i} style={{ textAlign: 'right' }}>
                      {v.toFixed(3)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          )}
          {curve && (
            <div className="demo-legend">
              {METHODS.map((m) => (
                <span key={m.value} style={{ ['--sw' as string]: m.color }}>
                  {m.label}
                </span>
              ))}
              <span style={{ ['--sw' as string]: 'var(--text)' }}>geometric null (dashed; mean of 20 random starts)</span>
            </div>
          )}
        </>
      )}
      <p className="demo-note">
        {DATA_NOTE} Only grey-matter voxels ({d ? d.pixels.length : '…'}) are parcellated, after 24 motion parameters, white-matter and CSF
        means and drift terms are regressed out. Geometric parcels are k-means on voxel positions and ignore the signal; Ward merges
        neighbouring voxels (within 1.5 voxels) whose time series are most alike; k-means on the time series groups voxels by signal alone,
        wherever they are. Homogeneity is the mean correlation between voxels of the same parcel, weighted by parcel size. Each half run is
        84 volumes (2.8 minutes).
      </p>
    </div>
  );
}
