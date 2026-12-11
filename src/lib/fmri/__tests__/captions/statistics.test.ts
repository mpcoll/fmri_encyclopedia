/**
 * Caption tests, statistics section: each demo's key caption numbers recomputed with the same library calls,
 * seeds and settings as the component (see helpers.ts for the approach). Where a computation lives only inside
 * the component, the few lines are replicated here and marked as such.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rng } from "../../glm";
import {
  fdrThreshold,
  findClusters,
  groupGlm,
  maxAbs,
  maxOf,
  oneSampleT,
  permP,
  quantile,
  tToP,
  twoSampleT,
} from "../../groupstats";
import {
  fastTfce,
  gaussianField,
  matchPasses,
  maxAbsIn,
  maxClusterTwoSided,
  negate,
  neighbourCorrelation,
  roiMeans as clRoiMeans,
  sample,
  significantClusters,
  sphereRoi,
  tfceTwoSided,
  twoSampleKit,
  wilson,
  zQuantile,
} from "../../group-cluster";
import {
  bonferroniZ,
  effectiveTests,
  fwerIndependent,
  labelPermNull,
  pairedDifferences,
  randomSplit,
  rftThreshold,
  signFlipNullFast,
  simulateErrorRates,
  smoothField,
  tThreshold,
} from "../../group-mc";
import {
  buildSurface,
  decodeMap,
  rowsWhere,
  vertexMni,
  vertexNetwork,
  vertexRegion,
  YEO7,
  type MapName,
  type SurfData,
} from "../../realsurface";
import { q95 } from "../../../../components/demos/group/ClParts";
import { regionVertices } from "../../../../components/demos/group/GmParts";
import { pct as vaPct } from "../../../../components/demos/group/VaParts";
import {
  centre,
  enumerateSpecs,
  mixedRates,
  olsScalar,
  pearson,
  roiMeans as gmRoiMeans,
  runSpec,
  subsample,
  tCrit,
  vertexColumn,
  vif,
  type MixedSimParams,
} from "../../group-models";
import {
  alignedMean,
  centreRows,
  criticalR,
  iccMaps,
  identification,
  jzsBf10,
  median,
  oneSampleD,
  pearson as vaPearson,
  sample as vaSample,
  selectVertices,
  similarityMatrix,
  vertexCorr,
} from "../../group-validity";
import { shuffled } from "../../groupstats";
import { tQuantile } from "../../stats";
import { caption } from "../mdx-demos";
import { int, num, pct } from "./helpers";

/** As helpers.expectInCaption, but reports every missing fragment of a caption at once (soft assertions). */
function expectInCaption(
  page: string,
  title: string,
  ...fragments: string[]
): void {
  const text = caption(page, title);
  for (const f of fragments)
    expect
      .soft(text, `caption of "${title}" should contain "${f}"`)
      .toContain(f);
}

/* ---------------------------------------------------------------- real data (ds000228 on fsaverage4) */

const DIR = "public/demo-data/real-surface/";
let surfCache: SurfData | null = null;
const surf = (): SurfData =>
  (surfCache ??= buildSurface(
    JSON.parse(readFileSync(DIR + "mesh.json", "utf8")),
    JSON.parse(readFileSync(DIR + "meta.json", "utf8")),
  ));
const mapCache: Partial<Record<MapName, Float32Array>> = {};
const surfMap = (name: MapName): Float32Array =>
  (mapCache[name] ??= decodeMap(
    readFileSync(`${DIR}${name}.bin`).buffer as ArrayBuffer,
    surf().meta.scales[name],
  ));
const adults = () => rowsWhere(surf(), (p) => p.group === "adult");
const children = () => rowsWhere(surf(), (p) => p.group === "child");
/** "1 vertex", "3 vertices". */
const vertices = (n: number) => `${n} ${n === 1 ? "vertex" : "vertices"}`;
const countAbove = (t: ArrayLike<number>, thr: number) =>
  Array.from(t).filter((x) => Math.abs(x) > thr).length;

describe("statistics/permutation", () => {
  // McPermDemo: participants drawn with rng(900 + draw).rand (draw = 1); the null uses rng(31337) and either
  // signFlipNullFast (paired) or labelPermNull (groups), in chunks of 25 that consume one continuous random stream.
  const page = "statistics/permutation";
  const title = "Permutation tests on real maps";
  const setup = (test: "paired" | "groups", small: boolean) => {
    const s = surf();
    const r = rng(900 + 1).rand;
    if (test === "paired") {
      const all = s.meta.participants.map((_, i) => i);
      const rows = small ? randomSplit(all, 20, r).a : all;
      const D = pairedDifferences(
        surfMap("seed_h1"),
        surfMap("seed_h2"),
        s.nV,
        rows,
      );
      const o = oneSampleT(
        D,
        s.nV,
        rows.map((_, k) => k),
      );
      return {
        kind: "paired" as const,
        D,
        n: rows.length,
        a: [] as number[],
        b: [] as number[],
        t: o.t,
        df: o.df,
      };
    }
    const a = small ? randomSplit(adults(), 20, r).a : adults();
    const b = small ? randomSplit(children(), 20, r).a : children();
    const o = twoSampleT(surfMap("isc"), s.nV, a, b);
    return {
      kind: "groups" as const,
      D: null,
      n: a.length + b.length,
      a,
      b,
      t: o.t,
      df: o.df,
    };
  };
  const nullMax = (st: ReturnType<typeof setup>, N: number, peak: number) => {
    const s = surf();
    const { rand } = rng(31337);
    const summary = (t: Float64Array) => [maxAbs(t), t[peak]];
    const [m] =
      st.kind === "paired"
        ? signFlipNullFast(st.D!, st.n, s.nV, N, rand, summary)
        : labelPermNull(surfMap("isc"), s.nV, st.a, st.b, N, rand, summary);
    return m;
  };
  const peakOf = (t: Float64Array) => {
    let best = 0;
    for (let v = 1; v < t.length; v++)
      if (Math.abs(t[v]) > Math.abs(t[best])) best = v;
    return best;
  };

  it(title, () => {
    const s = surf();
    const pa = setup("paired", false);
    const peak = peakOf(pa.t);
    const m1000 = nullMax(pa, 1000, peak);
    const tB = tThreshold(0.05 / s.nV, pa.df);
    const tP = quantile(m1000, 0.95);
    const obs = Math.abs(pa.t[peak]);
    const decreases = Array.from(pa.t).filter((x) => x < -tP).length;
    expect(s.mesh.hemi[peak]).toBe(1);
    expect(YEO7[vertexNetwork(s, peak) - 1]).toBe("Frontoparietal");
    const small = setup("paired", true);
    const smallPeak = peakOf(small.t);
    const smallNull = nullMax(small, 1000, smallPeak);
    const smallObs = Math.abs(small.t[smallPeak]);
    expect(countAbove(small.t, quantile(smallNull, 0.95))).toBe(0);
    // Relabelling adults and children.
    const g = setup("groups", false);
    const gNull = nullMax(g, 1000, peakOf(g.t));
    const gB = tThreshold(0.05 / s.nV, g.df);
    const g20 = setup("groups", true);
    const g20Peak = peakOf(g20.t);
    const g20P = quantile(nullMax(g20, 1000, g20Peak), 0.95);
    expectInCaption(
      page,
      title,
      `over 1000 flips is ${num(tP)}, below the Bonferroni threshold of ${num(tB)}`,
      `so ${countAbove(pa.t, tP)} vertices survive instead of ${countAbove(pa.t, tB)}`,
      `most of them (${decreases})`,
      `t = ${num(pa.t[peak])})`,
      `Its FWE-corrected p is ${permP(obs, m1000).toFixed(4)}`,
      `(${permP(obs, nullMax(pa, 100, peak)).toFixed(4)} with 100, ${permP(obs, nullMax(pa, 2500, peak)).toFixed(4)} with 2500)`,
      `reaches only |t| = ${num(smallObs)} (uncorrected p = ${tToP(smallObs, small.df).toFixed(4)}, FWE-corrected p ≈ ${permP(smallObs, smallNull).toFixed(2)})`,
      `${countAbove(g.t, quantile(gNull, 0.95))} vertices survive with 33 adults and 122 children (threshold ${num(quantile(gNull, 0.95))}, Bonferroni ${countAbove(g.t, gB)} at ${num(gB)})`,
      `with 20 against 20, ${vertices(countAbove(g20.t, g20P))} (threshold ${num(g20P)} with 1000 permutations, ${num(quantile(nullMax(g20, 100, g20Peak), 0.95))} with 100`,
    );
  });
});

describe("statistics/voxelwise-fwe", () => {
  // McRealFweDemo: 1000 relabellings with rng(4242), in chunks of 50 (one continuous stream); 20 vs 20 drawn with
  // rng(77 + draw).rand, draw = 1.
  const page = "statistics/voxelwise-fwe";
  const title = "Bonferroni and permutation thresholds on real maps";
  const run = (name: MapName, small: boolean) => {
    const s = surf();
    let a = adults();
    let b = children();
    if (small) {
      const r = rng(77 + 1).rand;
      a = randomSplit(a, 20, r).a;
      b = randomSplit(b, 20, r).a;
    }
    const Y = surfMap(name);
    const obs = twoSampleT(Y, s.nV, a, b);
    const [m] = labelPermNull(Y, s.nV, a, b, 1000, rng(4242).rand, (t) => [
      maxAbs(t),
    ]);
    const tB = tThreshold(0.05 / s.nV, obs.df);
    const tP = quantile(m, 0.95);
    return {
      tB,
      tP,
      nB: countAbove(obs.t, tB),
      nP: countAbove(obs.t, tP),
      eff: Math.round(effectiveTests(tP, obs.df)),
    };
  };

  it(title, () => {
    const isc = run("isc", false);
    const seed = run("seed", false);
    const small = run("isc", true);
    expectInCaption(
      page,
      title,
      `the Bonferroni threshold is |t| > ${num(isc.tB)} (${isc.nB} vertices survive)`,
      `over relabellings is ${num(isc.tP)} (${isc.nP} vertices)`,
      `Bonferroni for about ${Math.round(isc.eff / 10) * 10} independent tests`,
      `(${num(seed.tB)} and ${num(seed.tP)}; ${seed.nB} and ${seed.nP} vertices)`,
      `(${num(small.tB)} and ${num(small.tP)})`,
      `(${small.nB} and ${small.nP} for intersubject correlation)`,
    );
  });
});

describe("statistics/fdr", () => {
  // McFdrDemo: default 20 vs 20 drawn with rng(311 + draw).rand (draw = 1), intersubject correlation, q = 0.05;
  // the null check runs 100 splits of all participants with rng(9000 + i).rand.
  const page = "statistics/fdr";
  const fdrRun = (name: MapName, small: boolean) => {
    const s = surf();
    let a = adults();
    let b = children();
    if (small) {
      const r = rng(311 + 1).rand;
      a = randomSplit(a, 20, r).a;
      b = randomSplit(b, 20, r).a;
    }
    const { t, df } = twoSampleT(surfMap(name), s.nV, a, b);
    const p = Float64Array.from(t, (x) => tToP(x, df));
    const bh = (q: number) => {
      const thr = fdrThreshold(p, q);
      return {
        thr,
        n: thr > 0 ? p.filter((x) => x <= thr).length : 0,
        t: thr > 0 ? tThreshold(thr, df) : Infinity,
      };
    };
    return {
      bh,
      nB: p.filter((x) => x <= 0.05 / s.nV).length,
      nU: p.filter((x) => x <= 0.001).length,
    };
  };
  const nullRun = (q: number) => {
    const s = surf();
    const pool = s.meta.participants.map((_, i) => i);
    let any = 0;
    let tot = 0;
    for (let i = 0; i < 100; i++) {
      const { a, b } = randomSplit(pool, 20, rng(9000 + i).rand);
      const { t, df } = twoSampleT(surfMap("isc"), s.nV, a, b);
      const p = Float64Array.from(t, (x) => tToP(x, df));
      const thr = fdrThreshold(p, q);
      const c = thr > 0 ? p.filter((x) => x <= thr).length : 0;
      if (c > 0) any++;
      tot += c;
    }
    return { any: any / 100, mean: tot / 100 };
  };

  it("False discovery rate on real maps", () => {
    const title = "False discovery rate on real maps";
    const small = fdrRun("isc", true);
    const all = fdrRun("isc", false);
    const q05 = small.bh(0.05);
    const n05 = nullRun(0.05);
    const n20 = nullRun(0.2);
    expectInCaption(
      page,
      title,
      `Bonferroni keeps ${small.nB} vertices, uncorrected p < .001 keeps ${small.nU}, and Benjamini–Hochberg at q = 0.05 keeps ${q05.n}`,
      `up to rank ${q05.n}, so the threshold becomes p ≤ ${q05.thr.toFixed(3)} (|t| > ${num(q05.t)})`,
      `At q = 0.01 BH keeps ${small.bh(0.01).n} and at q = 0.20, ${small.bh(0.2).n}`,
      `${all.nB} (Bonferroni), ${all.nU} and ${all.bh(0.05).n} (BH, p ≤ ${all.bh(0.05).thr.toFixed(3)})`,
      `reported something in ${pct(n05.any)} of the splits, and at q = 0.20 in ${pct(n20.any)}`,
      `(${Math.round(n20.mean)} per split on average)`,
    );
  });

  it("What each correction controls, with known truth", () => {
    // McFdrSimDemo: M = 1000 tests, 300 replications, rng(60 + i).randn for the i-th rule (uncorrected, Bonferroni, BH).
    const title = "What each correction controls, with known truth";
    const M = 1000;
    const rules = [
      (p: Float64Array) => Uint8Array.from(p, (x) => (x < 0.05 ? 1 : 0)),
      (p: Float64Array) => Uint8Array.from(p, (x) => (x < 0.05 / M ? 1 : 0)),
      (p: Float64Array) => {
        const thr = fdrThreshold(p, 0.05);
        return Uint8Array.from(p, (x) => (thr > 0 && x <= thr ? 1 : 0));
      },
    ];
    const sim = (pi1: number) =>
      rules.map((decide, i) =>
        simulateErrorRates(M, pi1, 3, 300, rng(60 + i).randn, decide),
      );
    const [u0, b0, h0] = sim(0);
    const [u1, b1, h1] = sim(0.1);
    const [, , h3] = sim(0.3);
    expect(Math.round(u0.detections)).toBe(50);
    expect(Math.round(100 * b0.fwer)).toBeGreaterThanOrEqual(4);
    expect(Math.round(100 * b0.fwer)).toBeLessThanOrEqual(6);
    expect(Math.round(100 * h0.fwer)).toBeGreaterThanOrEqual(4);
    expect(Math.round(100 * h0.fwer)).toBeLessThanOrEqual(6);
    expectInCaption(
      page,
      title,
      `BH detects ${pct(h1.power)} of them against ${pct(b1.power)} for Bonferroni, with a false discovery rate of ${pct(h1.fdr, undefined, 1)}`,
      `at least one false positive in ${pct(h1.fwer)} of replications`,
      `uncorrected testing detects ${pct(u1.power)} with ${pct(u1.fdr, undefined, 1)} of its detections false`,
      `BH detects ${pct(h3.power)} at a false discovery rate of ${pct(h3.fdr, undefined, 1)}`,
    );
  });
});

describe("statistics/multiple-comparisons", () => {
  // McNullSplitsDemo: pressing "Run 100 more splits" three times from split 1 tallies the splits with seeds
  // rng(1000 + 2 + j).rand, j = 0…299 (the shown split, 1001, is not in the tally). FWE = share of splits whose
  // max |t| exceeds the threshold; the mean share of passing vertices is shown with 2 decimals.
  const page = "statistics/multiple-comparisons";
  const title = "Random groups of real participants differ somewhere";
  const tally = (name: MapName, n: number) => {
    const s = surf();
    const pool = s.meta.participants.map((_, i) => i);
    const df = 2 * n - 2;
    const alphas = [0.05, 0.01, 0.001, 0.05 / s.nV];
    const crit = alphas.map((a) => tThreshold(a, df));
    const nPass = alphas.map(() => 0);
    const nAny = alphas.map(() => 0);
    const N = 300;
    for (let j = 0; j < N; j++) {
      const { a, b } = randomSplit(pool, n, rng(1002 + j).rand);
      const { t } = twoSampleT(surfMap(name), s.nV, a, b);
      const m = maxAbs(t);
      crit.forEach((c, k) => {
        nPass[k] += countAbove(t, c);
        if (m > c) nAny[k]++;
      });
    }
    return {
      frac: nPass.map((c) => c / s.nV / N),
      fwe: nAny.map((c) => c / N),
    };
  };

  it(title, () => {
    const isc = tally("isc", 20);
    const others = [tally("seed", 20), tally("isc", 10), tally("isc", 77)];
    const p001 = others.map((o) => Math.round(100 * o.fwe[2]));
    const bonf = others.map((o) => Math.round(100 * o.fwe[3]));
    expect(Math.round(100 * isc.fwe[0])).toBe(100);
    expectInCaption(
      page,
      title,
      `at p < .05, ${pct(isc.frac[0], undefined, 1)} of the vertices pass`,
      `at p < .01, ${pct(isc.frac[1], undefined, 1)} of the vertices and ${pct(isc.fwe[1])} of the splits`,
      `at p < .001, ${pct(isc.frac[2], undefined, 2)} of the vertices and ${pct(isc.fwe[2])} of the splits`,
      `at the Bonferroni threshold, ${pct(isc.fwe[3])} of the splits`,
      `(${pct(fwerIndependent(0.001, surf().nV))} at p < .001)`,
      `(${Math.min(...p001)} to ${Math.max(...p001)} % of splits at p < .001, ${Math.min(...bonf)} to ${Math.max(...bonf)} % with Bonferroni)`,
    );
  });
});

describe("statistics/voxelwise-fwe (random field theory)", () => {
  // McRftDemo: 200 fields of 64 × 64 per FWHM with rng(500 + fwhm).randn; empirical threshold = 95th percentile of
  // the maxima; FWE of a threshold = share of maxima above it (shown with one decimal).
  const page = "statistics/voxelwise-fwe";
  const title = "Random field theory on simulated smooth fields";
  const L = 64;
  const maxima = (fwhm: number) => {
    const { randn } = rng(500 + fwhm);
    return Array.from({ length: 200 }, () =>
      maxOf(smoothField(L, fwhm, randn)),
    );
  };
  const fwe = (m: number[], z: number) =>
    pct(m.filter((x) => x > z).length / m.length, undefined, 1);

  it(title, () => {
    const m = Object.fromEntries(
      [1, 6, 12, 16].map((f) => [f, maxima(f)]),
    ) as Record<number, number[]>;
    const emp = (f: number) => num(quantile(m[f], 0.95));
    const rft = (f: number) => num(rftThreshold(L, f));
    expectInCaption(
      page,
      title,
      `(z = ${num(bonferroniZ(L * L))} for 4096 pixels)`,
      `falls from ${emp(1)} at FWHM 1 to ${emp(6)} at 6 and ${emp(16)} at 16`,
      `(${rft(1)} at FWHM 1, where only ${fwe(m[1], rftThreshold(L, 1))} of the simulated maxima exceed it)`,
      `equals it near FWHM 3 (${rft(3)})`,
      `(${rft(6)} at 6, FWE ${fwe(m[6], rftThreshold(L, 6))})`,
      `(${rft(12)} against ${emp(12)} at FWHM 12, ${rft(16)} against ${emp(16)} at 16)`,
    );
  });
});

/* ---------------------------------------------------------------- cluster inference, TFCE, small volumes */

/** ClParts' area format without the unit: Math.round, here with the caption's thousands comma. */
const mm2 = (x: number) => `${int(x)} mm²`;
/** Two-sided largest-cluster null over random relabellings into groups of |a| and |b| (replicated from the demos' nullSteps). */
const clusterNull = (
  Y: Float32Array,
  a: number[],
  b: number[],
  cdts: number[],
  nPerm: number,
  seed: number,
) => {
  const s = surf();
  const rows = a.concat(b);
  const kit = twoSampleKit(Y, s.nV, rows);
  const thr = cdts.map((p) => tThreshold(p, kit.df));
  const { rand } = rng(seed);
  const max: number[][] = cdts.map(() => []);
  const buf = new Float64Array(s.nV);
  for (let k = 0; k < nPerm; k++) {
    const t = kit.t(sample(rows, a.length, rand), buf);
    thr.forEach((h, j) =>
      max[j].push(maxClusterTwoSided(t, s.mesh.adj, h, s.mesh.cArea)),
    );
  }
  return max;
};

describe("statistics/cluster-inference", () => {
  const page = "statistics/cluster-inference";

  it("Clusters in real data: adults against children", () => {
    // ClClusterDemo (cluster table replicated from its useMemo): intersubject correlation, 500 relabellings with
    // rng(17 + draw), draw = 1; CDTs .05, .01, .005, .001, .0001 (default .001). Random relabelling: 33 "adults"
    // drawn with sample(all, 33, rng(7919 · draw).rand).
    const title = "Clusters in real data: adults against children";
    const s = surf();
    const Y = surfMap("isc");
    const CDTS = [0.05, 0.01, 0.005, 0.001, 0.0001];
    const analyse = (a: number[], b: number[]) => {
      const kit = twoSampleKit(Y, s.nV, a.concat(b));
      const t = kit.t(a);
      const nul = clusterNull(Y, a, b, CDTS, 500, 18);
      return (j: number) => {
        const thr = tThreshold(CDTS[j], kit.df);
        const extent = q95(nul[j]);
        const clusters: {
          sign: number;
          area: number;
          size: number;
          regions: string[];
          peakRegion: string;
          p: number;
        }[] = [];
        for (const sign of [1, -1]) {
          const c = findClusters(
            sign === 1 ? t : negate(t),
            s.mesh.adj,
            thr,
            s.mesh.cArea,
          );
          c.area.forEach((ar, k) => {
            const verts: number[] = [];
            for (let v = 0; v < s.nV; v++) if (c.label[v] === k) verts.push(v);
            clusters.push({
              sign,
              area: ar,
              size: c.size[k],
              regions: [...new Set(verts.map((v) => vertexRegion(s, v)))],
              peakRegion: vertexRegion(s, c.peakVertex[k]),
              p: permP(ar, nul[j]),
            });
          });
        }
        clusters.sort((x, y) => y.area - x.area);
        const nSig = clusters.filter((c) => c.area > extent).length;
        return {
          extent,
          clusters,
          nSig,
          supra: clusters.reduce((acc, c) => acc + c.size, 0),
        };
      };
    };
    const real = analyse(adults(), children());
    const r3 = real(3);
    const [c1, c2] = r3.clusters;
    expect([c1.sign, c2.sign]).toEqual([1, 1]);
    expect([c1.peakRegion, c2.peakRegion].sort()).toEqual([
      "L lateraloccipital",
      "R lateraloccipital",
    ]);
    expect(Math.round(c1.area / 100) * 100).toBe(3700);
    expect(Math.round(c2.area / 100) * 100).toBe(3700);
    expect(c1.regions.length).toBe(c2.regions.length);
    const r1 = real(1);
    const r0 = real(0);
    expect(r0.supra).toBeGreaterThan(s.nV / 3);
    const r4 = real(4);
    expect(r4.nSig).toBe(r4.clusters.length);
    const all = s.meta.participants.map((_, i) => i);
    const a = sample(all, adults().length, rng(7919).rand);
    const inA = new Set(a);
    const rnd = analyse(
      a,
      all.filter((i) => !inA.has(i)),
    )(1);
    expectInCaption(
      page,
      title,
      `${r3.supra} vertices pass, forming ${r3.clusters.length} clusters, and ${r3.nSig} are larger than the permutation threshold of ${mm2(r3.extent)}`,
      `each span ${c1.regions.length} atlas regions`,
      `the largest cluster grows to ${mm2(r1.clusters[0].area)} and ${r1.clusters[0].regions.length} regions`,
      `the largest cluster has a cluster-level p of only ${r0.clusters[0].p.toFixed(3).replace(/^0/, "")}`,
      `the extent threshold falls to ${mm2(r4.extent)}`,
      `${rnd.supra} vertices pass at p < .01 and ${rnd.nSig === 0 ? "nothing is significant" : `${rnd.nSig} clusters are significant`}`,
    );
  });

  it("Real null splits against a Gaussian-smoothness threshold", () => {
    // ClGaussDemo (its steps() generator replicated): rng(2016) feeds the 300 random 20-vs-20 splits (rand) and the
    // smoothness matching and 300 Gaussian fields (randn); thresholds are q95 of the largest clusters.
    const title = "Real null splits against a Gaussian-smoothness threshold";
    const s = surf();
    const run = (name: MapName) => {
      const Y = surfMap(name);
      const { rand, randn } = rng(2016);
      const all = s.meta.participants.map((_, i) => i);
      const mean = new Float64Array(s.nV);
      for (const i of all)
        for (let v = 0; v < s.nV; v++) mean[v] += Y[i * s.nV + v] / all.length;
      const res = all.map((i) =>
        Float64Array.from(
          { length: s.nV },
          (_, v) => Y[i * s.nV + v] - mean[v],
        ),
      );
      const rho = neighbourCorrelation(res, s.mesh.adj);
      const { passes } = matchPasses(rho, s.mesh.adj, randn, 20, 12);
      const CDTS = [0.01, 0.001];
      const real: number[][] = CDTS.map(() => []);
      const tThr = CDTS.map((p) => tThreshold(p, 38));
      for (let k = 0; k < 300; k++) {
        const pick = sample(all, 40, rand);
        const t = twoSampleT(Y, s.nV, pick.slice(0, 20), pick.slice(20)).t;
        tThr.forEach((h, j) =>
          real[j].push(maxClusterTwoSided(t, s.mesh.adj, h, s.mesh.cArea)),
        );
      }
      const gauss: number[][] = CDTS.map(() => []);
      const zThr = CDTS.map((p) => zQuantile(1 - p / 2));
      for (let k = 0; k < 300; k++) {
        const z = gaussianField(s.nV, s.mesh.adj, passes, randn);
        zThr.forEach((h, j) =>
          gauss[j].push(maxClusterTwoSided(z, s.mesh.adj, h, s.mesh.cArea)),
        );
      }
      const at = (j: number) => {
        const thrG = q95(gauss[j]);
        const k = real[j].filter((x) => x > thrG).length;
        const ci = wilson(k, 300);
        return {
          thrG,
          thrP: q95(real[j]),
          rate: pct(k, 300, 1),
          ci: `${(100 * ci[0]).toFixed(1)}–${pct(ci[1], undefined, 1)}`,
        };
      };
      return { rho, passes, at };
    };
    const seed = run("seed");
    const isc = run("isc");
    const s01 = seed.at(0);
    const i01 = isc.at(0);
    expectInCaption(
      page,
      title,
      `neighbour correlation (${seed.rho.toFixed(3)}, ${seed.passes} smoothing passes)`,
      `their 95th-percentile cluster (${mm2(s01.thrG)}) is exceeded by ${s01.rate} of the real splits (95 % CI ${s01.ci})`,
      `the real 95th percentile is ${mm2(s01.thrP)}`,
      `(${i01.rate}, CI ${i01.ci})`,
      `(${seed.at(1).rate} and ${isc.at(1).rate})`,
    );
  });
});

describe("statistics/compare-corrections", () => {
  // ClArenaDemo shows a precomputed file (scripts/make_corrections_arena.mjs): 100 null and 100 signal repetitions
  // with 250 permutations each. Too slow to rerun here, so the test reads the file the demo reads and checks that the
  // reference size agrees with the data.
  const page = "statistics/compare-corrections";
  const title = "Seven thresholds on real cortical maps";
  type Cell = Record<
    "fwe" | "anyDetect" | "sens" | "sensSd",
    Record<string, number>
  > & { nRef: number };
  const arena = JSON.parse(
    readFileSync(DIR + "corrections-arena.json", "utf8"),
  ) as { reps: number; perms: number; cells: Record<string, Cell> };

  it(title, () => {
    const c = arena.cells["isc-25"];
    const c15 = arena.cells["isc-15"];
    const sd = arena.cells["seed-25"];
    const s = surf();
    const t = twoSampleT(surfMap("isc"), s.nV, adults(), children()).t;
    expect(countAbove(t, tThreshold(0.05 / s.nV, 153))).toBe(c.nRef);
    const ci = (k: number) =>
      wilson(k, arena.reps).map((x) => Math.round(100 * x));
    const sens = (cell: Cell, k: string) => pct(cell.sens[k]);
    const ratio = c.sens.cluster01 / c.sens.bonferroni;
    expect(Math.round(ratio)).toBe(9);
    expectInCaption(
      page,
      title,
      `${arena.reps} null and ${arena.reps} signal repetitions, each with its own ${arena.perms}-permutation test`,
      `at least one false positive in ${c.fwe.uncorrected} of 100 random relabellings (95 % interval ${ci(c.fwe.uncorrected).join("–")} %)`,
      `Bonferroni ${c.fwe.bonferroni}, FDR ${c.fwe.fdr}, max-t ${c.fwe.maxt}, cluster CDT .01 ${c.fwe.cluster01}, cluster CDT .001 ${c.fwe.cluster001} and TFCE ${c.fwe.tfce} of 100`,
      `(interval ${ci(c.fwe.tfce).join("–")} %)`,
      `the share of the ${c.nRef} reference vertices found`,
      `Bonferroni ${sens(c, "bonferroni")}, max-t ${sens(c, "maxt")}, cluster CDT .001 ${sens(c, "cluster001")}, TFCE ${sens(c, "tfce")}, FDR ${sens(c, "fdr")} and cluster CDT .01 ${sens(c, "cluster01")}`,
      `(standard deviations up to ${Math.round(100 * Math.max(...Object.values(c.sensSd)))} points)`,
      `TFCE finds nothing in ${arena.reps - c.anyDetect.tfce} of the 100`,
      `(Bonferroni ${sens(c15, "bonferroni")}, max-t ${sens(c15, "maxt")}, TFCE ${sens(c15, "tfce")}, cluster CDT .01 ${sens(c15, "cluster01")})`,
      `FDR ${sens(sd, "fdr")}, cluster CDT .01 ${sens(sd, "cluster01")} and TFCE ${sens(sd, "tfce")} against ${sens(sd, "maxt")} for max-t`,
    );
  });
});

describe("statistics/small-volume", () => {
  const page = "statistics/small-volume";
  const sphere = (centres: [number, number, number][]) => {
    const s = surf();
    const set = new Set<number>();
    for (const c of centres)
      for (const v of sphereRoi(s.mesh.mid, s.mesh.cortex, c, 12)) set.add(v);
    return [...set].sort((x, y) => x - y);
  };
  const MPFC: [number, number, number][] = [
    [-6, 50, 0],
    [6, 50, 0],
  ];

  it("Testing a region chosen in advance", () => {
    // ClSvcDemo: posterior cingulate connectivity, adults vs children; 500 relabellings with rng(1996), q95 of the
    // maximum |t| over the cortex and over each region (the null loop is replicated for the two regions used here).
    const title = "Testing a region chosen in advance";
    const s = surf();
    const Y = surfMap("seed");
    const a = adults();
    const b = children();
    const rows = a.concat(b);
    const kit = twoSampleKit(Y, s.nV, rows);
    const t = kit.t(a);
    const allV = Array.from({ length: s.nV }, (_, v) => v);
    const mpfc = sphere(MPFC);
    const dmn = allV.filter((v) => vertexNetwork(s, v) === 7);
    const { rand } = rng(1996);
    const nul = {
      whole: [] as number[],
      mpfc: [] as number[],
      dmn: [] as number[],
    };
    // The demo also draws for two more regions; they use no random numbers, so leaving them out changes nothing.
    const buf = new Float64Array(s.nV);
    for (let k = 0; k < 500; k++) {
      const tp = kit.t(sample(rows, a.length, rand), buf);
      nul.whole.push(maxAbsIn(tp, allV));
      nul.mpfc.push(maxAbsIn(tp, mpfc));
      nul.dmn.push(maxAbsIn(tp, dmn));
    }
    const whole = q95(nul.whole);
    const roiThr = q95(nul.mpfc);
    const count = (roi: number[], thr: number) =>
      roi.filter((v) => Math.abs(t[v]) > thr).length;
    const bonf = tThreshold(0.05 / mpfc.length, kit.df);
    const tm = twoSampleT(clRoiMeans(Y, s.nV, s.nSub, mpfc), 1, a, b).t[0];
    const tDmn = twoSampleT(clRoiMeans(Y, s.nV, s.nSub, dmn), 1, a, b).t[0];
    expect(count(mpfc, whole)).toBe(0);
    expectInCaption(
      page,
      title,
      `The medial prefrontal peak (|t| = ${num(maxAbsIn(t, mpfc))}) misses the whole-cortex permutation threshold of ${num(whole)}, so no vertex of the region survives`,
      `Within the ${mpfc.length}-vertex region, the permutation threshold drops to ${num(roiThr)} and ${count(mpfc, roiThr)} vertices survive`,
      `Bonferroni over the region (|t| > ${num(bonf)}) keeps ${count(mpfc, bonf)}`,
      `the region average gives t = ${num(tm)}, p = ${tToP(tm, kit.df).toFixed(3).replace(/^0/, "")}`,
      `over the whole default network (${dmn.length} vertices) the small-volume threshold is ${num(q95(nul.dmn))}`,
      `(t = ${num(tDmn)})`,
    );
  });

  it("Circular small-volume correction on null data", () => {
    // ClCircularSvcDemo (its steps() generator replicated): 400 relabellings of 33 vs 122 with rng(4242); Bonferroni
    // within a 12-mm sphere around the peak of the same map, or within the fixed medial prefrontal region.
    const title = "Circular small-volume correction on null data";
    const s = surf();
    const run = (name: MapName) => {
      const Y = surfMap(name);
      const all = s.meta.participants.map((_, i) => i);
      const kit = twoSampleKit(Y, s.nV, all);
      const fixed = [
        ...new Set([
          ...sphereRoi(s.mesh.mid, s.mesh.cortex, MPFC[0], 12),
          ...sphereRoi(s.mesh.mid, s.mesh.cortex, MPFC[1], 12),
        ]),
      ];
      const fixedThr = tThreshold(0.05 / fixed.length, kit.df);
      const { rand } = rng(4242);
      let peakHits = 0;
      let fixedHits = 0;
      const buf = new Float64Array(s.nV);
      for (let k = 0; k < 400; k++) {
        const t = kit.t(sample(all, adults().length, rand), buf);
        let pv = 0;
        for (let v = 0; v < s.nV; v++)
          if (Math.abs(t[v]) > Math.abs(t[pv])) pv = v;
        const roi = sphereRoi(s.mesh.mid, s.mesh.cortex, vertexMni(s, pv), 12);
        if (maxAbsIn(t, roi) > tThreshold(0.05 / roi.length, kit.df))
          peakHits++;
        if (maxAbsIn(t, fixed) > fixedThr) fixedHits++;
      }
      const ci = wilson(peakHits, 400).map((x) => Math.round(100 * x));
      return {
        peak: pct(peakHits, 400),
        ci: `${ci[0]}–${ci[1]} %`,
        fixed: pct(fixedHits, 400, 1),
      };
    };
    const seed = run("seed");
    const isc = run("isc");
    expectInCaption(
      page,
      title,
      `in ${seed.peak} of relabellings for posterior cingulate connectivity (95 % CI ${seed.ci})`,
      `and ${isc.peak} for intersubject correlation (${isc.ci.replace(" %", "")} %)`,
      `gives ${seed.fixed} and ${isc.fixed}`,
    );
  });
});

describe("statistics/tfce", () => {
  const page = "statistics/tfce";

  it("E and H on a toy profile", () => {
    // ClTfce1dDemo: the toy profile and line adjacency copied from the component; TFCE with 100 steps; peak at
    // point 45, plateau at point 135.
    const title = "E and H on a toy profile";
    const N = 200;
    const X = Array.from({ length: N }, (_, i) => i);
    const STAT = Float64Array.from(
      X,
      (i) =>
        4.5 * Math.exp(-(((i - 45) / 4) ** 2)) +
        2.6 / (1 + Math.exp(-(i - 105) / 3)) / (1 + Math.exp((i - 165) / 3)) +
        0.25 * Math.sin(i / 3),
    );
    const ADJ = X.map((i) =>
      Int32Array.from([i - 1, i + 1].filter((j) => j >= 0 && j < N)),
    );
    const AREA = new Float64Array(N).fill(1);
    const ratio = (E: number, H: number) => {
      const t = fastTfce(STAT, ADJ, AREA, { E, H, steps: 100 });
      return t[135] / t[45];
    };
    expectInCaption(
      page,
      title,
      `the plateau scores ${num(ratio(1, 2), 1)} times higher than the peak`,
      `(plateau/peak ${num(ratio(0.5, 2))})`,
      `dominates by a factor of ${Math.round(ratio(2, 2))}`,
      `Raising H to 4 also favours the peak (${num(ratio(1, 4))})`,
      `H = 1 favours the plateau (${num(ratio(1, 1), 1)})`,
    );
  });

  it("TFCE, clusters and vertex-wise correction on real data", () => {
    // ClTfceDemo (null and comparison replicated from the component): 200 relabellings with rng(2009); 95th
    // percentiles of max |t|, the largest cluster at CDT .001 and max |TFCE| (25 steps).
    const title = "TFCE, clusters and vertex-wise correction on real data";
    const s = surf();
    const run = (name: MapName, E: number, H: number) => {
      const Y = surfMap(name);
      const a = adults();
      const rows = a.concat(children());
      const kit = twoSampleKit(Y, s.nV, rows);
      const t = kit.t(a);
      const e = tfceTwoSided(t, s.mesh.adj, s.mesh.cArea, { E, H, steps: 25 });
      const c = tThreshold(0.001, kit.df);
      const { rand } = rng(2009);
      const mt: number[] = [];
      const mc: number[] = [];
      const me: number[] = [];
      const buf = new Float64Array(s.nV);
      for (let k = 0; k < 200; k++) {
        const tp = kit.t(sample(rows, a.length, rand), buf);
        mt.push(maxAbs(tp));
        mc.push(maxClusterTwoSided(tp, s.mesh.adj, c, s.mesh.cArea));
        me.push(
          maxAbs(
            tfceTwoSided(tp, s.mesh.adj, s.mesh.cArea, { E, H, steps: 25 }),
          ),
        );
      }
      const cl = significantClusters(t, s.mesh.adj, c, s.mesh.cArea, q95(mc));
      const tf = Array.from(e, (x) => Math.abs(x) > q95(me));
      let both = 0;
      let only = 0;
      for (let v = 0; v < s.nV; v++) {
        if (tf[v] && cl[v]) both++;
        if (tf[v] && !cl[v]) only++;
      }
      return {
        maxt: countAbove(t, q95(mt)),
        cluster: cl.filter((x) => x !== 0).length,
        tfce: both + only,
        both,
        only,
      };
    };
    const isc = run("isc", 1, 2);
    const isc2 = run("isc", 2, 2);
    const seed = run("seed", 1, 2);
    expect(isc2.only).toBe(0);
    expect(seed.tfce).toBeGreaterThan(0.4 * s.nV);
    expectInCaption(
      page,
      title,
      `vertex-wise max-t keeps ${isc.maxt} vertices, clusters at a CDT of p < .001 keep ${isc.cluster} and TFCE ${isc.tfce}`,
      `TFCE keeps ${isc.both} of the cluster vertices and adds ${isc.only} of its own`,
      `TFCE shrinks to ${isc2.tfce} vertices, all inside the clusters`,
      `max-t keeps ${seed.maxt} vertices, clusters ${seed.cluster}, and TFCE ${int(seed.tfce)}`,
    );
  });
});

/* ---------------------------------------------------------------- group models */

describe("statistics/group-glm", () => {
  // GmGroupGlmDemo (fit and summaries replicated from its useMemo): defaults seed map, mean of everyone, n = 155,
  // seed 1; Cohen's d = t / √n (two groups: t · √(1/nA + 1/nB)), partial r = t / √(t² + df); the median effect is the
  // upper median; the default vertex is the one nearest (−6, 52, −2).
  const page = "statistics/group-glm";
  const title = "A group GLM on 155 real maps";
  type Model = "one-all" | "two" | "age";
  const fit = (name: MapName, model: Model, n = 155) => {
    const s = surf();
    const P = s.meta.participants;
    const elig = model === "age" ? children() : P.map((_, i) => i);
    let rows: number[];
    if (model !== "two") rows = subsample(elig, n, 1);
    else {
      const ad = elig.filter((i) => P[i].group === "adult");
      const ch = elig.filter((i) => P[i].group === "child");
      const na = Math.max(3, Math.round((n * ad.length) / elig.length));
      rows = [
        ...subsample(ad, na, 1),
        ...subsample(ch, Math.max(3, n - na), 2),
      ].sort((a, b) => a - b);
    }
    const age = centre(
      rows.map((i) => P[i].age),
      "grand",
    );
    const X = rows.map((i, k) =>
      model === "one-all"
        ? [1]
        : model === "two"
          ? [1, P[i].group === "adult" ? 1 : 0]
          : [1, age[k]],
    );
    const f = groupGlm(
      surfMap(name),
      s.nV,
      rows,
      X,
      model === "one-all" ? [1] : [0, 1],
    );
    const thr = tCrit(0.001, f.df);
    let k = 1 / Math.sqrt(rows.length);
    if (model === "two") {
      const na = rows.filter((i) => P[i].group === "adult").length;
      k = Math.sqrt(1 / na + 1 / (rows.length - na));
    }
    const effect = Float64Array.from(f.t, (t) =>
      model === "age" ? t / Math.sqrt(t * t + f.df) : t * k,
    );
    const sorted = Float64Array.from(effect).sort();
    const share = (x: number) => `${Math.round((100 * x) / s.nV)} %`;
    return {
      t: f.t,
      effect,
      pos: share(Array.from(f.t).filter((x) => x > thr).length),
      neg: share(Array.from(f.t).filter((x) => x < -thr).length),
      all: share(countAbove(f.t, thr)),
      maxT: maxAbs(f.t),
      medEff: sorted[Math.floor(sorted.length / 2)],
    };
  };

  it(title, () => {
    const s = surf();
    let v = 0;
    let best = Infinity;
    for (let u = 0; u < s.nV; u++) {
      const [a, b, c] = vertexMni(s, u);
      const d = (a + 6) ** 2 + (b - 52) ** 2 + (c + 2) ** 2;
      if (d < best) {
        best = d;
        v = u;
      }
    }
    const all = fit("seed", "one-all");
    const n20 = fit("seed", "one-all", 20);
    const iscTwo = fit("isc", "two");
    const seedTwo = fit("seed", "two");
    const iscAge = fit("isc", "age");
    const seedAge = fit("seed", "age");
    expectInCaption(
      page,
      title,
      `${all.all} of vertices pass p < 0.001 uncorrected (t reaches ${Math.round(all.maxT)} at the seed`,
      `t = ${num(all.t[v], 1)} and Cohen's d = ${num(all.effect[v])})`,
      `with a median d of ${num(all.medEff)}`,
      `${n20.all} of vertices still pass and the median d is unchanged (${num(n20.medEff)})`,
      `higher in adults at ${iscTwo.pos} of vertices and in children at ${iscTwo.neg}`,
      `higher in children at ${seedTwo.neg}`,
      `rises with age at ${iscAge.pos} of vertices (median partial r ${num(iscAge.medEff)}), seed connectivity at ${seedAge.pos}`,
    );
  });
});

describe("statistics/covariates", () => {
  const page = "statistics/covariates";

  it("Adjusting a real group comparison for motion", () => {
    // GmCovariatesDemo (models replicated from its useMemo): all 155, group regressor adult = 1, mean FD (0 if
    // missing), counts at p < 0.001 uncorrected; vertex-average r with motion over every 7th vertex.
    const title = "Adjusting a real group comparison for motion";
    const s = surf();
    const P = s.meta.participants;
    const rows = P.map((_, i) => i);
    const adult = rows.map((i) => (P[i].group === "adult" ? 1 : 0));
    const fd = rows.map((i) => P[i].meanFd ?? 0);
    const age = rows.map((i) => P[i].age);
    type Cov = "none" | "fd-grand" | "fd-group" | "age";
    const design = (c: Cov) => {
      if (c === "none") return rows.map((_, k) => [1, adult[k]]);
      const z =
        c === "age"
          ? centre(age, "grand")
          : centre(fd, c === "fd-grand" ? "grand" : "group", adult);
      return rows.map((_, k) => [1, adult[k], z[k]]);
    };
    const counts = (name: MapName, c: Cov) => {
      const X = design(c);
      const f = groupGlm(
        surfMap(name),
        s.nV,
        rows,
        X,
        X[0].length === 2 ? [0, 1] : [0, 1, 0],
      );
      const thr = tCrit(0.001, f.df);
      return {
        pos: Array.from(f.t).filter((x) => x > thr).length,
        neg: Array.from(f.t).filter((x) => x < -thr).length,
      };
    };
    let rfd = 0;
    for (let v = 0; v < s.nV; v += 7)
      rfd += pearson(vertexColumn(surfMap("isc"), s.nV, rows, v), fd);
    rfd /= Math.ceil(s.nV / 7);
    const none = counts("isc", "none");
    const grand = counts("isc", "fd-grand");
    const group = counts("isc", "fd-group");
    const withAge = counts("isc", "age");
    expect(withAge.pos).toBe(0);
    expectInCaption(
      page,
      title,
      `(correlation of group with mean framewise displacement ${num(pearson(adult, fd))})`,
      `(vertex-average r = ${num(rfd)})`,
      `at ${none.pos} vertices (p < 0.001 uncorrected) and children at ${none.neg}`,
      `centred on everyone gives ${grand.pos} and ${grand.neg}`,
      `(${group.pos} and ${group.neg})`,
      `(correlation with group ${num(pearson(adult, age))}, variance inflation ${num(vif(design("age"), 1), 1)})`,
      `children are higher at ${counts("seed", "none").neg} vertices without covariates and at ${counts("seed", "fd-grand").neg} after adjusting`,
    );
  });

  it("A covariate of interest and a confound: theory of mind and age", () => {
    // GmTomDemo (fit replicated from its useMemo): children with a booklet score, intersubject correlation averaged
    // over a Desikan–Killiany region (both hemispheres), OLS with ToM, + age, + age + motion.
    const title =
      "A covariate of interest and a confound: theory of mind and age";
    const s = surf();
    const P = s.meta.participants;
    const rows = rowsWhere(s, (p) => p.group === "child" && p.tom !== null);
    const model = (
      region: string,
      cov: "none" | "age" | "age+fd",
      centred = false,
    ) => {
      const y = gmRoiMeans(
        surfMap("isc"),
        s.nV,
        rows,
        regionVertices(s, s.mesh.dk, region),
      );
      const mode = centred ? "grand" : "none";
      const tom = centre(
        rows.map((i) => P[i].tom!),
        mode,
      );
      const age = centre(
        rows.map((i) => P[i].age),
        mode,
      );
      const fd = centre(
        rows.map((i) => P[i].meanFd ?? 0),
        mode,
      );
      const X = rows.map((_, k) =>
        cov === "none"
          ? [1, tom[k]]
          : cov === "age"
            ? [1, tom[k], age[k]]
            : [1, tom[k], age[k], fd[k]],
      );
      const f = olsScalar(X, y);
      return { t: f.t[1], b0: f.beta[0], vif: cov === "none" ? 1 : vif(X, 1) };
    };
    const t = (region: string, cov: "none" | "age" | "age+fd") =>
      num(model(region, cov).t);
    const r = pearson(
      rows.map((i) => P[i].age),
      rows.map((i) => P[i].tom!),
    );
    expect(model("supramarginal", "none", true).t).toBeCloseTo(
      model("supramarginal", "none").t,
      10,
    );
    expectInCaption(
      page,
      title,
      `rises with the theory-of-mind booklet score (t = ${t("supramarginal", "none")})`,
      `(r = ${num(r)}, right)`,
      `the ToM slope falls to t = ${t("supramarginal", "age")} (variance inflation ${num(model("supramarginal", "age").vif, 1)})`,
      `with motion as well to t = ${t("supramarginal", "age+fd")}`,
      `the precuneus (${t("precuneus", "none")} to ${t("precuneus", "age")})`,
      `the inferior parietal cortex (${t("inferiorparietal", "none")} to ${t("inferiorparietal", "age")})`,
      `the lateral occipital cortex (${t("lateraloccipital", "none")} to ${t("lateraloccipital", "age")})`,
      `${num(model("supramarginal", "none").b0, 3)} uncentred`,
      `${num(model("supramarginal", "none", true).b0, 3)} centred`,
    );
  });
});

describe("statistics/mixed-effects", () => {
  // GmMixedDemo: mixedRates over 2000 studies, seed 11 with no true effect and seed 12 at the true effect; first-level
  // SE 1; defaults n = 20, between-participant SD 1, SE ratio 4, effect 0.5. Shown with one decimal.
  const page = "statistics/mixed-effects";
  const title = "OLS, fixed effects and mixed effects on simulated studies";
  const rates = (o: Partial<MixedSimParams>) => {
    const p: MixedSimParams = {
      n: 20,
      mu: 0.5,
      sigmaB: 1,
      seW: 1,
      hetero: 4,
      ...o,
    };
    const f = (r: Record<string, number>) =>
      Object.fromEntries(
        Object.entries(r).map(([k, x]) => [k, `${(100 * x).toFixed(1)} %`]),
      );
    return {
      nul: f(mixedRates({ ...p, mu: 0 }, 2000, 11)),
      pow: f(mixedRates(p, 2000, 12)),
    };
  };

  it(title, () => {
    const def = rates({});
    const sd0 = rates({ sigmaB: 0 });
    const small = rates({ sigmaB: 0.3, hetero: 20 });
    const wide = rates({ hetero: 20 });
    expectInCaption(
      page,
      title,
      `fixed effects finds an effect in ${def.nul.ffx} of studies where there is none, while OLS (${def.nul.ols}) and mixed effects (${def.nul.mfx})`,
      `mixed effects detects it in ${def.pow.mfx} of studies and OLS in ${def.pow.ols}`,
      `fixed effects is valid (${sd0.nul.ffx})`,
      `mixed effects detects ${small.pow.mfx} of true effects against ${small.pow.ols} for OLS, with ${small.nul.mfx} false positives`,
      `fixed effects reaches ${wide.nul.ffx} false positives`,
    );
  });
});

describe("statistics/multiverse", () => {
  // GmMultiverseDemo: 144 specifications (runSpec) on four region means; medians are the upper median of the sorted t.
  const page = "statistics/multiverse";
  const title = "One question, 144 analyses";
  const ROIS = [
    "medialorbitofrontal",
    "posteriorcingulate",
    "superiortemporal",
    "inferiorparietal",
  ];
  const run = (name: MapName) => {
    const s = surf();
    const all = s.meta.participants.map((_, i) => i);
    const vals = Object.fromEntries(
      ROIS.map((k) => [
        k,
        gmRoiMeans(surfMap(name), s.nV, all, regionVertices(s, s.mesh.dk, k)),
      ]),
    );
    const res = enumerateSpecs(ROIS)
      .map((sp) => runSpec(sp, vals[sp.roi], s.meta.participants))
      .sort((a, b) => a.t - b.t);
    const medianT = (f: (r: (typeof res)[number]) => boolean) => {
      const sub = res
        .filter(f)
        .map((r) => r.t)
        .sort((a, b) => a - b);
      return num(sub[Math.floor(sub.length / 2)]);
    };
    const pos = res.filter((r) => r.p < 0.05 && r.t > 0).length;
    const neg = res.filter((r) => r.p < 0.05 && r.t < 0).length;
    return { res, pos, neg, neither: res.length - pos - neg, medianT };
  };

  it(title, () => {
    const isc = run("isc");
    const seed = run("seed");
    expect(isc.res.length).toBe(144);
    expectInCaption(
      page,
      title,
      `${isc.neg} of the 144 analyses find children significantly higher (p < 0.05), ${isc.pos} find adults higher and ${isc.neither} neither`,
      `t runs from ${num(isc.res[0].t)} to ${num(isc.res[143].t)} (median ${isc.medianT(() => true)})`,
      `the median t is ${isc.medianT((r) => r.roi === "medialorbitofrontal")} in medial orbitofrontal and ${isc.medianT((r) => r.roi === "posteriorcingulate")} in posterior cingulate cortex but ${isc.medianT((r) => r.roi === "inferiorparietal")} in inferior parietal cortex`,
      `(${isc.medianT((r) => !r.covariate)} without, ${isc.medianT((r) => r.covariate)} with)`,
      `${seed.neg} analyses find children higher, ${seed.pos} adults higher and ${seed.neither} neither`,
      `(median t ${seed.medianT((r) => r.roi === "medialorbitofrontal")} in medial orbitofrontal cortex, ${seed.medianT((r) => r.roi === "posteriorcingulate")} in posterior cingulate cortex)`,
    );
  });
});

/* ---------------------------------------------------------------- validity: Bayes, circularity, power, reliability */

describe("statistics/bayesian", () => {
  // VaBayesDemo (tally replicated from its useMemo): within-person seed contrast (centreRows), participants drawn with
  // sample(all, n, rng(seed · 7919 + n).rand), seed 1, all 155 when n = 155; BF10 > 3 effect, < 1/3 no effect.
  // Percentages as VaParts.pct writes them (no decimals, one below 10 %).
  const page = "statistics/bayesian";
  const title = "Bayes factors and p values on real maps";
  const tally = (n: number, r = Math.SQRT1_2) => {
    const s = surf();
    const C = centreRows(surfMap("seed"), s.nV);
    const all = s.meta.participants.map((_, i) => i);
    const rows = n >= s.nSub ? all : vaSample(all, n, rng(7919 + n).rand);
    const { t } = oneSampleD(C, s.nV, rows);
    let eff = 0;
    let nul = 0;
    let sig = 0;
    let ns = 0;
    let nsNull = 0;
    for (let v = 0; v < s.nV; v++) {
      const bf = jzsBf10(t[v], n, n - 1, r);
      if (bf > 3) eff++;
      else if (bf < 1 / 3) nul++;
      if (tToP(t[v], n - 1) < 0.05) sig++;
      else {
        ns++;
        if (bf < 1 / 3) nsNull++;
      }
    }
    return {
      eff: vaPct(eff / s.nV),
      nul: vaPct(nul / s.nV),
      inc: vaPct(1 - eff / s.nV - nul / s.nV),
      sig: vaPct(sig / s.nV),
      nsNull: vaPct(nsNull / ns),
    };
  };

  it(title, () => {
    const n20 = tally(20);
    const n10 = tally(10);
    const n155 = tally(155);
    expectInCaption(
      page,
      title,
      `With 20 participants, ${n20.sig} of vertices are significant at p < 0.05`,
      `evidence for an effect at ${n20.eff}, evidence for no effect at ${n20.nul} and is inconclusive at ${n20.inc}`,
      `and ${n20.nsNull} of the non-significant vertices show evidence for no effect`,
      `With 10 participants, ${n10.inc} of vertices are inconclusive and only ${n10.nsNull} of the non-significant`,
      `with all 155, ${n155.nsNull} do`,
      `rises from ${tally(20, 0.5).nul} of vertices with a prior scale of 0.5 to ${tally(20, 1.414).nul} with 1.414`,
    );
  });
});

describe("statistics/circularity", () => {
  // VaCircularityDemo (runSplit replicated): children, n = 40 by default, p < 0.001 selection (or the top 10);
  // summary over 50 splits with seeds 1000 + k.
  const page = "statistics/circularity";
  const title =
    "Selecting and measuring in the same children, or in different ones";
  const summary = (score: "tom" | "shuffled", n: number) => {
    const s = surf();
    const Y = surfMap("isc");
    const kids = children();
    let c = 0;
    let ind = 0;
    let passed = 0;
    for (let k = 0; k < 50; k++) {
      const { rand } = rng(1000 + k);
      const pick = vaSample(kids, n, rand);
      const base = pick.map((i) => s.meta.participants[i].tom ?? NaN);
      const x = score === "shuffled" ? shuffled(base, rand) : base;
      const h = Math.floor(n / 2);
      const rA = vertexCorr(Y, s.nV, pick.slice(0, h), x.slice(0, h));
      const sel = selectVertices(rA, criticalR(h, 0.001), 10);
      const rB = vertexCorr(Y, s.nV, pick.slice(h, 2 * h), x.slice(h, 2 * h));
      c += alignedMean(rA, sel) / 50;
      ind += alignedMean(rB, sel) / 50;
      if (!sel.fallback) passed++;
    }
    return { c: num(c), ind: num(ind), passed };
  };

  it(title, () => {
    const sh = summary("shuffled", 40);
    const tom = summary("tom", 40);
    const all = summary("tom", 122);
    const P = surf().meta.participants;
    const kids = children().filter((i) => P[i].tom !== null);
    expectInCaption(
      page,
      title,
      `a mean correlation of ${sh.c} in the selection half and ${sh.ind} in the other half`,
      `some vertex passed p < 0.001 in ${sh.passed} of the 50 splits`,
      `the same-data estimate is ${tom.c} and the independent estimate ${tom.ind}`,
      `(${all.c} against ${all.ind})`,
      `correlates ${num(
        vaPearson(
          kids.map((i) => P[i].tom!),
          kids.map((i) => P[i].age),
        ),
      )} with age`,
    );
  });
});

describe("statistics/power-sample-size", () => {
  // VaPowerDemo (runSteps replicated): 100 pairs of disjoint samples drawn with rng(77 + n); seed contrast
  // (centreRows, Cohen's d) or ISC × age in children (r); p < 0.001; bins of the full-sample effect; replication =
  // share of significant vertices significant again with the same sign; inflation = median over samples of
  // Σ|estimate| / Σ sign · reference at the significant vertices.
  const page = "statistics/power-sample-size";
  const title =
    "Power, replication and inflation by subsampling 155 real participants";
  const run = (mode: "contrast" | "age", n: number, bin: [number, number]) => {
    const s = surf();
    const nV = s.nV;
    const alpha = 0.001;
    let pool: number[];
    let Y: Float32Array;
    let x: number[] = [];
    let ref: Float64Array;
    if (mode === "contrast") {
      pool = s.meta.participants.map((_, i) => i);
      Y = centreRows(surfMap("seed"), nV);
      ref = oneSampleD(Y, nV, pool).d;
    } else {
      pool = children();
      Y = surfMap("isc");
      x = s.meta.participants.map((p) => p.age);
      ref = vertexCorr(
        Y,
        nV,
        pool,
        pool.map((i) => x[i]),
      );
    }
    const test = (rows: number[]) => {
      const sig = new Int8Array(nV);
      if (mode === "contrast") {
        const { d, t } = oneSampleD(Y, nV, rows);
        const tc = tQuantile(1 - alpha / 2, rows.length - 1);
        for (let v = 0; v < nV; v++)
          sig[v] = t[v] > tc ? 1 : t[v] < -tc ? -1 : 0;
        return { est: d, sig };
      }
      const r = vertexCorr(
        Y,
        nV,
        rows,
        rows.map((i) => x[i]),
      );
      const rc = criticalR(rows.length, alpha);
      for (let v = 0; v < nV; v++) sig[v] = r[v] > rc ? 1 : r[v] < -rc ? -1 : 0;
      return { est: r, sig };
    };
    const { rand } = rng(77 + n);
    const count = new Float64Array(nV);
    let repNum = 0;
    let repDen = 0;
    const ratios: number[] = [];
    for (let k = 0; k < 100; k++) {
      const both = vaSample(pool, 2 * n, rand);
      const D = test(both.slice(0, n));
      const R = test(both.slice(n));
      let sEst = 0;
      let sRef = 0;
      let ns = 0;
      for (let v = 0; v < nV; v++) {
        if (!D.sig[v]) continue;
        count[v]++;
        ns++;
        repDen++;
        if (R.sig[v] === D.sig[v]) repNum++;
        sEst += Math.abs(D.est[v]);
        sRef += D.sig[v] * ref[v];
      }
      if (ns) ratios.push(sEst / Math.max(sRef, 1e-9));
    }
    let sp = 0;
    let m = 0;
    for (let v = 0; v < nV; v++)
      if (Math.abs(ref[v]) >= bin[0] && Math.abs(ref[v]) < bin[1]) {
        sp += count[v] / 100;
        m++;
      }
    return {
      power: vaPct(sp / m),
      repl: vaPct(repNum / repDen),
      infl: num(median(ratios)),
    };
  };

  it(title, () => {
    const D: [number, number] = [0.75, 0.9];
    const R: [number, number] = [0.35, 0.5];
    const c10 = run("contrast", 10, D);
    const c20 = run("contrast", 20, D);
    const a30 = run("age", 30, R);
    const a60 = run("age", 60, R);
    expectInCaption(
      page,
      title,
      `is ${c10.power} with 10 participants, ${c20.power} with 20 and ${run("contrast", 40, D).power} with 40`,
      `and ${c20.repl} of the significant vertices with 20 participants are significant again`,
      `inflated by a factor of ${c10.infl} with 10 participants and ${run("contrast", 75, D).infl} with 75`,
      `are detected in ${a30.power} of samples of 30 children, and ${a30.repl} of the significant vertices replicate`,
      `with 60 children, ${a60.power} and ${a60.repl}`,
    );
  });
});

describe("statistics/reliability", () => {
  // VaReliabilityDemo (summaries replicated): ICC maps of the two halves, raw or minus each map's mean (centreRows);
  // the default vertex is the one nearest (−46, −62, 32); identification from the similarity matrix (first → second
  // half), with or without the group mean map removed; medians of the diagonal and off-diagonal similarities.
  const page = "statistics/reliability";
  const title = "Test–retest reliability of real seed maps";

  it(title, () => {
    const s = surf();
    const all = s.meta.participants.map((_, i) => i);
    const h1 = surfMap("seed_h1");
    const h2 = surfMap("seed_h2");
    const raw = iccMaps(h1, h2, s.nV, all);
    const A = centreRows(h1, s.nV);
    const B = centreRows(h2, s.nV);
    const cen = iccMaps(A, B, s.nV, all);
    const net = (k: number) =>
      median(Array.from(cen.icc31).filter((_, u) => vertexNetwork(s, u) === k));
    let v = 0;
    let bd = Infinity;
    for (let u = 0; u < s.nV; u++) {
      const [x, y, z] = vertexMni(s, u);
      const d = Math.hypot(x + 46, y + 62, z - 32);
      if (d < bd) {
        bd = d;
        v = u;
      }
    }
    const sim = (removeMean: boolean) => {
      const R = similarityMatrix(h1, h2, s.nV, all, removeMean);
      const within: number[] = [];
      const between: number[] = [];
      R.forEach((row, i) =>
        row.forEach((r, j) => (i === j ? within : between).push(r)),
      );
      return {
        id: vaPct(identification(R).rows),
        within: num(median(within)),
        between: num(median(between)),
      };
    };
    const s0 = sim(false);
    const s1 = sim(true);
    expectInCaption(
      page,
      title,
      `The median ICC(3,1) over the cortex is ${num(median(raw.icc31))}`,
      `the median is ${num(median(cen.icc31))}, from ${num(net(1))} in the visual network to ${num(net(7))} in the default network`,
      `At the default vertex (${vertexMni(s, v)
        .map((c) => num(Math.round(c), 0))
        .join(
          ", ",
        )}, in the ${YEO7[vertexNetwork(s, v) - 1].toLowerCase()} network) the ICC is ${num(raw.icc31[v])}, so a correlation with a perfectly measured variable could not exceed about ${num(Math.sqrt(raw.icc31[v]))}`,
      `is their own for ${s0.id} of participants (chance ${vaPct(1 / all.length)})`,
      `and ${s1.id} after subtracting the group mean map, which drops the similarity between different participants from ${s0.between} to ${s1.between} and within participants from ${s0.within} to ${s1.within}`,
    );
  });
});
