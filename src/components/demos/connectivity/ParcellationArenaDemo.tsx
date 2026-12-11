/**
 * Parcellation arena on real data: four ways to cut the same grey-matter slice into k parcels, each scored on
 * data it never saw (the second half of each person's run) for homogeneity, gain over geometric parcels,
 * reproducibility, compactness and distinctness.
 */
import { useEffect, useMemo, useState } from 'react';
import { Segmented, fmt } from '../ui';
import ArenaBar from '../preproc/ArenaBar';
import { DATA_NOTE, Progress, signed, SliceMap, useSlices, useThreeRuns } from './ConnSliceParts';
import {
  adjustedRand,
  clusteringAtDensity,
  corrMatrix,
  parcelSeries,
  concatRuns,
  geometricNull,
  geometricParcels,
  homogeneity,
  kmeansParcels,
  meanBetweenR,
  parcelSpread,
  runChunked,
  splitHalf,
  wardParcels,
  type Labels,
  type SliceData,
} from '../../../lib/fmri/conn-parc';

type ArenaId = 'geometric' | 'ward' | 'kmeans' | 'group';
const CARDS: { id: ArenaId; label: string; detail: string; color: string }[] = [
  {
    id: 'geometric',
    label: 'Geometric',
    detail: 'k-means on voxel positions: compact, ignores the signal (stands in for an atlas drawn without these data).',
    color: 'var(--text-muted)',
  },
  {
    id: 'ward',
    label: 'Individual Ward',
    detail: 'Contiguous parcels fitted on the first half of the same person’s run.',
    color: 'var(--accent)',
  },
  {
    id: 'kmeans',
    label: 'Individual k-means',
    detail: 'Clusters of similar time series from the first half, with no spatial constraint.',
    color: 'var(--c-decide)',
  },
  {
    id: 'group',
    label: 'Group Ward atlas',
    detail: 'Ward fitted on the other two people’s full runs, then applied to this person.',
    color: 'var(--c-choose)',
  },
];

interface CardScore {
  testH: number;
  gain: number;
  ari: number | null;
  spread: number;
  betweenR: number;
  /** Clustering coefficient of the held-out parcel network at 20 % density. */
  clustering: number;
  /** Labels for the first person (for the map). */
  lab: Labels;
}
interface ArenaResult {
  k: number;
  cards: Record<ArenaId, CardScore>;
  nul: number;
}
const cache = new Map<number, ArenaResult>();

function* arenaSteps(d: SliceData, k: number): Generator<number, ArenaResult> {
  const halves = d.series.map(splitHalf);
  const P = 3;
  const total = P * 6 + 3;
  let done = 0;
  const acc: Record<
    ArenaId,
    {
      testH: number;
      ari: number;
      spread: number;
      betweenR: number;
      clustering: number;
      lab: Labels | null;
    }
  > = {
    geometric: {
      testH: 0,
      ari: 0,
      spread: 0,
      betweenR: 0,
      clustering: 0,
      lab: null,
    },
    ward: {
      testH: 0,
      ari: 0,
      spread: 0,
      betweenR: 0,
      clustering: 0,
      lab: null,
    },
    kmeans: {
      testH: 0,
      ari: 0,
      spread: 0,
      betweenR: 0,
      clustering: 0,
      lab: null,
    },
    group: {
      testH: 0,
      ari: 0,
      spread: 0,
      betweenR: 0,
      clustering: 0,
      lab: null,
    },
  };
  let nul = 0;
  const groupLabs: Labels[] = [];
  const geo = geometricParcels(d.pixels, d.nx, k, 1);
  for (let p = 0; p < P; p++) {
    const [first, second] = halves[p];
    const labs: Record<ArenaId, Labels> = {
      geometric: geo,
      ward: wardParcels(first, d.pixels, d.nx, k),
      kmeans: kmeansParcels(first, k, 1),
      group: wardParcels(concatRuns([0, 1, 2].filter((q) => q !== p).map((q) => d.series[q])), d.pixels, d.nx, k),
    };
    yield ++done / total;
    groupLabs.push(labs.group);
    const wardSecond = wardParcels(second, d.pixels, d.nx, k);
    const kmSecond = kmeansParcels(second, k, 1);
    yield ++done / total;
    for (const c of CARDS) {
      const a = acc[c.id];
      a.testH += homogeneity(second, labs[c.id]) / P;
      a.spread += parcelSpread(labs[c.id], d.pixels, d.nx) / P;
      a.betweenR += meanBetweenR(second, labs[c.id]) / P;
      const ps = parcelSeries(second, labs[c.id]);
      a.clustering += clusteringAtDensity(corrMatrix(ps), ps.length, 0.2) / P;
      if (p === 0) a.lab = labs[c.id];
      yield ++done / total;
    }
    acc.ward.ari += adjustedRand(labs.ward, wardSecond) / P;
    acc.kmeans.ari += adjustedRand(labs.kmeans, kmSecond) / P;
    nul += geometricNull(second, d.pixels, d.nx, k, 20).mean / P;
    yield ++done / total;
  }
  acc.group.ari =
    (adjustedRand(groupLabs[0], groupLabs[1]) + adjustedRand(groupLabs[0], groupLabs[2]) + adjustedRand(groupLabs[1], groupLabs[2])) / 3;
  const cards = Object.fromEntries(
    CARDS.map((c) => {
      const a = acc[c.id];
      return [
        c.id,
        {
          testH: a.testH,
          gain: a.testH - nul,
          ari: c.id === 'geometric' ? null : a.ari,
          spread: a.spread,
          betweenR: a.betweenR,
          clustering: a.clustering,
          lab: a.lab!,
        },
      ];
    }),
  ) as Record<ArenaId, CardScore>;
  return { k, cards, nul };
}

export default function ParcellationArenaDemo() {
  const { runs, error } = useThreeRuns();
  const d = useSlices(runs, '24P+2P', 1);
  const [k, setK] = useState<'20' | '40' | '80'>('40');
  const [resState, setRes] = useState<ArenaResult | null>(null);
  const res = resState && resState.k === Number(k) ? resState : null;
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!d) return;
    const kk = Number(k);
    if (cache.has(kk)) {
      setRes(cache.get(kk)!);
      return;
    }
    setRes(null);
    setProgress(0);
    let live = true;
    runChunked(
      arenaSteps(d, kk),
      (v) => live && setProgress(Number(v)),
      40,
      () => !live,
    )
      .then((r) => {
        cache.set(kk, r);
        if (live) setRes(r);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [d, k]);

  const best = useMemo(
    () => (res ? CARDS.reduce((b, c) => (res.cards[c.id].testH > res.cards[b.id].testH ? c : b), CARDS[0]).id : null),
    [res],
  );

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Parcels"
          options={[
            { value: '20', label: '20' },
            { value: '40', label: '40' },
            { value: '80', label: '80' },
          ]}
          value={k}
          onChange={setK}
        />
      </div>
      {error && <p className="demo-note">The data could not be loaded.</p>}
      {!error && (!d || !res) && (
        <Progress
          value={d ? progress : 0}
          label={!runs ? 'Loading three real runs…' : `Fitting four parcellations for each of three people (${k} parcels)…`}
        />
      )}
      {!error && d && res && (
        <>
          <div className="arena-grid" data-testid="parc-arena">
            {CARDS.map((c) => {
              const s = res.cards[c.id];
              return (
                <div key={c.id} className="arena-card" style={best === c.id ? { outline: '2px solid var(--accent)' } : undefined}>
                  <h4>{c.label}</h4>
                  <p
                    style={{
                      fontSize: '0.75rem',
                      margin: '0 0 0.4rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {c.detail}
                  </p>
                  <SliceMap d={d} labels={s.lab} ariaLabel={`${c.label} parcels for the first person`} />
                  <div className="demo-readout" style={{ display: 'block' }}>
                    <div>
                      held-out homogeneity <b>{s.testH.toFixed(3)}</b>
                    </div>
                    <ArenaBar value={s.testH} max={0.45} color={c.color} />
                    <div>
                      gain over geometric null <b>{signed(s.gain)}</b>
                    </div>
                    <div>
                      reproducibility (ARI) <b>{s.ari === null ? '1 (ignores the data)' : fmt(s.ari, 2)}</b>
                    </div>
                    <div>
                      distance to parcel centre <b>{fmt(s.spread, 2)} mm</b>
                    </div>
                    <div>
                      mean r between parcels <b>{fmt(s.betweenR, 2)}</b>
                    </div>
                    <div>
                      clustering coefficient (20 % density) <b>{fmt(s.clustering, 2)}</b>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="demo-readout">
            <span>
              geometric null at {res.k} parcels (mean of 20 random starts) <b>{res.nul.toFixed(3)}</b>
            </span>
          </div>
        </>
      )}
      <p className="demo-note">
        {DATA_NOTE} Grey matter only, cleaned with drift terms, 24 motion parameters and the white-matter and CSF means. Every score is on
        the second half of each person&apos;s run (84 volumes), which none of the individual parcellations saw, averaged over the three
        people; maps show the first person. Reproducibility is the adjusted Rand index between the parcels fitted on the two halves
        (individual methods) or between the three leave-one-out group atlases. The geometric null is the held-out homogeneity of geometric
        parcels with other random starts: what parcel size alone buys. The clustering coefficient is computed on the binary network of the
        20 % strongest correlations between parcel averages.
      </p>
    </div>
  );
}
