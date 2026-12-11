/**
 * Precomputes the multiple-comparison corrections arena (statistics/compare-corrections) on the real ds000228
 * surface maps, with the same TypeScript code the browser uses (src/lib/fmri/group-cluster.ts, loaded through Vite).
 *
 * For each map (seed, isc) and group size n (15, 25 per group):
 *   null repetitions:   2n participants drawn from all 155 and split at random — any significant vertex is a
 *                       family-wise error;
 *   signal repetitions: n adults and n children drawn at random — detections are compared with a reference map,
 *                       the adults-versus-children t map of all 155 participants thresholded with Bonferroni.
 * Every repetition runs every method with its own label permutations (two-sided, α = .05).
 *
 * Usage (from the repository root): node scripts/make_corrections_arena.mjs [repetitions] [permutations]
 * Writes public/demo-data/real-surface/corrections-arena.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const REPS = Number(process.argv[2] ?? 100);
const PERMS = Number(process.argv[3] ?? 250);
const SIZES = [15, 25];
const MAPS = ['seed', 'isc'];
const DIR = 'public/demo-data/real-surface/';

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
});
const L = await server.ssrLoadModule('/src/lib/fmri/group-cluster.ts');
const R = await server.ssrLoadModule('/src/lib/fmri/realsurface.ts');
const S = await server.ssrLoadModule('/src/lib/fmri/groupstats.ts');
const G = await server.ssrLoadModule('/src/lib/fmri/glm.ts');

const s = R.buildSurface(JSON.parse(readFileSync(DIR + 'mesh.json', 'utf8')), JSON.parse(readFileSync(DIR + 'meta.json', 'utf8')));
const all = s.meta.participants.map((_, i) => i);
const adults = all.filter((i) => s.meta.participants[i].group === 'adult');
const children = all.filter((i) => s.meta.participants[i].group === 'child');
const keys = L.METHODS.map((m) => m.key);
const out = { reps: REPS, perms: PERMS, sizes: SIZES, methods: L.METHODS, cells: {} };

for (const map of MAPS) {
  const Y = R.decodeMap(readFileSync(DIR + map + '.bin').buffer, s.meta.scales[map]);
  const full = S.twoSampleT(Y, s.nV, adults, children);
  const refThr = L.tThreshold(0.05 / s.nV, full.df);
  const ref = Uint8Array.from(full.t, (t) => (Math.abs(t) > refThr ? 1 : 0));
  const flat = Uint8Array.from(full.t, (t) => (Math.abs(t) < 2 ? 1 : 0));
  const nRef = ref.reduce((a, b) => a + b, 0);
  for (const n of SIZES) {
    const t0 = Date.now();
    const { rand } = G.rng(1000 * n + (map === 'seed' ? 1 : 2));
    const cell = { nRef, refThr, fwe: {}, anyDetect: {}, sens: {}, sensSd: {}, flatShare: {}, nDetected: {}, freq: {} };
    for (const k of keys) {
      cell.fwe[k] = 0;
      cell.anyDetect[k] = 0;
      cell.sens[k] = 0;
      cell.sensSd[k] = 0;
      cell.flatShare[k] = 0;
      cell.nDetected[k] = 0;
      cell.freq[k] = new Uint16Array(s.nV);
    }
    for (let r = 0; r < REPS; r++) {
      const pool = L.sample(all, 2 * n, rand);
      const nul = L.runAllMethods(Y, s.nV, pool.slice(0, n), pool.slice(n), s.mesh.adj, s.mesh.cArea, PERMS, rand);
      for (const k of keys) if (nul.sig[k].some((x) => x)) cell.fwe[k]++;
      const sig = L.runAllMethods(Y, s.nV, L.sample(adults, n, rand), L.sample(children, n, rand), s.mesh.adj, s.mesh.cArea, PERMS, rand);
      for (const k of keys) {
        let hit = 0;
        let det = 0;
        let fl = 0;
        for (let v = 0; v < s.nV; v++) {
          if (!sig.sig[k][v]) continue;
          det++;
          cell.freq[k][v]++;
          if (ref[v]) hit++;
          if (flat[v]) fl++;
        }
        const se = hit / nRef;
        cell.sens[k] += se;
        cell.sensSd[k] += se * se;
        if (det) {
          cell.anyDetect[k]++;
          cell.flatShare[k] += fl / det;
        }
        cell.nDetected[k] += det;
      }
      if (r % 10 === 9) console.log(map, n, r + 1, `${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
    for (const k of keys) {
      const m = cell.sens[k] / REPS;
      cell.sensSd[k] = Math.sqrt(Math.max(cell.sensSd[k] / REPS - m * m, 0));
      cell.sens[k] = m;
      cell.flatShare[k] = cell.anyDetect[k] ? cell.flatShare[k] / cell.anyDetect[k] : 0;
      cell.nDetected[k] /= REPS;
      // Detection frequency maps (0–255 = 0–100 % of signal repetitions), kept for the larger groups only.
      if (n === SIZES[SIZES.length - 1])
        cell.freq[k] = Buffer.from(Uint8Array.from(cell.freq[k], (c) => Math.round((255 * c) / REPS))).toString('base64');
      else delete cell.freq[k];
    }
    out.cells[`${map}-${n}`] = cell;
  }
}
writeFileSync(DIR + 'corrections-arena.json', JSON.stringify(out));
console.log('wrote', DIR + 'corrections-arena.json');
await server.close();
