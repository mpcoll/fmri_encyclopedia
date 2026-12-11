/** Every <Demo> frame on a page must say what to do (todo) and what the main lesson is (insight). */
import { describe, expect, it } from 'vitest';
import { allDemoTags } from './mdx-demos';

const MAX = 320;

const tags = allDemoTags();

describe('demo guides', () => {
  it('finds the demos', () => {
    expect(tags.length).toBeGreaterThan(100);
  });
  it.each(tags.map((t) => [`${t.file}: ${t.attrs.title}`, t] as const))('%s has todo and insight', (_, t) => {
    for (const key of ['todo', 'insight']) {
      const v = (t.attrs[key] ?? '').trim();
      expect(v.length, key).toBeGreaterThan(20);
      expect(v.length, key).toBeLessThanOrEqual(MAX);
    }
  });
});
