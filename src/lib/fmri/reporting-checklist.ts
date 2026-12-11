/**
 * A condensed methods-reporting checklist for fMRI studies, in the spirit of the published guidelines (Poldrack et
 * al., 2008; the COBIDAS report, Nichols et al., 2017). The item list is this site's own condensation, not a copy
 * of either document. Each item can carry a value; methodsParagraph() turns the values into a draft methods
 * section in which every missing item is a visible placeholder.
 */

export interface ChecklistItem {
  id: string;
  section: 'Participants and design' | 'Acquisition' | 'Preprocessing' | 'Statistical model' | 'Inference' | 'Results and sharing';
  label: string;
  /** What a reader cannot do or check without it. */
  why: string;
  /** Placeholder shown in the draft text when the item is missing. */
  placeholder: string;
}

export const CHECKLIST: ChecklistItem[] = [
  {
    id: 'n',
    section: 'Participants and design',
    label: 'Sample: number, age, sex, recruitment',
    why: 'judge who the results generalize to',
    placeholder: 'number, age range and sex of participants',
  },
  {
    id: 'excl',
    section: 'Participants and design',
    label: 'Exclusions and their criteria',
    why: 'see whether exclusions were planned or chosen after looking',
    placeholder: 'participants excluded and why',
  },
  {
    id: 'task',
    section: 'Participants and design',
    label: 'Task, stimuli, timing and number of trials',
    why: 'rebuild the design matrix',
    placeholder: 'task, stimuli, trial timing and counts',
  },
  {
    id: 'scanner',
    section: 'Acquisition',
    label: 'Scanner, field strength and head coil',
    why: 'compare signal-to-noise and artefacts across sites',
    placeholder: 'scanner, field strength and coil',
  },
  {
    id: 'seq',
    section: 'Acquisition',
    label: 'Sequence: TR, TE, flip angle, voxel size, slices, acceleration',
    why: 'know the temporal and spatial resolution and the expected distortions',
    placeholder: 'TR, TE, flip angle, voxel size and acceleration',
  },
  {
    id: 'vols',
    section: 'Acquisition',
    label: 'Runs, volumes per run and total scan time',
    why: 'judge how much data each estimate rests on',
    placeholder: 'number of runs and volumes',
  },
  {
    id: 'software',
    section: 'Preprocessing',
    label: 'Software and exact versions',
    why: 'rerun the same pipeline (versions change results)',
    placeholder: 'preprocessing software and version',
  },
  {
    id: 'steps',
    section: 'Preprocessing',
    label: 'Steps in order: slice timing, motion, distortion, registration',
    why: 'repeat the processing in the same order',
    placeholder: 'preprocessing steps and their order',
  },
  {
    id: 'space',
    section: 'Preprocessing',
    label: 'Template space or surface and resampling',
    why: 'interpret coordinates and compare with atlases',
    placeholder: 'template or surface space',
  },
  {
    id: 'smooth',
    section: 'Preprocessing',
    label: 'Spatial smoothing (kernel FWHM)',
    why: 'interpret cluster sizes and spatial precision',
    placeholder: 'smoothing kernel',
  },
  {
    id: 'denoise',
    section: 'Preprocessing',
    label: 'Denoising: nuisance regressors, ICA, filtering, censoring',
    why: 'know which noise was removed and which degrees of freedom were spent',
    placeholder: 'denoising strategy',
  },
  {
    id: 'motion',
    section: 'Preprocessing',
    label: 'Head-motion summary and motion exclusion rule',
    why: 'check that groups do not differ in motion',
    placeholder: 'motion summary and exclusion threshold',
  },
  {
    id: 'first',
    section: 'Statistical model',
    label: 'First-level model: regressors, HRF, autocorrelation',
    why: 'reproduce the individual estimates',
    placeholder: 'first-level model',
  },
  {
    id: 'group',
    section: 'Statistical model',
    label: 'Group model, covariates and their centring',
    why: 'know exactly which effect was tested',
    placeholder: 'group-level model and covariates',
  },
  {
    id: 'contrast',
    section: 'Statistical model',
    label: 'Contrasts tested (all of them)',
    why: 'count the tests that were run, not only the ones reported',
    placeholder: 'contrasts tested',
  },
  {
    id: 'thresh',
    section: 'Inference',
    label: 'Threshold and correction method (and cluster-forming threshold)',
    why: 'judge the false-positive rate',
    placeholder: 'thresholding and correction method',
  },
  {
    id: 'mask',
    section: 'Inference',
    label: 'Search space: whole brain, mask or ROIs, and how ROIs were defined',
    why: 'know the number of tests and rule out circular ROI selection',
    placeholder: 'search space and ROI definition',
  },
  {
    id: 'peaks',
    section: 'Results and sharing',
    label: 'Peak table: coordinates, space, statistic, cluster size',
    why: 'include the study in a coordinate-based meta-analysis',
    placeholder: 'peak coordinates and statistics',
  },
  {
    id: 'effects',
    section: 'Results and sharing',
    label: 'Effect sizes, not only test statistics',
    why: 'compare effects across studies and plan sample sizes',
    placeholder: 'effect sizes',
  },
  {
    id: 'maps',
    section: 'Results and sharing',
    label: 'Unthresholded statistical maps shared (for example on NeuroVault)',
    why: 'run image-based meta-analysis and see effects below threshold',
    placeholder: 'link to unthresholded maps',
  },
  {
    id: 'code',
    section: 'Results and sharing',
    label: 'Code and data availability',
    why: 'rerun or reanalyse the study',
    placeholder: 'code and data availability',
  },
];

export const SECTIONS = [
  'Participants and design',
  'Acquisition',
  'Preprocessing',
  'Statistical model',
  'Inference',
  'Results and sharing',
] as const;

/**
 * What this site's own ds000228 group analyses can state (Richardson et al., 2018 data; fMRIPrep derivatives;
 * scripts/extract_group_surface.py). Items the site does not know (for example the head coil or flip angle) are
 * left empty on purpose.
 */
export const SITE_EXAMPLE: Record<string, string> = {
  n: '155 participants of OpenNeuro ds000228 (122 children aged 3–12 years and 33 adults)',
  excl: 'no participants excluded in these demos',
  task: 'passive viewing of a short animated film (Partly Cloudy), watched once (volumes 11–168 analysed)',
  vols: 'one run of 168 volumes (TR 2 s)',
  software: 'fMRIPrep 21.0.2 (derivatives shared by the OpenNeuro preprocessing team)',
  space: 'the fsaverage5 surface, averaged onto fsaverage4 (4663 cortical vertices)',
  smooth: 'two passes of neighbour averaging on the fsaverage4 mesh',
  denoise: 'non-aggressive ICA-AROMA plus white-matter, CSF and cosine drift regressors',
  group: 'two-sample t tests of adults against children on Fisher-z maps',
  code: 'scripts/extract_group_surface.py and scripts/make_real_surface.py in this site’s repository',
};

const SENTENCES: [string, (v: (id: string) => string) => string][] = [
  ['Participants', (v) => `We analysed ${v('n')}; ${v('excl')}. The paradigm was ${v('task')}.`],
  ['Acquisition', (v) => `Images were acquired on ${v('scanner')} with ${v('seq')}: ${v('vols')}.`],
  [
    'Preprocessing',
    (v) =>
      `Data were preprocessed with ${v('software')}. Steps, in order: ${v('steps')}. Data were analysed on ${v('space')}. Spatial smoothing: ${v('smooth')}. Denoising: ${v('denoise')}. Head motion: ${v('motion')}.`,
  ],
  ['Statistics', (v) => `First-level model: ${v('first')}. Group-level model: ${v('group')}. Contrasts tested: ${v('contrast')}.`],
  ['Inference', (v) => `Threshold and correction: ${v('thresh')}. Search space: ${v('mask')}.`],
  ['Results', (v) => `We report ${v('peaks')} and ${v('effects')}. Unthresholded maps: ${v('maps')}. Code and data: ${v('code')}.`],
];

/** Draft methods paragraphs: provided values are used as written, missing ones become [placeholders]. */
export function methodsParagraph(values: Record<string, string>): { heading: string; text: string }[] {
  const byId = Object.fromEntries(CHECKLIST.map((c) => [c.id, c]));
  const v = (id: string) => {
    const s = (values[id] ?? '').trim();
    return s || `[${byId[id].placeholder}]`;
  };
  return SENTENCES.map(([heading, f]) => ({ heading, text: f(v) }));
}

/** Items reported (non-empty value) overall and per section. */
export function completeness(values: Record<string, string>): { done: number; total: number; bySection: Record<string, [number, number]> } {
  const bySection: Record<string, [number, number]> = {};
  let done = 0;
  for (const c of CHECKLIST) {
    const ok = (values[c.id] ?? '').trim().length > 0;
    bySection[c.section] ??= [0, 0];
    bySection[c.section][1]++;
    if (ok) {
      bySection[c.section][0]++;
      done++;
    }
  }
  return { done, total: CHECKLIST.length, bySection };
}
