import { describe, expect, it } from 'vitest';
import { allTopics } from '../../../data/structure';
import { references } from '../../../data/references';
import { STAGES, STEPS, TOOLS } from '../../../data/toolboxes';

describe('toolbox comparison data', () => {
  const ids = new Set(allTopics.map((t) => t.id));

  it('links every step to existing pages and every tool to an existing reference', () => {
    for (const s of STEPS) {
      expect(s.pages.length).toBeGreaterThan(0);
      for (const p of s.pages) expect(ids.has(p), p).toBe(true);
    }
    for (const t of TOOLS) expect(references[t.ref], t.ref).toBeDefined();
  });

  it('covers every stage, gives each step at least one tool, and has unique step names', () => {
    for (const g of STAGES) expect(STEPS.some((s) => s.stage === g.id)).toBe(true);
    for (const s of STEPS) expect(Object.keys(s.tools).length + (s.others ? 1 : 0)).toBeGreaterThan(0);
    expect(new Set(STEPS.map((s) => s.step)).size).toBe(STEPS.length);
  });

  it('keeps fMRIPrep to preprocessing and data organization', () => {
    for (const s of STEPS.filter((x) => x.tools.fmriprep)) expect(['preprocessing', 'reporting']).toContain(s.stage);
  });
});
