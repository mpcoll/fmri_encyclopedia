/** Every quiz question is well formed and belongs to a written page. */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { quizzes } from '../../../data/quiz';

const pages = new Set(
  readdirSync('src/content/topics', { recursive: true })
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => f.replace(/\.mdx$/, '')),
);

describe('quizzes', () => {
  it.each(Object.keys(quizzes))('%s', (id) => {
    expect(pages.has(id), `${id} is not a written page`).toBe(true);
    const items = quizzes[id];
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items.length).toBeLessThanOrEqual(4);
    for (const it of items) {
      expect(it.q.trim().length).toBeGreaterThan(15);
      expect(it.options.length).toBeGreaterThanOrEqual(3);
      expect(it.options.length).toBeLessThanOrEqual(4);
      expect(it.options.filter((o) => o.correct).length, it.q).toBe(1);
      for (const o of it.options) {
        expect(o.text.trim().length).toBeGreaterThan(0);
        expect(o.why.trim().length, `${it.q} / ${o.text}`).toBeGreaterThan(15);
      }
    }
  });
});

describe('every topic page has a quiz', () => {
  const topicPages = [...pages].filter((id) => !id.startsWith('about/') && !id.startsWith('reference/'));
  it.each(topicPages)('%s', (id) => {
    expect(quizzes[id], `${id} has no questions in src/data/quizzes`).toBeDefined();
    const mdx = readFileSync(`src/content/topics/${id}.mdx`, 'utf8');
    expect(mdx, `${id} does not place <Quiz /> before Key references`).toMatch(/\n<Quiz \/>\n\n## Key references/);
  });
});
