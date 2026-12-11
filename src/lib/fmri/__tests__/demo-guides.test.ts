/** Every <Demo> frame on a page must say what to do (todo) and what the main lesson is (insight). */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ROOT = 'src/content/topics';
const MAX = 320;

interface DemoTag {
  file: string;
  attrs: Record<string, string>;
}

/** Opening <Demo ...> tags outside code; quoted values may contain '>'. */
function demoTags(file: string, text: string): DemoTag[] {
  const out: DemoTag[] = [];
  const fenced = text.replace(/^```[\s\S]*?^```/gm, (m) => ' '.repeat(m.length));
  const plain = fenced.replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
  const re = /<Demo(?=[\s>])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(plain))) {
    let i = m.index + 5;
    let quote = '';
    for (; i < plain.length; i++) {
      const c = plain[i];
      if (quote) {
        if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
    }
    const tag = plain.slice(m.index, i);
    const attrs: Record<string, string> = {};
    for (const a of tag.matchAll(/(\w+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    out.push({ file, attrs });
  }
  return out;
}

const tags = readdirSync(ROOT, { recursive: true })
  .filter((f) => f.endsWith('.mdx'))
  .flatMap((f) => demoTags(f, readFileSync(`${ROOT}/${f}`, 'utf8')));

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
