/**
 * Glossary terms. Use in MDX with <Term id="...">text</Term>; the full list is
 * rendered at /reference/glossary/.
 */
export interface GlossaryEntry {
  term: string;
  definition: string;
  /** Optional topic id ("section/slug") with the full explanation. */
  see?: string;
}

export const glossary: Record<string, GlossaryEntry> = {
  bold: {
    term: 'BOLD signal',
    definition: 'Blood-oxygen-level-dependent signal: the change in T2*-weighted MR signal caused by changes in the local concentration of deoxyhemoglobin, an indirect marker of neural activity.',
    see: 'foundations/bold-signal',
  },
  hrf: {
    term: 'Hemodynamic response function (HRF)',
    definition: 'The BOLD response to a brief event: it peaks about 4–6 s after the event, is often followed by an undershoot, and returns to baseline after 15–20 s.',
    see: 'foundations/hrf',
  },
  tr: {
    term: 'Repetition time (TR)',
    definition: 'The time between successive acquisitions of the same slice; in fMRI, usually the time to acquire one whole-brain volume.',
    see: 'design-acquisition/epi-parameters',
  },
  te: {
    term: 'Echo time (TE)',
    definition: 'The time between excitation and signal readout. It sets the sensitivity to BOLD (T2*) contrast, which is greatest when TE is close to the tissue T2*.',
    see: 'design-acquisition/epi-parameters',
  },
  epi: {
    term: 'Echo-planar imaging (EPI)',
    definition: 'A fast acquisition that reads a whole slice after a single excitation. It makes fMRI possible, at the cost of geometric distortion and signal dropout near air–tissue boundaries.',
    see: 'foundations/kspace-epi',
  },
  voxel: {
    term: 'Voxel',
    definition: 'A volume element: the 3D equivalent of a pixel, typically 2–3 mm on a side in fMRI.',
  },
  tsnr: {
    term: 'Temporal SNR (tSNR)',
    definition: 'The mean of a voxel\'s time series divided by its standard deviation over time: a simple measure of data quality.',
    see: 'preprocessing/quality-control',
  },
  fd: {
    term: 'Framewise displacement (FD)',
    definition: 'A scalar summary of head motion from one volume to the next, computed from the six realignment parameters.',
    see: 'preprocessing/motion-correction',
  },
  glm: {
    term: 'General linear model (GLM)',
    definition: 'A linear regression of each voxel\'s time series on a set of predicted responses (the design matrix), giving one beta estimate per regressor.',
    see: 'analysis/glm-intro',
  },
  contrast: {
    term: 'Contrast',
    definition: 'A weighted combination of GLM betas that expresses a hypothesis, such as condition A > condition B.',
    see: 'analysis/contrasts',
  },
  mni: {
    term: 'MNI space',
    definition: 'A standard coordinate space defined by templates from the Montreal Neurological Institute, used to compare and report results across participants and studies.',
    see: 'preprocessing/normalization',
  },
  fwe: {
    term: 'Family-wise error rate (FWE)',
    definition: 'The probability of at least one false positive anywhere in the set of tests, such as all voxels in the brain.',
    see: 'statistics/multiple-comparisons',
  },
};
