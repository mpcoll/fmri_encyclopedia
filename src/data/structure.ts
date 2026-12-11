/**
 * Single source of truth for the site's structure: sections, groups and topics.
 *
 * Every topic listed here gets a page at /<section>/<topic>/. If a matching file
 * exists at src/content/topics/<section>/<topic>.mdx, that content is rendered;
 * otherwise the page shows a "planned" placeholder with the topic summary.
 *
 * Order here = reading order (sidebar, previous/next links).
 */

export type TopicKind = 'concept' | 'method' | 'compare' | 'guide';

export interface Topic {
  slug: string;
  title: string;
  summary: string;
  kind?: TopicKind; // defaults to 'concept'
  /** Rendered by a custom page in src/pages instead of the generic topic route. */
  custom?: boolean;
}

export interface Group {
  title: string;
  topics: Topic[];
}

export interface Section {
  id: string;
  title: string;
  /** Short label used in the pipeline map. */
  short: string;
  description: string;
  /** Shown in the pipeline map on the homepage. */
  inPipeline: boolean;
  groups: Group[];
}

export const sections: Section[] = [
  {
    id: 'foundations',
    title: 'Foundations',
    short: 'Foundations',
    description:
      'A refresher on how MR images are made, what the BOLD signal is, and the hemodynamic response every later page relies on.',
    inPipeline: true,
    groups: [
      {
        title: 'MR physics',
        topics: [
          { slug: 'mr-physics', title: 'MR physics in brief', summary: 'Spins, relaxation (T1, T2, T2*) and how contrast arises, without the quantum mechanics.' },
          { slug: 'kspace-epi', title: 'k-space and echo-planar imaging', summary: 'How an image is acquired fast enough for fMRI, and the artifacts that come with EPI: distortion, dropout and ghosting.' },
        ],
      },
      {
        title: 'The BOLD signal',
        topics: [
          { slug: 'bold-signal', title: 'The BOLD signal', summary: 'Deoxyhemoglobin as an endogenous contrast agent: what BOLD measures and in what units.' },
          { slug: 'neurovascular-coupling', title: 'Neurovascular coupling', summary: 'How neural activity drives changes in blood flow, volume and oxygenation, and which neural activity BOLD reflects best.' },
          { slug: 'hrf', title: 'The hemodynamic response', summary: 'Shape and timing of the HRF, and how it varies across regions, people, ages and clinical groups.' },
          { slug: 'linearity', title: 'Linearity and its limits', summary: 'Why overlapping responses roughly add up, and where they do not (short intervals, saturation).' },
          { slug: 'what-fmri-sees', title: 'What fMRI can and cannot see', summary: 'Spatial and temporal resolution, draining veins, and how fMRI compares with EEG, MEG and PET.' },
        ],
      },
    ],
  },
  {
    id: 'design-acquisition',
    title: 'Design & acquisition',
    short: 'Design & acquisition',
    description: 'Designing experiments for a slow, noisy signal and choosing an acquisition protocol.',
    inPipeline: true,
    groups: [
      {
        title: 'Experimental design',
        topics: [
          { slug: 'design-types', title: 'Block, event-related and mixed designs', summary: 'The main design families and what each can estimate.', kind: 'method' },
          { slug: 'design-efficiency', title: 'Design efficiency, jitter and ISI', summary: 'Detection power vs estimation efficiency, jittered intervals, null events and sequence optimization.', kind: 'method' },
          { slug: 'compare-designs', title: 'Compare: designs', summary: 'Block, slow and rapid event-related designs on the same simulated response: power, HRF estimation and confounds.', kind: 'compare' },
          { slug: 'baselines-confounds', title: 'Baselines, subtraction and confounds', summary: 'Implicit vs explicit baselines, the logic of subtraction, and confounds such as task-correlated motion and eye movements.' },
          { slug: 'scan-time', title: 'How much data?', summary: 'Trials per condition, run length and scan time per participant.', kind: 'guide' },
          { slug: 'localizers', title: 'Functional localizers', summary: 'Defining regions of interest from independent data, and when not to.', kind: 'method' },
        ],
      },
      {
        title: 'Acquisition',
        topics: [
          { slug: 'epi-parameters', title: 'EPI parameters', summary: 'TR, TE, voxel size, flip angle, coverage and phase-encoding direction, and how they trade off.', kind: 'method' },
          { slug: 'acceleration', title: 'Multiband and in-plane acceleration', summary: 'Simultaneous multi-slice and parallel imaging: faster sampling at a cost in SNR, slice leakage and artifacts.', kind: 'method' },
          { slug: 'multi-echo', title: 'Multi-echo fMRI', summary: 'Acquiring several echoes to separate BOLD from non-BOLD signal changes.', kind: 'method' },
          { slug: 'compare-protocols', title: 'Compare: acquisition protocols', summary: 'Single-band, multiband and multi-echo protocols: temporal SNR, coverage, dropout and sensitivity.', kind: 'compare' },
          { slug: 'field-maps', title: 'Field maps', summary: 'Phase-difference and reverse phase-encoding (blip-up/blip-down) field maps for distortion correction.', kind: 'method' },
          { slug: 'structural-scans', title: 'Structural and auxiliary scans', summary: 'T1w, T2w and other scans that registration, segmentation and surfaces depend on.' },
          { slug: 'physio-recording', title: 'Physiological and behavioral recordings', summary: 'Cardiac, respiratory and eye-tracking data in the scanner, and synchronizing them with the scans.', kind: 'method' },
          { slug: 'high-field', title: 'High-field and high-resolution fMRI', summary: '7 T, sub-millimeter voxels, laminar fMRI and the draining-vein problem.' },
        ],
      },
      {
        title: 'Data',
        topics: [
          { slug: 'formats-bids', title: 'DICOM, NIfTI and BIDS', summary: 'Converting scanner data (dcm2niix, HeuDiConv) and organizing it in BIDS.', kind: 'guide' },
        ],
      },
    ],
  },
  {
    id: 'preprocessing',
    title: 'Preprocessing',
    short: 'Preprocessing',
    description: 'From raw images to data ready for analysis: correcting, aligning and denoising.',
    inPipeline: true,
    groups: [
      {
        title: 'Getting started',
        topics: [
          { slug: 'quality-control', title: 'Quality control', summary: 'Inspecting raw data, temporal SNR, carpet plots, MRIQC and exclusion criteria.', kind: 'method' },
          { slug: 'noise-sources', title: 'Sources of noise', summary: 'Head motion, cardiac and respiratory cycles, scanner drift and thermal noise: what each looks like in the data.' },
        ],
      },
      {
        title: 'Temporal and spatial correction',
        topics: [
          { slug: 'slice-timing', title: 'Slice-timing correction', summary: 'Compensating for slices acquired at different times, and when it is unnecessary.', kind: 'method' },
          { slug: 'motion-correction', title: 'Head motion correction', summary: 'Rigid-body realignment, motion parameters and framewise displacement.', kind: 'method' },
          { slug: 'distortion-correction', title: 'Susceptibility distortion correction', summary: 'Unwarping EPI with field maps, reverse phase-encoding or fieldmap-less methods.', kind: 'method' },
        ],
      },
      {
        title: 'Registration and smoothing',
        topics: [
          { slug: 'coregistration', title: 'Functional-to-anatomical registration', summary: 'Aligning EPI to the T1w image, boundary-based registration, and checking the result.', kind: 'method' },
          { slug: 'normalization', title: 'Spatial normalization', summary: 'Templates (MNI152 and others), nonlinear registration and what it cannot align.', kind: 'method' },
          { slug: 'surface-processing', title: 'Surface-based processing', summary: 'Cortical surfaces, CIFTI and grayordinates, and surface-based alignment.', kind: 'method' },
          { slug: 'compare-spaces', title: 'Compare: native, volume and surface space', summary: 'Where to analyze: alignment accuracy, smoothing across sulci, and group comparisons.', kind: 'compare' },
          { slug: 'smoothing', title: 'Spatial smoothing', summary: 'Gaussian kernels, the matched-filter argument, and what smoothing does to effect location and size.', kind: 'method' },
          { slug: 'compare-smoothing', title: 'Compare: smoothing kernels', summary: 'The same data from no smoothing to 10 mm: sensitivity, spatial specificity and multivariate patterns.', kind: 'compare' },
        ],
      },
      {
        title: 'Denoising',
        topics: [
          { slug: 'temporal-filtering', title: 'Temporal filtering and drift', summary: 'High-pass filters and cosine drift regressors, and their interaction with design frequency.', kind: 'method' },
          { slug: 'physio-correction', title: 'Physiological noise correction', summary: 'RETROICOR, respiratory volume and heart-rate variability regressors.', kind: 'method' },
          { slug: 'nuisance-regression', title: 'Nuisance regression', summary: 'Motion parameters and their expansions, white matter and CSF signals, and CompCor.', kind: 'method' },
          { slug: 'ica-denoising', title: 'ICA-based denoising', summary: 'ICA-AROMA, FIX, and tedana for multi-echo data.', kind: 'method' },
          { slug: 'censoring', title: 'Censoring and scrubbing', summary: 'Removing high-motion volumes with framewise displacement and DVARS thresholds.', kind: 'method' },
          { slug: 'global-signal', title: 'Global signal regression', summary: 'What the global signal contains and why removing it is still debated.', kind: 'method' },
          { slug: 'compare-denoising', title: 'Compare: denoising strategies', summary: 'Denoising pipelines side by side: residual motion artifacts, loss of degrees of freedom, and signal removed.', kind: 'compare' },
        ],
      },
      {
        title: 'Pipelines',
        topics: [
          { slug: 'fmriprep', title: 'fMRIPrep and standardized pipelines', summary: 'What fMRIPrep does and does not do, its outputs, and choosing confounds from its reports.', kind: 'guide' },
          { slug: 'pipeline-order', title: 'Order of operations', summary: 'Why step order matters (slice timing vs motion correction, filtering vs regression).', kind: 'guide' },
        ],
      },
    ],
  },
  {
    id: 'analysis',
    title: 'Task-based analysis',
    short: 'Task analysis',
    description: 'Modelling the response to a task in each participant, from the GLM to multivariate pattern analysis.',
    inPipeline: true,
    groups: [
      {
        title: 'The general linear model',
        topics: [
          { slug: 'glm-intro', title: 'The general linear model', summary: 'Regressing each voxel\'s time series on predicted responses: betas, residuals and t-statistics.', kind: 'method' },
          { slug: 'design-matrix', title: 'Building the design matrix', summary: 'Convolving events with the HRF, nuisance columns, orthogonalization and collinearity.', kind: 'method' },
          { slug: 'hrf-modeling', title: 'Modelling the HRF', summary: 'Canonical HRF, temporal and dispersion derivatives, FIR and other basis sets.', kind: 'method' },
          { slug: 'compare-hrf', title: 'Compare: HRF models', summary: 'Canonical, derivatives and FIR on responses with shifted latency or shape: bias, variance and interpretability.', kind: 'compare' },
          { slug: 'contrasts', title: 'Contrasts', summary: 't and F contrasts, conjunctions, and what a contrast does and does not test.', kind: 'method' },
          { slug: 'parametric-modulation', title: 'Parametric modulation', summary: 'Trial-by-trial regressors such as difficulty, value or reaction time.', kind: 'method' },
          { slug: 'model-based', title: 'Model-based fMRI', summary: 'Using computational model variables (e.g. prediction errors) as regressors.', kind: 'method' },
          { slug: 'autocorrelation', title: 'Temporal autocorrelation and prewhitening', summary: 'Why fMRI noise is not white, AR models, and their effect on false positives.', kind: 'method' },
        ],
      },
      {
        title: 'Single trials and ROIs',
        topics: [
          { slug: 'single-trial', title: 'Single-trial estimates', summary: 'Least-squares all (LSA), least-squares separate (LSS) and GLMsingle.', kind: 'method' },
          { slug: 'compare-single-trial', title: 'Compare: single-trial estimators', summary: 'Bias, variance and trial-to-trial dependence of single-trial estimates in rapid designs.', kind: 'compare' },
          { slug: 'roi-analysis', title: 'ROI analysis and percent signal change', summary: 'Defining ROIs, extracting signal and scaling to percent signal change.', kind: 'method' },
          { slug: 'adaptation', title: 'fMRI adaptation', summary: 'Repetition suppression as a tool to probe representations, and its interpretive limits.', kind: 'method' },
        ],
      },
      {
        title: 'Multivariate',
        topics: [
          { slug: 'decoding', title: 'Decoding (MVPA)', summary: 'Classifying conditions from patterns of activity across voxels.', kind: 'method' },
          { slug: 'searchlight', title: 'Searchlight analysis', summary: 'Mapping where information is present with a moving sphere, and how to interpret the maps.', kind: 'method' },
          { slug: 'cross-validation', title: 'Cross-validation and leakage', summary: 'Splitting by run, nested validation and the many ways information leaks.', kind: 'method' },
          { slug: 'compare-classifiers', title: 'Compare: classifiers and cross-validation', summary: 'Classifier choice, cross-validation schemes and their bias and variance.', kind: 'compare' },
          { slug: 'rsa', title: 'Representational similarity analysis', summary: 'Comparing representational geometries across regions, models and species.', kind: 'method' },
          { slug: 'encoding-models', title: 'Encoding models', summary: 'Voxel-wise modelling with rich feature spaces and regularized regression.', kind: 'method' },
          { slug: 'naturalistic', title: 'Naturalistic paradigms', summary: 'Movies and stories: inter-subject correlation and how to analyze data without a trial structure.', kind: 'method' },
          { slug: 'functional-alignment', title: 'Functional alignment', summary: 'Hyperalignment and shared response models for comparing patterns across people.', kind: 'method' },
        ],
      },
    ],
  },
  {
    id: 'connectivity',
    title: 'Connectivity & resting state',
    short: 'Connectivity',
    description: 'Resting-state fMRI and functional connectivity, in rest and task data.',
    inPipeline: true,
    groups: [
      {
        title: 'Resting state',
        topics: [
          { slug: 'resting-state', title: 'Resting-state fMRI', summary: 'What spontaneous BOLD fluctuations reflect, eyes open vs closed, and how long to scan.' },
          { slug: 'motion-connectivity', title: 'Motion and connectivity', summary: 'Why head motion is the dominant confound for connectivity, and how to check for it.' },
          { slug: 'local-measures', title: 'Local measures', summary: 'ALFF, fALFF and regional homogeneity (ReHo).', kind: 'method' },
        ],
      },
      {
        title: 'Functional connectivity',
        topics: [
          { slug: 'seed-based', title: 'Seed-based correlation', summary: 'Correlating a seed region\'s time series with the rest of the brain.', kind: 'method' },
          { slug: 'ica-networks', title: 'Group ICA and resting-state networks', summary: 'Data-driven networks, dual regression, and choosing the number of components.', kind: 'method' },
          { slug: 'parcellations', title: 'Parcellations and atlases', summary: 'Anatomical, functional and multimodal parcellations, and their resolution.', kind: 'method' },
          { slug: 'compare-parcellations', title: 'Compare: parcellations', summary: 'How the choice of atlas changes connectivity matrices, network measures and predictions.', kind: 'compare' },
          { slug: 'fc-estimators', title: 'Connectivity estimators', summary: 'Pearson and partial correlation, regularized precision and tangent-space embedding.', kind: 'method' },
          { slug: 'compare-fc-estimators', title: 'Compare: connectivity estimators', summary: 'Sensitivity to indirect connections, noise and number of time points, side by side.', kind: 'compare' },
          { slug: 'dynamic-fc', title: 'Time-varying connectivity', summary: 'Sliding windows, hidden Markov models and co-activation patterns, and how to test for real dynamics.', kind: 'method' },
          { slug: 'gradients', title: 'Connectivity gradients', summary: 'Low-dimensional embeddings of the connectome and how to interpret them.', kind: 'method' },
        ],
      },
      {
        title: 'Connectivity in task data',
        topics: [
          { slug: 'ppi', title: 'Psychophysiological interactions', summary: 'PPI and generalized PPI: task-dependent changes in coupling.', kind: 'method' },
          { slug: 'beta-series', title: 'Beta-series correlation', summary: 'Correlating single-trial estimates across regions.', kind: 'method' },
          { slug: 'compare-task-connectivity', title: 'Compare: task connectivity methods', summary: 'PPI, gPPI, beta series and residual connectivity on simulated coupling changes.', kind: 'compare' },
        ],
      },
      {
        title: 'Networks and prediction',
        topics: [
          { slug: 'effective-connectivity', title: 'Effective connectivity', summary: 'Dynamic causal modelling and Granger causality, and why direction is hard to infer from BOLD.', kind: 'method' },
          { slug: 'dcm', title: 'Dynamic causal modelling', summary: 'Generative models of how designed inputs perturb a network, and Bayesian comparison of the hypotheses they encode, from one participant to a group.', kind: 'method' },
          { slug: 'graph-theory', title: 'Graph theory', summary: 'Summarizing connectomes as networks: thresholding, metrics and pitfalls.', kind: 'method' },
          { slug: 'predictive-modelling', title: 'Predicting traits from brain data', summary: 'Connectome-based prediction, brain-wide association studies and the sample sizes they need.', kind: 'method' },
        ],
      },
    ],
  },
  {
    id: 'statistics',
    title: 'Group analysis & inference',
    short: 'Statistics',
    description: 'From individual maps to group conclusions, with valid control of false positives.',
    inPipeline: true,
    groups: [
      {
        title: 'Group models',
        topics: [
          { slug: 'group-glm', title: 'Group-level models', summary: 'The summary-statistics approach: one- and two-sample tests, paired designs and ANOVAs.', kind: 'method' },
          { slug: 'mixed-effects', title: 'Mixed-effects vs OLS', summary: 'Using first-level variance (FLAME, 3dMEMA) or not, and when it matters.', kind: 'method' },
          { slug: 'covariates', title: 'Covariates and centering', summary: 'Adding age, sex or behavior to group models without changing the question.', kind: 'method' },
        ],
      },
      {
        title: 'Multiple comparisons',
        topics: [
          { slug: 'multiple-comparisons', title: 'The multiple comparisons problem', summary: 'A hundred thousand voxels, one test each: family-wise error and false discovery rate.' },
          { slug: 'voxelwise-fwe', title: 'Voxel-wise FWE and random field theory', summary: 'Controlling family-wise error with random field theory or the maximum statistic.', kind: 'method' },
          { slug: 'cluster-inference', title: 'Cluster-extent inference', summary: 'Cluster-forming thresholds, why lenient ones inflate false positives, and what a cluster lets you claim.', kind: 'method' },
          { slug: 'tfce', title: 'TFCE', summary: 'Threshold-free cluster enhancement.', kind: 'method' },
          { slug: 'permutation', title: 'Permutation tests', summary: 'Nonparametric inference, exchangeability and sign flipping.', kind: 'method' },
          { slug: 'fdr', title: 'False discovery rate', summary: 'Voxel-wise and cluster-wise FDR, and what an FDR-corrected map means.', kind: 'method' },
          { slug: 'compare-corrections', title: 'Compare: multiple-comparison corrections', summary: 'False-positive rate, power and spatial specificity of each correction on simulated maps.', kind: 'compare' },
          { slug: 'small-volume', title: 'Small-volume correction and ROI tests', summary: 'Restricting the search space legitimately.', kind: 'method' },
        ],
      },
      {
        title: 'Validity',
        topics: [
          { slug: 'circularity', title: 'Circular analysis', summary: 'Double dipping and inflated effect sizes from selecting and testing on the same data.' },
          { slug: 'power-sample-size', title: 'Effect sizes, power and sample size', summary: 'Realistic fMRI effect sizes and planning studies that can detect them.', kind: 'method' },
          { slug: 'reliability', title: 'Reliability', summary: 'Test-retest reliability of activation and connectivity, and why it limits individual differences research.', kind: 'method' },
          { slug: 'bayesian', title: 'Bayesian approaches', summary: 'Bayesian estimation and model comparison for fMRI.', kind: 'method' },
          { slug: 'multiverse', title: 'Analytic flexibility and multiverse analysis', summary: 'How analysis choices change results across teams, and how to show robustness.', kind: 'guide' },
        ],
      },
    ],
  },
  {
    id: 'reporting',
    title: 'Visualization & reporting',
    short: 'Reporting',
    description: 'Showing results honestly, interpreting them carefully and making analyses reproducible.',
    inPipeline: true,
    groups: [
      {
        title: 'Visualization & reporting',
        topics: [
          { slug: 'visualization', title: 'Visualizing fMRI results', summary: 'Thresholded vs unthresholded maps, slices, surfaces and glass brains, and colormap choices.' },
          { slug: 'coordinates-labels', title: 'Coordinates, atlases and labels', summary: 'Peak tables, MNI vs Talairach space and labelling results with atlases.', kind: 'guide' },
          { slug: 'reverse-inference', title: 'Reverse inference', summary: 'Why "region X was active, so process Y was engaged" is weak evidence, and how to do better.' },
          { slug: 'reporting-guidelines', title: 'Reporting guidelines', summary: 'COBIDAS and other checklists for fMRI methods sections.', kind: 'guide' },
          { slug: 'open-science', title: 'Pre-registration and sharing', summary: 'Pre-registering fMRI studies, sharing data (OpenNeuro) and statistical maps (NeuroVault).', kind: 'guide' },
          { slug: 'meta-analysis', title: 'Meta-analysis', summary: 'Coordinate-based (ALE, MKDA) and image-based meta-analysis.', kind: 'method' },
        ],
      },
    ],
  },
  {
    id: 'reference',
    title: 'Reference',
    short: 'Reference',
    description: 'Comparison matrix, glossary, cheat sheets and bibliography.',
    inPipeline: true,
    groups: [
      {
        title: 'Reference',
        topics: [
          { slug: 'comparison-matrix', title: 'Method comparison matrix', summary: 'All comparison tables in one filterable place.', kind: 'compare' },
          { slug: 'glossary', title: 'Glossary', summary: 'Definitions of the terms used across the site.', custom: true },
          { slug: 'cheat-sheets', title: 'Cheat sheets', summary: 'Recommended defaults at a glance.' },
          { slug: 'pitfalls', title: 'Common pitfalls', summary: 'The mistakes reviewers see most often.' },
          { slug: 'bibliography', title: 'Annotated bibliography', summary: 'Key papers and books, with notes.' },
          { slug: 'toolboxes', title: 'Toolbox comparison', summary: 'Nilearn, SPM, FSL, AFNI, fMRIPrep and FreeSurfer.' },
        ],
      },
    ],
  },
  {
    id: 'about',
    title: 'About this site',
    short: 'About',
    description: 'How to use the encyclopedia and how its pages are built.',
    inPipeline: false,
    groups: [
      {
        title: 'About this site',
        topics: [
          { slug: 'how-to-use', title: 'How to use this site', summary: 'Navigating the pipeline, learning paths and page structure.', kind: 'guide' },
          { slug: 'page-template', title: 'Page template', summary: 'The structure every method page follows, with live examples of each building block.', kind: 'guide' },
          { slug: 'reviewing', title: 'Reviewing a page', summary: 'How pages are checked by independent experts, what reviewers look for, and the review status of every page.', kind: 'guide' },
          { slug: 'citing', title: 'How to cite', summary: 'Citing the site or one of its pages, versions and archived releases, licences, and the sister EEG Encyclopedia.', kind: 'guide' },
        ],
      },
    ],
  },
];

export const kindLabels: Record<TopicKind, string> = {
  concept: 'Concept',
  method: 'Method',
  compare: 'Compare',
  guide: 'Guide',
};

export function getSection(id: string): Section | undefined {
  return sections.find((s) => s.id === id);
}

export interface FlatTopic extends Topic {
  section: Section;
  group: Group;
  id: string; // "<section>/<slug>"
}

export const allTopics: FlatTopic[] = sections.flatMap((section) =>
  section.groups.flatMap((group) =>
    group.topics.map((t) => ({ ...t, section, group, id: `${section.id}/${t.slug}` })),
  ),
);
