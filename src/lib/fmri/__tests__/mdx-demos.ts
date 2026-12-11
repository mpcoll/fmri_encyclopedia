/** Read the <Demo> frames of the topic pages (shared by the demo-guide and caption tests). */
import { readdirSync, readFileSync } from 'node:fs';

export const TOPICS = 'src/content/topics';

export interface DemoTag {
  /** Page path relative to TOPICS, e.g. analysis/glm-intro.mdx */
  file: string;
  attrs: Record<string, string>;
}

/** Opening <Demo ...> tags outside code; quoted values may contain '>'. */
export function demoTags(file: string, text: string): DemoTag[] {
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

export function allDemoTags(): DemoTag[] {
  return readdirSync(TOPICS, { recursive: true })
    .filter((f) => f.endsWith('.mdx'))
    .flatMap((f) => demoTags(f, readFileSync(`${TOPICS}/${f}`, 'utf8')));
}

/** The caption of the demo titled `title` on page `page` (e.g. 'analysis/glm-intro'). Throws if not found. */
export function caption(page: string, title: string): string {
  const file = `${page}.mdx`;
  const tag = demoTags(file, readFileSync(`${TOPICS}/${file}`, 'utf8')).find((t) => t.attrs.title === title);
  if (!tag) throw new Error(`No demo titled "${title}" on ${page}`);
  return tag.attrs.caption ?? '';
}
