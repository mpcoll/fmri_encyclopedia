/**
 * Sliding-window connectivity on real ds000228 runs, against a stationary null: 19 multivariate
 * phase-randomized surrogates keep every region's spectrum and the static correlations but no change of
 * coupling over time. Shows how much of the apparent variability is expected anyway, and how it follows head
 * motion when the data are only detrended.
 */
import { useMemo, useState } from 'react';
import { LinePlot, Segmented, Slider, fmt } from '../ui';
import { GroupLoading, useRealGroup } from '../preproc/RealGroupParts';
import { Progress, Wide, useSteps, type Steps } from './NetParts';
import { pearson, phaseRandomize, sd, slidingCorr, slidingMean, standardizeSeries, windowedSd } from '../../../lib/fmri/conn-net';
import { realClean, type RealGroup, type RealModel } from '../../../lib/fmri/realgroup';

const WHO = {
  low: { id: 'sub-pixar129', label: 'Adult, little motion' },
  moderate: { id: 'sub-pixar047', label: 'Child, moderate' },
  high: { id: 'sub-pixar012', label: 'Child, a lot' },
} as const;
type Who = keyof typeof WHO;
const PAIRS = {
  som: { i: 26, j: 29, label: 'Somatomotor L–R' },
  vis: { i: 33, j: 39, label: 'Visual L–R' },
  dmn: { i: 2, j: 3, label: 'Default parietal–frontal' },
} as const;
type PairId = keyof typeof PAIRS;
const N_SURR = 19;

interface Prepared {
  x: Float64Array[];
  surr: Float64Array[][];
}

function prepareSteps(g: RealGroup, id: string, model: RealModel): Steps<Prepared> {
  return (function* () {
    const s = g.subjects.find((v) => v.id === id)!;
    const x = standardizeSeries(realClean(s, model));
    const surr: Float64Array[][] = [];
    for (let k = 0; k < N_SURR; k++) {
      surr.push(phaseRandomize(x, k + 1));
      yield (k + 1) / N_SURR;
    }
    return { x, surr };
  })();
}

interface WholeBrain {
  exceed: number;
  sdReal: number;
  sdNull: number;
  fdCoupling: number;
}

function wholeBrainSteps(g: RealGroup, p: Prepared, fd: number[], win: number): Steps<WholeBrain> {
  return (function* () {
    const real = windowedSd(p.x, g.edges, win);
    const nullMax = real.map(() => -Infinity);
    let nullSum = 0;
    for (const [k, y] of p.surr.entries()) {
      windowedSd(y, g.edges, win).forEach((v, e) => {
        nullMax[e] = Math.max(nullMax[e], v);
        nullSum += v;
      });
      yield (k + 1) / (p.surr.length + 1);
    }
    const nW = p.x[0].length - win + 1;
    const meanR = new Array(nW).fill(0);
    for (const e of g.edges) slidingCorr(p.x[e.i], p.x[e.j], win).forEach((v, w) => (meanR[w] += v / g.edges.length));
    return {
      exceed: real.filter((v, e) => v > nullMax[e]).length / real.length,
      sdReal: real.reduce((a, b) => a + b, 0) / real.length,
      sdNull: nullSum / (real.length * p.surr.length),
      fdCoupling: pearson(slidingMean(fd, win), meanR),
    };
  })();
}

export default function DynamicFcDemo() {
  const { group, error } = useRealGroup();
  const [who, setWho] = useState<Who>('moderate');
  const [pair, setPair] = useState<PairId>('som');
  const [win, setWin] = useState(30);
  const [model, setModel] = useState<RealModel>('24P+2P');
  const id = WHO[who].id;
  const { value: prep, progress: p1 } = useSteps(group ? `dynprep|${id}|${model}` : null, () => prepareSteps(group!, id, model));
  const subj = group?.subjects.find((s) => s.id === id);
  const { value: wb, progress: p2 } = useSteps(prep && subj ? `dynwb|${id}|${model}|${win}` : null, () =>
    wholeBrainSteps(group!, prep!, subj!.fd, win),
  );
  const pairData = useMemo(() => {
    if (!prep) return null;
    const { i, j } = PAIRS[pair];
    const real = slidingCorr(prep.x[i], prep.x[j], win);
    const surr = prep.surr.map((y) => slidingCorr(y[i], y[j], win));
    const lo = real.map((_, w) => Math.min(...surr.map((s) => s[w])));
    const hi = real.map((_, w) => Math.max(...surr.map((s) => s[w])));
    const sdR = sd(real);
    const sdS = surr.map(sd);
    return {
      real,
      lo,
      hi,
      sdR,
      sdNull: sdS.reduce((a, b) => a + b, 0) / sdS.length,
      rank: sdS.filter((v) => v < sdR).length,
      static: pearson(prep.x[i], prep.x[j]),
    };
  }, [prep, pair, win]);
  if (!group || !subj) return <GroupLoading error={error} />;

  const tr = group.tr;
  const tWin = pairData ? pairData.real.map((_, w) => (w + win / 2) * tr) : [];
  const fdWin = slidingMean(subj.fd, win);
  const fdMax = Math.max(0.2, ...fdWin);
  return (
    <div>
      <div className="demo-controls">
        <Wide>
          <Segmented
            label="Participant"
            options={(Object.keys(WHO) as Who[]).map((value) => ({
              value,
              label: WHO[value].label,
            }))}
            value={who}
            onChange={setWho}
          />
        </Wide>
        <Segmented
          label="Confound model"
          options={[
            { value: 'drift' as RealModel, label: 'Drift only' },
            { value: '24P+2P' as RealModel, label: '24P + WM/CSF' },
          ]}
          value={model}
          onChange={setModel}
        />
        <Wide>
          <Segmented
            label="Region pair"
            options={(Object.keys(PAIRS) as PairId[]).map((value) => ({
              value,
              label: PAIRS[value].label,
            }))}
            value={pair}
            onChange={setPair}
          />
        </Wide>
        <Slider label="Window" value={win} min={10} max={80} step={5} format={(v) => `${v} volumes (${v * tr} s)`} onChange={setWin} />
      </div>
      {!pairData ? (
        <Progress progress={p1} what="Making 19 phase-randomized surrogates…" />
      ) : (
        <>
          <LinePlot
            x={tWin}
            series={[
              { y: pairData.hi, color: 'var(--text-muted)', dashed: true },
              { y: pairData.lo, color: 'var(--text-muted)', dashed: true },
              { y: pairData.real, color: 'var(--accent)' },
              {
                y: fdWin.map((v) => -1 + (0.5 * v) / fdMax),
                color: 'var(--c-pitfall)',
              },
            ]}
            xDomain={[0, subj.nVol * tr]}
            yDomain={[-1, 1]}
            height={260}
            xLabel="Window centre (s)"
            yLabel="Windowed r"
            title={`${PAIRS[pair].label}: whole-run r = ${fmt(pairData.static, 2)}`}
          />
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: 'var(--accent)' }}>windowed correlation</span>
            <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>range of 19 stationary surrogates</span>
            <span style={{ ['--sw' as string]: 'var(--c-pitfall)' }}>FD in the window (bottom band, max {fmt(fdMax, 2)} mm)</span>
          </div>
          <div className="demo-readout">
            <span>
              this pair: SD over windows <b>{fmt(pairData.sdR, 2)}</b> vs <b>{fmt(pairData.sdNull, 2)}</b> in surrogates (above{' '}
              {pairData.rank} of 19)
            </span>
            {wb ? (
              <>
                <span>
                  all 780 edges: SD <b>{fmt(wb.sdReal, 2)}</b> vs <b>{fmt(wb.sdNull, 2)}</b>; <b>{Math.round(100 * wb.exceed)} %</b> above
                  every surrogate (5 % expected by chance)
                </span>
                <span>
                  mean windowed r vs windowed FD: r = <b>{fmt(wb.fdCoupling, 2)}</b>
                </span>
              </>
            ) : (
              <span>all 780 edges: computing… {Math.round(100 * p2)} %</span>
            )}
          </div>
        </>
      )}
      <p className="demo-note">
        {subj.id}: {subj.group === 'adult' ? 'adult' : `child aged ${fmt(subj.age, 2)}`}, mean FD {fmt(subj.meanFd, 2)} mm, {subj.nVol}{' '}
        volumes (TR {tr} s) of film watching from ds000228, not rest. Surrogates add the same random phase to every region at each frequency
        (multivariate phase randomization), so they share the data&apos;s spectra and static correlations but are stationary by
        construction.
      </p>
    </div>
  );
}
