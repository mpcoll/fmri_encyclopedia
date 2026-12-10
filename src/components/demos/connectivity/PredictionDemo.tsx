/**
 * Connectome-based prediction on 155 real ds000228 participants: cross-validated kernel ridge regression from
 * all 780 edges to age, group or head motion; the motion confound; feature selection inside versus outside the
 * cross-validation loop; and how the accuracy and its spread depend on the training-set size.
 */
import { useMemo, useState } from 'react';
import { Checkbox, LinePlot, Segmented, Slider, fmt } from '../ui';
import { GroupLoading, useRealGroup } from '../preproc/RealGroupParts';
import { AGE_COLORS, Progress, Scatter, Wide, connectomeSteps, useSteps, type Connectomes, type Steps } from './NetParts';
import {
  balancedAccuracy,
  kernelRidgePredict,
  linearKernel,
  makeFolds,
  pearson,
  permutation,
  residualizeFeatures,
  selectFeatures,
  type Mat,
} from '../../../lib/fmri/conn-net';
import type { RealGroup } from '../../../lib/fmri/realgroup';

type Target = 'ageKids' | 'age' | 'group' | 'fd';
type Features = 'conn' | 'fd' | 'connResid';
type Selection = 'all' | 'inside' | 'outside';
const TARGETS: Record<Target, string> = {
  ageKids: 'Age (children)',
  age: 'Age (all)',
  group: 'Child vs adult',
  fd: 'Motion (mean FD)',
};
const FEATURES: Record<Features, string> = {
  conn: 'Connectome',
  fd: 'Mean FD only',
  connResid: 'Connectome minus FD',
};
const SELECTION: Record<Selection, string> = {
  all: 'All 780 edges',
  inside: 'Top 20, picked in each fold',
  outside: 'Top 20, picked on everyone',
};
const K_FOLDS = 10;
const TOP = 20;

interface Setup {
  idx: number[];
  y: number[];
  strata?: number[];
}

function setupFor(g: RealGroup, target: Target, shuffle: boolean): Setup {
  const s = g.subjects;
  const all = s.map((_, i) => i);
  const idx = target === 'ageKids' ? all.filter((i) => s[i].group === 'child') : all;
  let y = s.map((v) => (target === 'group' ? (v.group === 'adult' ? 1 : -1) : target === 'fd' ? v.meanFd : v.age));
  if (shuffle) {
    const perm = permutation(idx.length, 7);
    const yy = [...y];
    idx.forEach((i, k) => (yy[i] = y[idx[perm[k]]]));
    y = yy;
  }
  return { idx, y, strata: target === 'group' ? y : undefined };
}

function featureRows(c: Connectomes, g: RealGroup, features: Features): number[][] {
  return features === 'fd' ? g.subjects.map((s) => [s.meanFd]) : c.z;
}

/** Cross-validated predictions (one 10-fold split), with features fitted on each training fold only. */
function cvSteps(
  c: Connectomes,
  g: RealGroup,
  target: Target,
  features: Features,
  sel: Selection,
  shuffle: boolean,
  lambda: number,
): Steps<number[]> {
  return (function* () {
    const { idx, y, strata } = setupFor(g, target, shuffle);
    const X = featureRows(c, g, features);
    const fd = g.subjects.map((s) => [s.meanFd]);
    const fold = makeFolds(idx.length, K_FOLDS, 1, strata ? idx.map((i) => strata[i]) : undefined);
    const yy = idx.map((i) => y[i]);
    const leaked = sel === 'outside' && features !== 'fd' ? selectFeatures(X, y, idx, TOP) : null;
    const pred = new Array(idx.length).fill(0);
    let fullK: Mat | null = null;
    for (let q = 0; q < K_FOLDS; q++) {
      const train: number[] = [];
      const test: number[] = [];
      fold.forEach((f, k) => (f === q ? test : train).push(k));
      let F = X;
      if (features === 'connResid')
        F = residualizeFeatures(
          X,
          fd,
          train.map((k) => idx[k]),
        );
      let cols: number[] | null = null;
      if (features !== 'fd') {
        if (sel === 'inside')
          cols = selectFeatures(
            F,
            y,
            train.map((k) => idx[k]),
            TOP,
          );
        else if (leaked) cols = leaked;
      }
      let K: Mat;
      if (!cols && features !== 'connResid') K = fullK ??= linearKernel(idx.map((i) => F[i]));
      else K = linearKernel(idx.map((i) => (cols ? cols.map((j) => F[i][j]) : F[i])));
      kernelRidgePredict(K, yy, train, test, lambda).forEach((v, j) => (pred[test[j]] = v));
      yield (q + 1) / K_FOLDS;
    }
    return pred;
  })();
}

const SIZES = [20, 40, 60, 80, 100, 120];

/** Accuracy for random train/test splits of growing training size (20 splits each): median and range. */
function curveSteps(
  c: Connectomes,
  g: RealGroup,
  target: Target,
  features: Features,
  lambda: number,
): Steps<{ n: number[]; med: number[]; lo: number[]; hi: number[] }> {
  return (function* () {
    const { idx, y } = setupFor(g, target, false);
    const X = featureRows(c, g, features);
    const K = linearKernel(idx.map((i) => X[i]));
    const yy = idx.map((i) => y[i]);
    const sizes = SIZES.filter((n) => n <= idx.length - 20);
    const out = {
      n: [] as number[],
      med: [] as number[],
      lo: [] as number[],
      hi: [] as number[],
    };
    for (const [k, n] of sizes.entries()) {
      const rs: number[] = [];
      for (let rep = 0; rep < 20; rep++) {
        const perm = permutation(idx.length, 100 + rep);
        const train = perm.slice(0, n);
        const test = perm.slice(n);
        const p = kernelRidgePredict(K, yy, train, test, lambda);
        const truth = test.map((i) => yy[i]);
        rs.push(target === 'group' ? balancedAccuracy(p, truth) : pearson(p, truth));
      }
      rs.sort((a, b) => a - b);
      out.n.push(n);
      out.med.push((rs[9] + rs[10]) / 2);
      out.lo.push(rs[0]);
      out.hi.push(rs[19]);
      yield (k + 1) / sizes.length;
    }
    return out;
  })();
}

export default function PredictionDemo() {
  const { group, error } = useRealGroup();
  const [target, setTarget] = useState<Target>('ageKids');
  const [features, setFeatures] = useState<Features>('conn');
  const [sel, setSel] = useState<Selection>('all');
  const [shuffle, setShuffle] = useState(false);
  const [logLam, setLogLam] = useState(0);
  const lambda = 10 ** logLam;
  const feat: Features = target === 'fd' ? 'conn' : features;
  const { value: conn, progress } = useSteps(group ? 'connectomes|24P+2P' : null, () => connectomeSteps(group!, '24P+2P'));
  const key = conn ? `cv|${target}|${feat}|${feat === 'fd' ? 'all' : sel}|${shuffle}|${logLam}` : null;
  const { value: pred, progress: p2 } = useSteps(key, () => cvSteps(conn!, group!, target, feat, sel, shuffle, lambda));
  const curveKey = conn && feat !== 'connResid' ? `curve|${target}|${feat}|${logLam}` : null;
  const { value: curve } = useSteps(curveKey, () => curveSteps(conn!, group!, target, feat, lambda));
  const setup = useMemo(() => (group ? setupFor(group, target, shuffle) : null), [group, target, shuffle]);
  if (!group || !setup) return <GroupLoading error={error} />;

  const { idx, y } = setup;
  const truth = idx.map((i) => y[i]);
  const isClass = target === 'group';
  const r = pred ? pearson(pred, truth) : NaN;
  const ba = pred && isClass ? balancedAccuracy(pred, truth) : NaN;
  const mae = pred && !isClass ? pred.reduce((s, v, k) => s + Math.abs(v - truth[k]), 0) / pred.length : NaN;
  const unit = target === 'fd' ? ' mm' : ' years';
  const ym = truth.reduce((a, b) => a + b, 0) / truth.length;
  const r2 =
    pred && !isClass ? 1 - pred.reduce((s, v, k) => s + (v - truth[k]) ** 2, 0) / truth.reduce((s, v) => s + (v - ym) ** 2, 0) : NaN;
  const ages = idx.map((i) => group.subjects[i].age);

  return (
    <div>
      <div className="demo-controls">
        <Wide>
          <Segmented
            label="Predict"
            options={(Object.keys(TARGETS) as Target[]).map((value) => ({
              value,
              label: TARGETS[value],
            }))}
            value={target}
            onChange={setTarget}
          />
        </Wide>
        {target !== 'fd' && (
          <Wide>
            <Segmented
              label="From"
              options={(Object.keys(FEATURES) as Features[]).map((value) => ({
                value,
                label: FEATURES[value],
              }))}
              value={features}
              onChange={setFeatures}
            />
          </Wide>
        )}
        {feat !== 'fd' && (
          <Wide>
            <Segmented
              label="Edges"
              options={(Object.keys(SELECTION) as Selection[]).map((value) => ({
                value,
                label: SELECTION[value],
              }))}
              value={sel}
              onChange={setSel}
            />
          </Wide>
        )}
        <Slider
          label="Ridge penalty λ (relative)"
          value={logLam}
          min={-2}
          max={3}
          step={0.5}
          format={(v) => fmt(10 ** v, 2)}
          onChange={setLogLam}
        />
        <Checkbox label="Shuffle the target (no real relationship left)" checked={shuffle} onChange={setShuffle} />
      </div>
      {!conn ? (
        <Progress progress={progress} what="Cleaning 155 runs and computing their connectomes…" />
      ) : (
        <>
          <div className="demo-row">
            {pred ? (
              <Scatter
                x={isClass ? ages : truth}
                y={pred}
                colors={idx.map((i) => AGE_COLORS[group.subjects[i].group])}
                xLabel={isClass ? 'Age (years)' : `True ${target === 'fd' ? 'mean FD (mm)' : 'age (years)'}${shuffle ? ', shuffled' : ''}`}
                yLabel={isClass ? 'Predicted score (> 0 = adult)' : 'Predicted (held out)'}
                title={isClass ? `Balanced accuracy ${fmt(ba, 2)}` : `r = ${fmt(r, 2)}, mean error ${fmt(mae, 2)}${unit}`}
                identity={!isClass}
              />
            ) : (
              <Progress progress={p2} what="Cross-validating…" />
            )}
            {curve ? (
              <LinePlot
                x={curve.n}
                series={[
                  { y: curve.med, color: 'var(--accent)' },
                  { y: curve.lo, color: 'var(--text-muted)', dashed: true },
                  { y: curve.hi, color: 'var(--text-muted)', dashed: true },
                ]}
                yDomain={isClass ? [0.4, 1] : [-0.2, 1]}
                width={400}
                height={260}
                xLabel="Training participants"
                yLabel={isClass ? 'Balanced accuracy' : 'r on the rest'}
                title="Accuracy and its spread vs training size"
              />
            ) : (
              <p className="demo-note">
                {feat === 'connResid' ? 'Learning curve shown for the plain connectome and FD features.' : 'Computing the learning curve…'}
              </p>
            )}
          </div>
          <div className="demo-legend">
            <span style={{ ['--sw' as string]: AGE_COLORS.child }}>children</span>
            <span style={{ ['--sw' as string]: AGE_COLORS.adult }}>adults</span>
            {curve && (
              <span style={{ ['--sw' as string]: 'var(--text-muted)' }}>
                learning curve: best and worst of 20 random splits (median solid)
              </span>
            )}
          </div>
          <div className="demo-readout">
            <span>
              {idx.length} participants, {K_FOLDS}-fold cross-validation, kernel ridge on{' '}
              {feat === 'fd' ? 'mean FD' : sel === 'all' ? '780 edges (Fisher z)' : `${TOP} edges`}
            </span>
            {pred && (
              <span>
                held-out {isClass ? 'balanced accuracy' : 'r'} <b>{fmt(isClass ? ba : r, 2)}</b>
                {!isClass && (
                  <>
                    , R² <b>{fmt(r2, 2)}</b> (1 − squared error ÷ variance)
                  </>
                )}
              </span>
            )}
            {curve && (
              <span>
                learning curve:{' '}
                {curve.n.map((n, k) => `${n} → ${fmt(curve.med[k], 2)} [${fmt(curve.lo[k], 2)}, ${fmt(curve.hi[k], 2)}]`).join('; ')}
              </span>
            )}
          </div>
        </>
      )}
      <p className="demo-note">
        Connectomes: Pearson correlations (Fisher z) between 40 regions after 24 motion parameters, WM/CSF and drift regression, ds000228
        (film watching, not rest). The ridge penalty is relative to the scale of the training kernel. With the top-20 option, edges are
        those most correlated with the target, picked either inside each training fold or once on everybody before cross-validation.
      </p>
    </div>
  );
}
