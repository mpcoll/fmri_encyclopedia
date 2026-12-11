/**
 * Caption tests, reporting section: each demo's key caption numbers recomputed with the same library calls,
 * seeds and settings as the component (see helpers.ts for the approach). Where a computation lives only inside
 * the component, the few lines are replicated here and marked as such.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { colormaps } from "../../../dsp/colormaps";
import { rng } from "../../glm";
import {
  findClusters,
  groupGlm,
  oneSampleT,
  quantile,
  shuffled,
  tToP,
  twoSampleT,
} from "../../groupstats";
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
import {
  CHECKLIST,
  SECTIONS,
  SITE_EXAMPLE,
  completeness,
} from "../../reporting-checklist";
import {
  ale,
  aleNullMax,
  buildKernels,
  dice,
  localPeaks,
  normQuantile,
  stouffer,
  tToZ,
} from "../../reporting-meta";
import {
  activationBayesFactor,
  composition,
  flatShare,
  jet,
  lightnessProfile,
  peakPosition,
  peakTable,
  reversePosterior,
  turningPoints,
} from "../../reporting-vis";
import { tQuantile } from "../../stats";
import { caption } from "../mdx-demos";
import { int, num } from "./helpers";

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
/** Coordinates as the demos write them (rounded), with the caption's U+2212 minus. */
const xyz = (v: number[]) => v.map((x) => num(Math.round(x), 0)).join(", ");
const pct0 = (x: number) => `${Math.round(100 * x)} %`;

describe("reporting/coordinates-labels", () => {
  // RvPeakDemo: t maps as in its tMap(); peakTable at |t| > 3.5 (8 rows); compositions of Desikan–Killiany regions
  // and Yeo networks over the selected cluster's vertices.
  const page = "reporting/coordinates-labels";
  const title = "A live peak table from real data";

  it(title, () => {
    const s = surf();
    const tGroup = twoSampleT(surfMap("isc"), s.nV, adults(), children()).t;
    const kids = children();
    const ages = kids.map((i) => s.meta.participants[i].age);
    const m = ages.reduce((a, b) => a + b, 0) / ages.length;
    const tAge = groupGlm(
      surfMap("isc"),
      s.nV,
      kids,
      ages.map((a) => [1, a - m]),
      [0, 1],
    ).t;
    const rows = peakTable(s, tGroup, 3.5, 8);
    const [c1, c2, c3] = rows;
    const shift = (r: (typeof rows)[number]) =>
      num(
        Math.hypot(
          r.mni[0] - r.tal[0],
          r.mni[1] - r.tal[1],
          r.mni[2] - r.tal[2],
        ),
        1,
      );
    const cm2 = (r: (typeof rows)[number]) => (r.areaMm2 / 100).toFixed(1);
    const dk = composition(c1.vertices, (v) => vertexRegion(s, v));
    const yeo = composition(c1.vertices, (v) =>
      vertexNetwork(s, v) ? YEO7[vertexNetwork(s, v) - 1] : "none",
    );
    const yeo3 = composition(c3.vertices, (v) =>
      vertexNetwork(s, v) ? YEO7[vertexNetwork(s, v) - 1] : "none",
    );
    expect([c1.sign, c2.sign, c3.sign]).toEqual([1, 1, -1]);
    expect([c1.region, c2.region, c3.region]).toEqual([
      "L lateraloccipital",
      "R lateraloccipital",
      "L posteriorcingulate",
    ]);
    expect([c1.network, c2.network]).toEqual(["Visual", "Visual"]);
    expect(dk.slice(0, 4).map((x) => x.label)).toEqual([
      "L lateraloccipital",
      "L fusiform",
      "L inferiorparietal",
      "L superiorparietal",
    ]);
    expect(yeo.slice(0, 2).map((x) => x.label)).toEqual([
      "Visual",
      "Dorsal attention",
    ]);
    expect(
      yeo3
        .slice(0, 2)
        .map((x) => x.label)
        .sort(),
    ).toEqual(["Default", "Frontoparietal"]);
    expect(yeo3[0].share).toBeCloseTo(yeo3[1].share, 10);
    const childMax = Math.max(
      ...rows.filter((r) => r.sign < 0).map((r) => r.areaMm2),
    );
    const age = peakTable(s, tAge, 3.5, 8)[0];
    expect(age.region).toBe("L inferiorparietal");
    expectInCaption(
      page,
      title,
      `${cm2(c1)} cm², peak t = ${num(c1.peak)} at MNI (${xyz(c1.mni)})`,
      `${cm2(c2)} cm², t = ${num(c2.peak)} at (${xyz(c2.mni)})`,
      `moves it by ${shift(c1)} mm, to (${xyz(c1.tal)}); the second moves by ${shift(c2)} mm`,
      `its ${c1.vertices.length} vertices cover ${dk.length} Desikan regions (lateral occipital ${pct0(dk[0].share)}, fusiform ${pct0(dk[1].share)}, inferior parietal ${pct0(dk[2].share)}, superior parietal ${pct0(dk[3].share)}, and ${dk.length - 4} more)`,
      `and ${yeo.length} Yeo networks (visual ${pct0(yeo[0].share)}, dorsal attention ${pct0(yeo[1].share)})`,
      `(${(childMax / 100).toFixed(1)} cm² and below)`,
      `cluster 3 (peak t = ${num(c3.peak)} at (${xyz(c3.mni)}), left posterior cingulate)`,
      `the largest cluster (${cm2(age)} cm², t = ${num(age.peak)} in left inferior parietal cortex) spans ${age.vertices.length} vertices, ${composition(age.vertices, (v) => vertexRegion(s, v)).length} regions and ${composition(age.vertices, (v) => String(vertexNetwork(s, v))).length} networks`,
    );
  });
});

describe("reporting/meta-analysis", () => {
  // RrMetaDemo (its useMemo blocks replicated): per-participant first-minus-second-half seed maps; studies drawn with
  // rng(4242 + 97 · draw); known effect = Gaussian bump (SD 8 mm) at the vertex nearest (−56, −30, 8), scaled by
  // d · the full-sample SD; peaks at p < .001 (one-sided), 8 mm apart; ALE null of 1000 relocations with rng(777);
  // Stouffer with Bonferroni; "far" = more than 10 mm from every reference vertex.
  const page = "reporting/meta-analysis";
  const title = "Peaks or maps";
  let baseCache: ReturnType<typeof makeBase> | null = null;
  const makeBase = () => {
    const s = surf();
    const nV = s.nV;
    const N = s.nSub;
    const h1 = surfMap("seed_h1");
    const h2 = surfMap("seed_h2");
    const Y = new Float32Array(N * nV);
    for (let i = 0; i < Y.length; i++) Y[i] = h1[i] - h2[i];
    const xyzs = new Float64Array(nV * 3);
    for (let v = 0; v < nV; v++) xyzs.set(vertexMni(s, v), v * 3);
    const all = [...Array(N).keys()];
    const refT = oneSampleT(Y, nV, all);
    let c = 0;
    let best = Infinity;
    for (let v = 0; v < nV; v++) {
      const dd = Math.hypot(
        xyzs[v * 3] + 56,
        xyzs[v * 3 + 1] + 30,
        xyzs[v * 3 + 2] - 8,
      );
      if (dd < best) {
        best = dd;
        c = v;
      }
    }
    const blob = new Float64Array(nV);
    for (let v = 0; v < nV; v++) {
      const d2 =
        (xyzs[v * 3] - xyzs[c * 3]) ** 2 +
        (xyzs[v * 3 + 1] - xyzs[c * 3 + 1]) ** 2 +
        (xyzs[v * 3 + 2] - xyzs[c * 3 + 2]) ** 2;
      blob[v] = Math.exp(-d2 / (2 * 64));
    }
    return { nV, N, Y, xyz: xyzs, all, refT, blob };
  };
  const meta = (o: {
    mode?: "known" | "real";
    K?: number;
    n?: number;
    d?: number;
    pThr?: number;
    fwhm?: number;
    draw?: number;
  }) => {
    const s = surf();
    const {
      mode = "known",
      K = mode === "real" ? 8 : 20,
      d = 0.8,
      pThr = 0.001,
      fwhm = 12,
      draw = 1,
    } = o;
    const base = (baseCache ??= makeBase());
    const { nV, N, Y, xyz: X, all, refT, blob } = base;
    const n =
      mode === "real" ? Math.min(o.n ?? 19, Math.floor(N / K)) : (o.n ?? 20);
    const { rand } = rng(4242 + 97 * draw);
    const order = shuffled(all, rand);
    const tPeak = tQuantile(1 - pThr, n - 1);
    const foci: number[][] = [];
    const z: Float64Array[] = [];
    const M = new Float32Array(n * nV);
    const idx = [...Array(n).keys()];
    for (let j = 0; j < K; j++) {
      let t: Float64Array;
      if (mode === "real")
        t = oneSampleT(Y, nV, order.slice(j * n, (j + 1) * n)).t;
      else {
        const rows = shuffled(all, rand).slice(0, n);
        rows.forEach((r, i) => {
          const sg = rand() < 0.5 ? -1 : 1;
          for (let v = 0; v < nV; v++)
            M[i * nV + v] = sg * Y[r * nV + v] + d * refT.sd[v] * blob[v];
        });
        t = oneSampleT(M, nV, idx).t;
      }
      foci.push(localPeaks(t, s.mesh.adj, tPeak, X, 8));
      z.push(Float64Array.from(t, (x) => tToZ(x, n - 1)));
    }
    const tBonf = tQuantile(1 - 0.05 / nV, N - 1);
    const ref =
      mode === "real"
        ? Uint8Array.from(refT.t, (x) => (x > tBonf ? 1 : 0))
        : Uint8Array.from(blob, (b) => (b > 0.5 ? 1 : 0));
    const kernels = buildKernels(X, s.mesh.cArea, fwhm);
    const nullMax = aleNullMax(
      foci.map((f) => f.length),
      kernels,
      nV,
      1000,
      rng(777).rand,
    );
    const aleMap = ale(foci, kernels, nV);
    const aleThr = quantile(nullMax, 0.95);
    const aleSig = Uint8Array.from(aleMap, (x) => (x > aleThr ? 1 : 0));
    const ibmaSig = Uint8Array.from(stouffer(z), (x) =>
      x > normQuantile(1 - 0.05 / nV) ? 1 : 0,
    );
    const refIdx = [...ref.keys()].filter((v) => ref[v]);
    const nearRef = new Uint8Array(nV);
    for (let v = 0; v < nV; v++)
      for (const r of refIdx)
        if (
          Math.hypot(
            X[v * 3] - X[r * 3],
            X[v * 3 + 1] - X[r * 3 + 1],
            X[v * 3 + 2] - X[r * 3 + 2],
          ) <= 10
        ) {
          nearRef[v] = 1;
          break;
        }
    const allFoci = foci.flat();
    const summary = (sig: Uint8Array) => ({
      n: sig.reduce((a, b) => a + b, 0),
      found: refIdx.filter((v) => sig[v]).length,
      rec: pct0(
        refIdx.filter((v) => sig[v]).length / Math.max(1, refIdx.length),
      ),
      dice: dice(sig, ref).toFixed(2),
      far: [...sig.keys()].filter((v) => sig[v] && !nearRef[v]).length,
    });
    let alePeak = 0;
    for (let v = 1; v < nV; v++) if (aleMap[v] > aleMap[alePeak]) alePeak = v;
    return {
      nRef: refIdx.length,
      tBonf,
      aleThr,
      ale: summary(aleSig),
      ibma: summary(ibmaSig),
      foci: allFoci.length,
      near: allFoci.filter((f) => nearRef[f]).length,
      empty: foci.filter((f) => f.length === 0).length,
      alePeakRegion: vertexRegion(s, alePeak),
    };
  };

  it(title, () => {
    const def = meta({});
    const k10 = meta({ K: 10 });
    const weak = meta({ d: 0.5 });
    const p01 = meta({ d: 0.5, pThr: 0.01 });
    const f8 = meta({ fwhm: 8 });
    const f20 = meta({ fwhm: 20 });
    const real = meta({ mode: "real" });
    const real2 = meta({ mode: "real", draw: 2 });
    const real3 = meta({ mode: "real", draw: 3 });
    expect([def.ale.far, def.ibma.far]).toEqual([0, 0]);
    expect(k10.ibma.rec).toBe("100 %");
    expect(weak.ibma.found).toBe(weak.nRef);
    expect([real.ale.n, real2.ale.n, real3.ale.n]).toEqual([0, 0, 0]);
    expect(real.alePeakRegion).toBe("R lateralorbitofrontal");
    expectInCaption(
      page,
      title,
      `(${def.nRef} vertices above half its peak, left superior temporal)`,
      `the studies report ${def.foci} peaks, ${def.near} of them within 10 mm of the effect, and ${def.empty} studies report no peak at all`,
      `threshold ${def.aleThr.toFixed(3)} from 1000 random relocations of the foci) finds ${def.ale.n} vertices and all ${def.ale.found} true ones (Dice ${def.ale.dice})`,
      `Stouffer finds ${def.ibma.n}, including all ${def.ibma.found} true ones`,
      `lowers its Dice to ${def.ibma.dice}`,
      `With 10 studies ALE recovers ${k10.ale.rec} of the effect`,
      `${weak.empty} of the 20 studies report no peak and ALE finds ${weak.ale.n} vertices (${weak.ale.rec})`,
      `still finds all ${weak.ibma.found} (${weak.ibma.n} vertices)`,
      `brings ALE back to ${p01.ale.rec} at the cost of ${p01.foci} peaks`,
      `${f8.ale.n} vertices at 8 mm, ${f20.ale.n} at 20 mm (${f20.ale.far} of them far from the effect)`,
      `${real.nRef} vertices at t > ${num(real.tBonf)}, Bonferroni`,
      `Stouffer finds ${real.ibma.n} vertices, ${real.ibma.rec} of the reference (Dice ${real.ibma.dice}, ${real.ibma.far} vertices more than 10 mm from it)`,
      `although ${real.near} of the ${real.foci} reported peaks lie within 10 mm of the reference`,
      `(Stouffer Dice ${real2.ibma.dice} and ${real3.ibma.dice}, ALE nothing)`,
    );
  });
});

describe("reporting/open-science", () => {
  // RrShareDemo: the reuse rules live only in the component; replicated here (each reuse needs any one of its
  // alternatives fully shared).
  const page = "reporting/open-science";
  const title = "What can others do with your study?";
  type Item = "peaks" | "maps" | "deriv" | "raw" | "code" | "prereg";
  const REUSES: Item[][][] = [
    [["peaks"], ["maps"], ["deriv"], ["raw"]],
    [["maps"], ["deriv", "code"], ["raw", "code"]],
    [["maps"], ["deriv", "code"], ["raw", "code"]],
    [
      ["raw", "code"],
      ["deriv", "code"],
    ],
    [["deriv"], ["raw"]],
    [["raw"]],
    [["raw"], ["deriv"]],
    [["prereg"]],
  ];
  const nOk = (shared: Item[]) =>
    REUSES.filter((any) =>
      any.some((alt) => alt.every((i) => shared.includes(i))),
    ).length;

  it(title, () => {
    expectInCaption(
      page,
      title,
      `A paper with a peak table allows ${nOk(["peaks"])} of ${REUSES.length} kinds of reuse`,
      `(raw data in BIDS and preprocessed derivatives) allows ${nOk(["raw", "deriv"])}:`,
      `allows all ${nOk(["peaks", "maps", "deriv", "raw", "code", "prereg"])}`,
    );
  });
});

describe("reporting/reporting-guidelines", () => {
  // RrChecklistDemo: completeness() of the site's prefilled values.
  const page = "reporting/reporting-guidelines";
  const title = "A checklist that writes the methods";

  it(title, () => {
    const c = completeness(SITE_EXAMPLE);
    const sec = (k: number) => c.bySection[SECTIONS[k]];
    expect(c.total).toBe(CHECKLIST.length);
    expect(sec(0)[0]).toBe(sec(0)[1]);
    expect(sec(4)[0]).toBe(0);
    expectInCaption(
      page,
      title,
      `${c.done} of the ${c.total} items`,
      `(all ${sec(0)[1]} for participants and design, ${sec(1)[0]} of ${sec(1)[1]} for acquisition, ${sec(2)[0]} of ${sec(2)[1]} for preprocessing, ${sec(3)[0]} of ${sec(3)[1]} for the statistical model, none of the ${sec(4)[1]} for inference, ${sec(5)[0]} of ${sec(5)[1]} for results and sharing)`,
    );
  });
});

describe("reporting/reverse-inference", () => {
  // RvReverseDemo: 100 hypothetical studies, Math.round(prior · 100) with the process, counts rounded as there.
  const page = "reporting/reverse-inference";
  const title = "Reverse inference as Bayes' rule";
  const calc = (hit: number, other: number, prior: number) => {
    const withP = Math.round(prior * 100);
    const actP = Math.round(hit * withP);
    const actO = Math.round(other * (100 - withP));
    return {
      post: reversePosterior(hit, other, prior).toFixed(2),
      bf: activationBayesFactor(hit, other),
      act: actP + actO,
      actP,
    };
  };

  it(title, () => {
    const many = calc(0.8, 0.5, 0.5);
    const sel = calc(0.8, 0.1, 0.5);
    const sel1 = calc(0.8, 0.1, 0.1);
    const many1 = calc(0.8, 0.5, 0.1);
    expectInCaption(
      page,
      title,
      `${many.act} of 100 hypothetical studies show activation, only ${many.actP} of them with the process, and the posterior is ${many.post}: the observation multiplies the odds by ${many.bf.toFixed(1)}`,
      `${sel.actP} of the ${sel.act} active studies engage the process: posterior ${sel.post}, odds multiplied by ${Math.round(sel.bf)}`,
      `(0.4 against 0.3) gives ${calc(0.4, 0.3, 0.5).post}`,
      `the selective region gives a posterior of only ${sel1.post} (${sel1.actP} of ${sel1.act} active studies), and the unselective one ${many1.post} (${many1.actP} of ${many1.act})`,
    );
  });
});

describe("reporting/visualization", () => {
  const page = "reporting/visualization";

  it("One real map, three displays", () => {
    // RvVisDemo (counts replicated from its useMemo): adults − children t; vertices with t ≥ thr or ≤ −thr; clusters
    // of each sign; shares as its pctf (one decimal below 10 %).
    const title = "One real map, three displays";
    const s = surf();
    const pctf = (x: number) => `${(100 * x).toFixed(x < 0.1 ? 1 : 0)} %`;
    const at = (name: MapName, thr: number) => {
      const { t, df } = twoSampleT(surfMap(name), s.nV, adults(), children());
      const pos = Array.from(t).filter((x) => x >= thr).length;
      const neg = Array.from(t).filter((x) => x <= -thr).length;
      const cl = (sign: number) =>
        findClusters(
          Float64Array.from(t, (x) => sign * x),
          s.mesh.adj,
          thr,
          s.mesh.cArea,
        ).size.length;
      return {
        pos,
        neg,
        clPos: cl(1),
        clNeg: cl(-1),
        hidden: pctf(1 - (pos + neg) / s.nV),
        df,
      };
    };
    const def = at("isc", 3.36);
    const lo = at("isc", 2);
    const hi = at("isc", 4.6);
    const seed = at("seed", 4.6);
    expectInCaption(
      page,
      title,
      `(t, df = ${def.df}), at the default threshold |t| = 3.36 (p ≈ ${tToP(3.36, def.df).toFixed(3).replace(/^0/, "")} uncorrected)`,
      `${def.pos} vertices (${pctf(def.pos / s.nV)} of ${int(s.nV)}) are coloured where adults are higher, in ${def.clPos} clusters`,
      `and ${def.neg} (${pctf(def.neg / s.nV)}, ${def.clNeg} clusters) where children are higher; ${def.hidden} of the cortex looks blank`,
      `Lower the threshold to 2.00 and ${lo.hidden} is hidden (${lo.pos} and ${lo.neg} vertices coloured)`,
      `just above the Bonferroni value of ${num(tQuantile(1 - 0.025 / s.nV, def.df))}, and ${hi.hidden} is hidden, with only ${hi.neg} vertices left where children are higher`,
      `the ${def.neg} vertices where children are higher disappear`,
      `at |t| = 4.60, ${seed.neg} vertices where children are higher and ${seed.pos} where adults are`,
    );
  });

  it("What a colour map does to a smooth bump", () => {
    // RvColormapDemo: lightness profiles of the lookup tables; reversals counted with turningPoints(L, 2).
    const title = "What a colour map does to a smooth bump";
    const prof = (lut: Uint8ClampedArray) => {
      const L = lightnessProfile(lut);
      return {
        lo: L[0].toFixed(0),
        hi: L[255].toFixed(0),
        peak: `${(100 * peakPosition(L)).toFixed(0)} %`,
        turns: turningPoints(L, 2),
        flat: `${(100 * flatShare(L)).toFixed(0)} %`,
      };
    };
    const j = prof(jet);
    const v = prof(colormaps.viridis);
    const rb = prof(colormaps.rdbu);
    const g = prof(colormaps.gray);
    expect(j.turns).toBe(1);
    expect([v.turns, g.turns]).toEqual([0, 0]);
    expect(rb.lo).toBe(rb.hi);
    expectInCaption(
      page,
      title,
      `lightness goes from ${j.lo} at the low end up to a maximum at ${j.peak} of the scale (yellow) and back down to ${j.hi} at the high end`,
      `nearly flat along ${j.flat} of the scale`,
      `Viridis rises monotonically from ${v.lo} to ${v.hi} with no reversal`,
      `lightest exactly in the middle (${rb.peak}) and equally dark at both ends (${rb.lo})`,
      `Grey runs from ${g.lo} to ${g.hi} without reversal`,
    );
  });
});
