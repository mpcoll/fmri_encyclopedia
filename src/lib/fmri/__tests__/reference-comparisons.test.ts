import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allTopics } from '../../../data/structure';
import { COMPARE_PAGES, RISK_ROWS, USE_ROWS } from '../../../data/comparisons';
import { PITFALLS, PITFALL_GROUPS } from '../../../data/pitfalls';
import { CHEAT_STAGES } from '../../../data/cheatsheets';
import { filterMatrix, matchesQuery } from '../../../components/demos/reference/rfFilter';

const ids = new Set(allTopics.map((t) => t.id));

/** Plain text of a markdown table cell, as stored in comparisons.ts. */
function clean(c: string): string {
  return c
    .replace(/\s*<Cite[^>]*\/>/g, '')
    .replace(/\*\*/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/`/g, '')
    .replace(/(^|[^\w*])\*([^*]+)\*(?![\w*])/g, '$1$2')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();
}

/** First compare table of an MDX page: methods and rows. */
function readCompareTable(id: string) {
  const src = readFileSync(`src/content/topics/${id}.mdx`, 'utf8');
  const m = src.match(/<div class="compare-table">\s*([\s\S]*?)\s*<\/div>/);
  if (!m) throw new Error(`no compare table in ${id}`);
  const lines = m[1].split('\n').filter((l) => l.trim().startsWith('|'));
  const split = (l: string) => l.trim().split('|').slice(1, -1);
  const methods = split(lines[0]).map(clean).slice(1);
  const rows = lines.slice(2).map((l) => {
    const cells = split(l).map(clean);
    return { criterion: cells[0], cells: cells.slice(1) };
  });
  return { methods, rows };
}

describe('comparison matrix data', () => {
  it('covers every compare page in structure.ts except the matrix itself', () => {
    const compareIds = allTopics
      .filter((t) => t.kind === 'compare' && t.id !== 'reference/comparison-matrix')
      .map((t) => t.id)
      .sort();
    expect(COMPARE_PAGES.map((p) => p.id).sort()).toEqual(compareIds);
  });

  for (const page of COMPARE_PAGES) {
    it(`${page.id}: table matches the page`, () => {
      expect(page.table).toEqual(readCompareTable(page.id));
    });

    it(`${page.id}: one entry per method, copied rows verbatim, valid links`, () => {
      expect(page.entries.map((e) => e.method)).toEqual(page.table.methods);
      for (const row of page.table.rows) {
        if (USE_ROWS.includes(row.criterion)) expect(page.entries.map((e) => e.use)).toEqual(row.cells);
        if (RISK_ROWS.includes(row.criterion)) expect(page.entries.map((e) => e.risk)).toEqual(row.cells);
      }
      for (const e of page.entries) {
        if (e.page !== null) expect(ids.has(e.page), e.page).toBe(true);
        expect(e.use && e.strengths && e.risk).toBeTruthy();
      }
      expect(page.bottomLine.length).toBeGreaterThan(20);
      expect(page.bottomLine.length).toBeLessThan(260);
    });
  }
});

describe('pitfalls and cheat sheets', () => {
  it('pitfalls: 30–50 items, every group used, links resolve, no duplicate titles', () => {
    expect(PITFALLS.length).toBeGreaterThanOrEqual(30);
    expect(PITFALLS.length).toBeLessThanOrEqual(50);
    for (const g of PITFALL_GROUPS) expect(PITFALLS.some((p) => p.group === g.id)).toBe(true);
    for (const p of PITFALLS) {
      expect(p.pages.length).toBeGreaterThan(0);
      for (const id of p.pages) expect(ids.has(id), id).toBe(true);
    }
    expect(new Set(PITFALLS.map((p) => p.title)).size).toBe(PITFALLS.length);
  });

  it('cheat sheets: the seven pipeline stages, links resolve and pages are written', () => {
    expect(CHEAT_STAGES.map((s) => s.id)).toEqual(['design', 'acquisition', 'preprocessing', 'glm', 'connectivity', 'group', 'reporting']);
    for (const s of CHEAT_STAGES) {
      expect(s.defaults.length).toBeGreaterThan(3);
      for (const d of s.defaults) {
        expect(ids.has(d.page), d.page).toBe(true);
        // The justifying page must exist and contain a Decisions block.
        expect(readFileSync(`src/content/topics/${d.page}.mdx`, 'utf8')).toContain('<Decisions');
      }
    }
  });
});

describe('matrix filter', () => {
  it('matches every word of the query, case- and accent-insensitively', () => {
    expect(matchesQuery('Partial (Ledoit–Wolf) direct links', 'ledoit direct')).toBe(true);
    expect(matchesQuery('Pearson correlation', 'pearson direct')).toBe(false);
    expect(matchesQuery('anything', '   ')).toBe(true);
  });

  it('filters by section and query, keeping page order', () => {
    const all = filterMatrix(COMPARE_PAGES, 'all', '');
    expect(all.length).toBe(COMPARE_PAGES.reduce((n, p) => n + p.entries.length, 0));
    const conn = filterMatrix(COMPARE_PAGES, 'connectivity', '');
    expect(conn.every((r) => r.pageId.startsWith('connectivity/'))).toBe(true);
    const fdr = filterMatrix(COMPARE_PAGES, 'all', 'false discoveries');
    expect(fdr.map((r) => r.entry.method)).toEqual(['FDR (q < .05)']);
    // A query that matches a page's title or bottom line keeps all of its methods.
    const smooth = filterMatrix(COMPARE_PAGES, 'all', 'smoothing kernels');
    expect(smooth.length).toBe(4);
  });
});
