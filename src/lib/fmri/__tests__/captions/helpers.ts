/**
 * Helpers for caption tests: a caption test recomputes a demo's numbers with the same functions, data and
 * default settings as the demo, formats them the way the caption writes them, and checks that the caption
 * contains them. A change to the demo, its data or the caption that breaks the agreement fails the test.
 */
import { expect, vi } from 'vitest';
import { caption } from '../mdx-demos';

// Caption tests rerun whole simulations; under a parallel run they can take far longer than the 5-s default.
vi.setConfig({ testTimeout: 120_000 });

/** Number as captions write it: fixed digits, U+2212 minus sign for negatives. */
export function num(x: number, digits = 2): string {
  const s = Math.abs(x).toFixed(digits);
  return x < 0 && Number(s) !== 0 ? `−${s}` : s;
}

/** Percentage of k out of n (or of a proportion when n is omitted), as captions write it: "95 %". */
export function pct(k: number, n?: number, digits = 0): string {
  const v = n === undefined ? 100 * k : (100 * k) / n;
  return `${v.toFixed(digits)} %`;
}

/** Integer with comma grouping, as most captions write counts: 4663 becomes "4,663" (use String(n) for "4663"). */
export function int(x: number): string {
  return Math.round(x).toLocaleString('en-US').replace('-', '−');
}

/** Expect every fragment to appear in the caption of the demo titled `title` on `page` (e.g. 'analysis/glm-intro'). */
export function expectInCaption(page: string, title: string, ...fragments: string[]): void {
  const text = caption(page, title);
  for (const f of fragments) expect(text, `caption of "${title}" should contain "${f}"`).toContain(f);
}
