/**
 * Caption tests, reference section: only "Which tool does each step" quotes computed numbers (counts from
 * src/data/toolboxes.ts, as RtToolMatrix tallies them with all stages shown). Skipped (no computed numbers in the
 * caption): All comparison tables, Common pitfalls.
 */
import { describe, expect, it } from 'vitest';
import { STEPS, TOOLS, type ToolId } from '../../../../data/toolboxes';
import { expectInCaption } from './helpers';

describe('reference/toolboxes', () => {
  const page = 'reference/toolboxes';
  const title = 'Which tool does each step';

  it(title, () => {
    // RtToolMatrix: with stage 'all', counts[t] = number of steps with a module for package t.
    const n = Object.fromEntries(TOOLS.map((t) => [t.id, STEPS.filter((s) => s.tools[t.id]).length])) as Record<ToolId, number>;
    expect(n.spm).toBe(n.afni);
    expectInCaption(
      page,
      title,
      `With all stages shown, ${STEPS.length} steps are listed`,
      `Nilearn has a module for ${n.nilearn} of them`,
      `FSL ${n.fsl}`,
      `SPM and AFNI ${n.spm} each`,
      `FreeSurfer ${n.freesurfer} and fMRIPrep ${n.fmriprep}`,
    );
    // "fMRIPrep cells are all preprocessing steps, apart from its BIDS input requirement under reporting".
    const prep = STEPS.filter((s) => s.tools.fmriprep);
    expect(prep.filter((s) => s.stage !== 'preprocessing').map((s) => [s.stage, s.step])).toEqual([['reporting', 'Data organization and sharing']]);
    // "Nilearn has none for slice timing, motion, distortion or registration, which it leaves to fMRIPrep".
    for (const step of ['Slice-timing correction', 'Head-motion correction', 'Distortion correction', 'Functional-to-anatomical registration']) {
      const s = STEPS.find((x) => x.step === step)!;
      expect(s.tools.nilearn, step).toBeUndefined();
      expect(s.tools.fmriprep, step).toBeDefined();
    }
  });
});
