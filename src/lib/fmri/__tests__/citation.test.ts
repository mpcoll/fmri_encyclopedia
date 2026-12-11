/** EEG cross-links point to written fMRI pages and known EEG pages; CITATION.cff matches the site's version. */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eegLinks, eegTitles } from '../../../data/eeg-links';
import { SITE_VERSION } from '../../../data/site';

const pages = new Set(
  readdirSync('src/content/topics', { recursive: true })
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => f.replace(/\.mdx$/, '')),
);

describe('EEG cross-links', () => {
  it.each(Object.entries(eegLinks))('%s', (id, eeg) => {
    expect(pages.has(id), `${id} is not a written fMRI page`).toBe(true);
    expect(eeg.length).toBeGreaterThan(0);
    for (const e of eeg) expect(eegTitles[e], `no title for EEG page ${e}`).toBeTruthy();
  });
});

describe('citation metadata', () => {
  it('CITATION.cff has the site version', () => {
    const cff = readFileSync('CITATION.cff', 'utf8');
    expect(cff).toMatch(new RegExp(`^version: ${SITE_VERSION.replace(/\./g, '\\.')}$`, 'm'));
  });
});
