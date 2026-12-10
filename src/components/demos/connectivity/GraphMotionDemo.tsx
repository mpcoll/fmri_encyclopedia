/**
 * Graph measures of each of the 155 real ds000228 participants, against head motion, age and mean
 * connectivity: an absolute threshold lets density vary between people (and the measures follow it); a
 * proportional threshold fixes density but the measures still track motion.
 */
import { useState } from 'react';
import { Segmented, Slider, fmt } from '../ui';
import { GroupLoading, useRealGroup } from '../preproc/RealGroupParts';
import { AGE_COLORS, Progress, Scatter, Wide, connectomeSteps, scaledSteps, useSteps, type Steps } from './NetParts';
import { graphSummary, pearson, thresholdAbsolute, thresholdDensity, upper, type GraphSummary } from '../../../lib/fmri/conn-net';
import type { RealGroup, RealModel } from '../../../lib/fmri/realgroup';

type Metric = 'density' | 'clustering' | 'efficiency' | 'modularity';
type XVar = 'fd' | 'age' | 'meanR';
const METRIC_LABELS: Record<Metric, string> = {
  density: 'Density',
  clustering: 'Clustering',
  efficiency: 'Global efficiency',
  modularity: 'Modularity of the 5 networks',
};
const X_LABELS: Record<XVar, string> = {
  fd: 'Mean FD (mm)',
  age: 'Age (years)',
  meanR: 'Mean connectivity (r)',
};
const METRIC_SHORT: Record<Metric, string> = {
  density: 'Density',
  clustering: 'Clustering',
  efficiency: 'Efficiency',
  modularity: 'Modularity',
};
const X_SHORT: Record<XVar, string> = {
  fd: 'Motion',
  age: 'Age',
  meanR: 'Mean r',
};

function summarySteps(
  g: RealGroup,
  model: RealModel,
  mode: 'density' | 'absolute',
  thr: number,
): Steps<{ sums: GraphSummary[]; meanR: number[] }> {
  return (function* () {
    const c = yield* scaledSteps(connectomeSteps(g, model), 0, 0.7);
    const part = g.rois.map((r) => g.nets.indexOf(r.net));
    const sums: GraphSummary[] = [];
    const meanR: number[] = [];
    for (const [k, R] of c.R.entries()) {
      sums.push(graphSummary(mode === 'density' ? thresholdDensity(R, thr) : thresholdAbsolute(R, thr), false, part));
      const u = upper(R);
      meanR.push(u.reduce((a, b) => a + b, 0) / u.length);
      if (k % 10 === 9) yield 0.7 + 0.3 * ((k + 1) / c.R.length);
    }
    return { sums, meanR };
  })();
}

export default function GraphMotionDemo() {
  const { group, error } = useRealGroup();
  const [model, setModel] = useState<RealModel>('24P+2P');
  const [mode, setMode] = useState<'density' | 'absolute'>('density');
  const [dens, setDens] = useState(0.2);
  const [thr, setThr] = useState(0.3);
  const [metric, setMetric] = useState<Metric>('modularity');
  const [xv, setXv] = useState<XVar>('fd');
  const t = mode === 'density' ? dens : thr;
  const { value: res, progress } = useSteps(group ? `graphmotion|${model}|${mode}|${t}` : null, () => summarySteps(group!, model, mode, t));
  if (!group) return <GroupLoading error={error} />;

  const subs = group.subjects;
  let plot;
  if (res) {
    const y = res.sums.map((s) => s[metric]);
    const xs = {
      fd: subs.map((s) => s.meanFd),
      age: subs.map((s) => s.age),
      meanR: res.meanR,
    };
    const x = xs[xv];
    const kids = subs.map((s, i) => (s.group === 'child' ? i : -1)).filter((i) => i >= 0);
    const dmin = Math.min(...res.sums.map((s) => s.density));
    const dmax = Math.max(...res.sums.map((s) => s.density));
    // A constant (density under a proportional threshold) has no correlation with anything.
    const spread = (a: number[]) => Math.max(...a) - Math.min(...a) > 1e-9;
    const r = (a: number[], b: number[]) => (spread(a) && spread(b) ? pearson(a, b) : NaN);
    plot = (
      <>
        <div className="demo-row">
          <Scatter
            x={x}
            y={y}
            colors={subs.map((s) => AGE_COLORS[s.group])}
            xLabel={X_LABELS[xv]}
            yLabel={METRIC_LABELS[metric]}
            title={`r = ${fmt(r(x, y), 2)} (children only: ${fmt(
              r(
                kids.map((i) => x[i]),
                kids.map((i) => y[i]),
              ),
              2,
            )})`}
            fit
          />
          <Scatter
            x={res.meanR}
            y={res.sums.map((s) => s.density)}
            colors={subs.map((s) => AGE_COLORS[s.group])}
            xLabel="Mean connectivity (r)"
            yLabel="Density"
            title={
              mode === 'density'
                ? 'Density is fixed by design'
                : `Density follows mean connectivity (r = ${fmt(
                    r(
                      res.meanR,
                      res.sums.map((s) => s.density),
                    ),
                    2,
                  )})`
            }
          />
        </div>
        <div className="demo-legend">
          <span style={{ ['--sw' as string]: AGE_COLORS.child }}>children 3–12 (122)</span>
          <span style={{ ['--sw' as string]: AGE_COLORS.adult }}>adults (33)</span>
        </div>
        <div className="demo-readout">
          <span>
            density across participants{' '}
            <b>
              {Math.round(100 * dmin)}–{Math.round(100 * dmax)} %
            </b>
          </span>
          <span>
            {METRIC_LABELS[metric].toLowerCase()} vs mean FD r ={' '}
            <b>
              {fmt(
                r(
                  subs.map((s) => s.meanFd),
                  y,
                ),
                2,
              )}
            </b>
            , vs age r ={' '}
            <b>
              {fmt(
                r(
                  subs.map((s) => s.age),
                  y,
                ),
                2,
              )}
            </b>
            , vs density r ={' '}
            <b>
              {mode === 'density'
                ? '–'
                : fmt(
                    r(
                      res.sums.map((s) => s.density),
                      y,
                    ),
                    2,
                  )}
            </b>
          </span>
          <span>
            mean FD vs age r ={' '}
            <b>
              {fmt(
                r(
                  subs.map((s) => s.meanFd),
                  subs.map((s) => s.age),
                ),
                2,
              )}
            </b>
          </span>
        </div>
      </>
    );
  } else plot = <Progress progress={progress} what="Cleaning 155 runs and computing their graphs…" />;

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Confound model"
          options={[
            { value: 'drift' as RealModel, label: 'Drift only' },
            { value: '24P+2P' as RealModel, label: '24P + WM/CSF' },
            { value: '24P+2P+GSR' as RealModel, label: '+ global signal' },
          ]}
          value={model}
          onChange={setModel}
        />
        <Segmented
          label="Threshold"
          options={[
            { value: 'density' as const, label: 'Proportional' },
            { value: 'absolute' as const, label: 'Absolute' },
          ]}
          value={mode}
          onChange={setMode}
        />
        {mode === 'density' ? (
          <Slider
            label="Keep the strongest"
            value={dens}
            min={0.1}
            max={0.4}
            step={0.05}
            format={(v) => `${Math.round(100 * v)} %`}
            onChange={setDens}
          />
        ) : (
          <Slider label="Keep r above" value={thr} min={0.1} max={0.5} step={0.05} format={(v) => v.toFixed(2)} onChange={setThr} />
        )}
        <Wide>
          <Segmented
            label="Measure"
            options={(Object.keys(METRIC_LABELS) as Metric[]).map((value) => ({
              value,
              label: METRIC_SHORT[value],
            }))}
            value={metric}
            onChange={setMetric}
          />
        </Wide>
        <Wide>
          <Segmented
            label="Against"
            options={(Object.keys(X_LABELS) as XVar[]).map((value) => ({
              value,
              label: X_SHORT[value],
            }))}
            value={xv}
            onChange={setXv}
          />
        </Wide>
      </div>
      {plot}
      <p className="demo-note">
        Each dot is one ds000228 participant (binary graph of their own 40-region correlation matrix, positive edges only; modularity uses
        the five a-priori networks as the partition). Children moved more than adults, so motion and age are entangled in this sample.
        Participants watched a film rather than resting.
      </p>
    </div>
  );
}
