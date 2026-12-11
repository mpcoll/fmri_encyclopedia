/** Search and filter helpers for the reference pages (comparison matrix, pitfalls). */
import { allTopics } from '../../../data/structure';
import type { ComparePage, MatrixEntry } from '../../../data/comparisons';

const titles = new Map(allTopics.map((t) => [t.id, t.title]));

export function topicTitle(id: string): string {
  return titles.get(id) ?? id;
}

/** Lower-case, accent-free, dash-normalized text for matching. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[–—−]/g, '-').toLowerCase();
}

/** True if every whitespace-separated word of the query occurs in the text. */
export function matchesQuery(text: string, query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const t = normalize(text);
  return words.every((w) => t.includes(w));
}

export interface MatrixHit {
  pageId: string;
  section: string;
  index: number;
  entry: MatrixEntry;
}

/**
 * Rows of the matrix for a section ('all' or a section id) and a query. A method matches if the
 * query words occur in its row, in its column of the page's full table, or in the page's title and
 * bottom line.
 */
export function filterMatrix(pages: ComparePage[], section: string, query: string): MatrixHit[] {
  const out: MatrixHit[] = [];
  for (const p of pages) {
    const sec = p.id.split('/')[0];
    if (section !== 'all' && sec !== section) continue;
    const pageText = `${topicTitle(p.id)} ${p.bottomLine}`;
    p.entries.forEach((e, i) => {
      const column = p.table.rows.map((r) => `${r.criterion} ${r.cells[i]}`).join(' ');
      const text = `${pageText} ${e.method} ${e.use} ${e.strengths} ${e.risk} ${column} ${e.page ? topicTitle(e.page) : ''}`;
      if (matchesQuery(text, query)) out.push({ pageId: p.id, section: sec, index: i, entry: e });
    });
  }
  return out;
}
