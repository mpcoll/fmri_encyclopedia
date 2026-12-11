/**
 * The mistakes reviewers see most often, for /reference/pitfalls/.
 *
 * Gathered from the "Common pitfalls" blocks of the topic pages, de-duplicated and grouped by stage.
 * Each item keeps the wording of the page it comes from as closely as possible; `pages` lists the
 * page that explains it first, then other pages that raise the same point. Every id must exist in
 * src/data/structure.ts (checked by src/lib/fmri/__tests__/reference-comparisons.test.ts).
 */

export type PitfallGroup = 'design' | 'acquisition' | 'preprocessing' | 'modelling' | 'connectivity' | 'statistics' | 'reporting';

export const PITFALL_GROUPS: { id: PitfallGroup; label: string }[] = [
  { id: 'design', label: 'Design' },
  { id: 'acquisition', label: 'Acquisition' },
  { id: 'preprocessing', label: 'Preprocessing' },
  { id: 'modelling', label: 'Modelling' },
  { id: 'connectivity', label: 'Connectivity' },
  { id: 'statistics', label: 'Statistics' },
  { id: 'reporting', label: 'Reporting' },
];

export interface Pitfall {
  group: PitfallGroup;
  title: string;
  why: string;
  /** Topic ids, "<section>/<slug>"; the first one explains the pitfall. */
  pages: string[];
}

export const PITFALLS: Pitfall[] = [
  // Design
  {
    group: 'design',
    title: 'Unmodelled events',
    why: 'Instructions, cues, feedback, errors and missed responses evoke responses of their own; model them, even if they are not of interest.',
    pages: ['design-acquisition/baselines-confounds'],
  },
  {
    group: 'design',
    title: 'Orthogonalizing to remove a confound',
    why: "Orthogonalizing B with respect to A gives all their shared variance to A: A's estimate changes, B's does not, and the confound is relabelled rather than removed.",
    pages: ['design-acquisition/baselines-confounds', 'analysis/design-matrix'],
  },
  {
    group: 'design',
    title: 'Task-correlated motion',
    why: 'In blocked designs, movement locked to the task can look like activation, especially near the edges of the brain; check motion parameters against the design before interpreting it.',
    pages: ['design-acquisition/baselines-confounds', 'preprocessing/quality-control'],
  },
  {
    group: 'design',
    title: 'Fixed intervals in rapid designs',
    why: 'A trial every 2 s with no jitter makes the regressor nearly constant, so the response relative to baseline cannot be estimated.',
    pages: ['design-acquisition/design-types', 'design-acquisition/design-efficiency'],
  },
  {
    group: 'design',
    title: 'Optimizing the wrong contrast',
    why: 'A sequence tuned for A − B can leave A versus baseline nearly unestimable, and vice versa; optimize the contrast stated in advance.',
    pages: ['design-acquisition/design-efficiency'],
  },
  {
    group: 'design',
    title: 'A high-pass filter that removes the design',
    why: 'Long block periods and slow parametric regressors can be largely filtered out: a 60-s cutoff on 40-s task and 40-s rest blocks removes much of the effect. Compute efficiency with the drift terms in the model.',
    pages: ['design-acquisition/design-efficiency', 'preprocessing/temporal-filtering'],
  },

  // Acquisition
  {
    group: 'acquisition',
    title: 'Cutting off part of the brain',
    why: 'Check coverage on the localizer for every participant; the cerebellum and the top of the motor cortex are the usual victims.',
    pages: ['design-acquisition/epi-parameters'],
  },
  {
    group: 'acquisition',
    title: 'Wrong phase-encoding sign or readout time',
    why: 'A wrong PhaseEncodingDirection (j vs j−) or TotalReadoutTime doubles the distortion instead of removing it; check corrected images against the T1-weighted image.',
    pages: ['design-acquisition/field-maps', 'preprocessing/distortion-correction'],
  },
  {
    group: 'acquisition',
    title: 'Field maps that do not match the runs',
    why: 'Re-shimming or moving the table after the field map means it describes a different field; field maps not linked to their runs in BIDS make pipelines silently skip distortion correction.',
    pages: ['design-acquisition/field-maps', 'design-acquisition/formats-bids'],
  },
  {
    group: 'acquisition',
    title: 'Expecting distortion correction to restore dropout',
    why: 'Lost signal stays lost: in orbitofrontal and inferior temporal cortex there may be no signal to activate, so check the brain mask and mean EPI before interpreting null results there.',
    pages: ['design-acquisition/field-maps', 'foundations/kspace-epi'],
  },
  {
    group: 'acquisition',
    title: 'Assuming a shorter TR always means more power',
    why: 'Correlated physiological noise and lower signal per volume eat much of the gain, and acceleration adds g-factor noise and slice leakage; the benefit depends on the analysis.',
    pages: ['design-acquisition/acceleration', 'foundations/kspace-epi'],
  },

  // Preprocessing
  {
    group: 'preprocessing',
    title: 'Deciding exclusions after seeing the results',
    why: 'Exclusion and censoring thresholds chosen after the results, or applied differently to different groups, bias the comparison; set them in advance.',
    pages: ['preprocessing/quality-control', 'connectivity/motion-connectivity'],
  },
  {
    group: 'preprocessing',
    title: 'Not looking at the data',
    why: 'Rings of activation at the brain edge or in the ventricles signal motion or registration problems, and a 3–5 mm registration error puts activation in the wrong sulcus without showing in the statistics.',
    pages: ['preprocessing/quality-control', 'preprocessing/coregistration'],
  },
  {
    group: 'preprocessing',
    title: 'Assuming realignment or motion regressors remove motion artifact',
    why: 'Realignment leaves residual effects, and even 24 motion parameters do not remove the delayed, widespread effects of large movements.',
    pages: ['preprocessing/motion-correction', 'preprocessing/nuisance-regression', 'connectivity/motion-connectivity'],
  },
  {
    group: 'preprocessing',
    title: 'Filtering the data but not the confounds',
    why: 'Unfiltered nuisance regressors reintroduce the frequencies the filter removed; filter data and confounds the same way, ideally in one model.',
    pages: ['preprocessing/nuisance-regression', 'preprocessing/pipeline-order', 'preprocessing/temporal-filtering'],
  },
  {
    group: 'preprocessing',
    title: 'Wrong slice order',
    why: 'Interleaved orders differ between vendors and with the number of slices, and multiband slices share acquisition times; use the recorded slice times, not an assumed order.',
    pages: ['preprocessing/slice-timing', 'design-acquisition/acceleration'],
  },
  {
    group: 'preprocessing',
    title: 'Choosing the smoothing kernel after looking at the results',
    why: 'Kernel size changes which effects appear, so it is an analytic degree of freedom; choose it for the expected effect and report it.',
    pages: ['preprocessing/smoothing', 'preprocessing/compare-smoothing'],
  },
  {
    group: 'preprocessing',
    title: 'Censoring without excluding participants with little data left',
    why: 'Correlations from a few minutes of data are noisy, and the amount of data left then differs between participants.',
    pages: ['preprocessing/censoring'],
  },
  {
    group: 'preprocessing',
    title: 'Trusting ICA labels blindly',
    why: 'Automatic classifiers misclassify components, especially in unusual populations or acquisitions and when task effects are strong; inspect maps, time courses and spectra.',
    pages: ['preprocessing/ica-denoising', 'design-acquisition/multi-echo'],
  },

  // Modelling
  {
    group: 'modelling',
    title: 'Reading t maps as effect sizes',
    why: 't mixes effect size and noise; report betas or percent signal change, and take contrast estimates, not t maps, to the group level.',
    pages: ['analysis/glm-intro', 'statistics/group-glm'],
  },
  {
    group: 'modelling',
    title: "Interpreting a beta without its regressor's scale",
    why: 'A beta depends on event duration, HRF normalization and modulator units; compare betas only across identically built regressors.',
    pages: ['analysis/glm-intro', 'analysis/roi-analysis'],
  },
  {
    group: 'modelling',
    title: 'Comparing significance instead of testing the difference',
    why: '"Significant for A, not for B" is not a difference between A and B; it needs an A − B test.',
    pages: ['analysis/contrasts'],
  },
  {
    group: 'modelling',
    title: 'Not looking at the design matrix',
    why: 'Plot it and its correlation matrix for every participant: contrasts on collinear regressors can be badly estimated even when their sum is fine.',
    pages: ['analysis/design-matrix', 'analysis/contrasts'],
  },
  {
    group: 'modelling',
    title: 'Timing errors in the events',
    why: 'Onsets in the wrong units (scans vs seconds), or not shifted after removing dummy scans, silently ruin the model.',
    pages: ['analysis/design-matrix', 'design-acquisition/formats-bids'],
  },
  {
    group: 'modelling',
    title: 'Assuming the canonical HRF fits every group',
    why: 'Children, older adults and clinical groups can have different responses, so a group difference in amplitude may be a difference in shape; check fits or use a more flexible model.',
    pages: ['foundations/hrf', 'analysis/hrf-modeling'],
  },
  {
    group: 'modelling',
    title: 'Summarizing flexible HRF models with the wrong statistic',
    why: 'The canonical β of a derivative model is as biased as the canonical model for shifted responses (use a combined amplitude or an F test), and the peak of FIR bins is biased upwards even with no response.',
    pages: ['analysis/hrf-modeling', 'analysis/compare-hrf'],
  },
  {
    group: 'modelling',
    title: 'Hidden orthogonalization',
    why: 'Software defaults may orthogonalize parametric modulators serially, which changes the meaning of every regressor but the first; check the order and the setting.',
    pages: ['analysis/parametric-modulation', 'analysis/design-matrix', 'analysis/model-based'],
  },
  {
    group: 'modelling',
    title: 'Leakage in decoding',
    why: 'Feature selection, scaling or tuning on all data, or training and testing on trials from the same run, inflate accuracy, even to "significant" decoding of noise.',
    pages: ['analysis/cross-validation', 'analysis/decoding', 'analysis/compare-classifiers'],
  },

  // Connectivity
  {
    group: 'connectivity',
    title: 'Comparing groups that differ in motion without checking',
    why: 'Patients, children and older adults move more (and may sleep more); developmental and clinical connectivity effects can be motion effects.',
    pages: ['connectivity/motion-connectivity', 'connectivity/resting-state', 'connectivity/seed-based'],
  },
  {
    group: 'connectivity',
    title: 'Ignoring that motion is a trait',
    why: 'Behavioural measures correlate with motion, so connectivity–behaviour correlations and trait predictions can run through it; check prediction from motion alone and with motion removed.',
    pages: ['connectivity/motion-connectivity', 'connectivity/predictive-modelling'],
  },
  {
    group: 'connectivity',
    title: 'Reading a correlation as a direct connection',
    why: 'In a chain or around a hub, regions that are not directly related are still correlated; and what counts as "direct" depends on the regions in the atlas.',
    pages: ['connectivity/fc-estimators', 'connectivity/compare-fc-estimators'],
  },
  {
    group: 'connectivity',
    title: 'Reading direction into PPI or Granger causality',
    why: "A PPI slope also changes with a third region or with the seed's signal-to-noise ratio, and regional HRF differences can reverse Granger causality on BOLD.",
    pages: ['connectivity/ppi', 'connectivity/effective-connectivity'],
  },
  {
    group: 'connectivity',
    title: 'Multiplying BOLD signals in an event-related PPI',
    why: 'The interaction happens at the neural level; in event-related designs deconvolve first.',
    pages: ['connectivity/ppi', 'connectivity/compare-task-connectivity'],
  },
  {
    group: 'connectivity',
    title: 'Reading negative correlations after GSR as anticorrelated networks',
    why: 'Global signal regression shifts correlations towards negative and can introduce them; show that they survive without GSR.',
    pages: ['connectivity/seed-based', 'preprocessing/global-signal'],
  },
  {
    group: 'connectivity',
    title: 'Treating film or task data as rest',
    why: 'A stimulus drives shared signals, so two regions can correlate because they respond to the same scenes.',
    pages: ['connectivity/resting-state', 'connectivity/seed-based', 'connectivity/fc-estimators'],
  },
  {
    group: 'connectivity',
    title: 'Choosing the atlas after seeing results',
    why: 'The atlas changes every connection and measure built on it; try several only if all are reported, or choose inside cross-validation.',
    pages: ['connectivity/parcellations', 'connectivity/compare-parcellations'],
  },
  {
    group: 'connectivity',
    title: 'Feature selection or confound regression on the whole sample',
    why: 'Any step fitted on all participants before cross-validation leaks information; even feature selection alone predicts pure noise.',
    pages: ['connectivity/predictive-modelling', 'statistics/circularity'],
  },

  // Statistics
  {
    group: 'statistics',
    title: 'Reporting "p < .001 uncorrected" peaks as results',
    why: 'The family-wise error of such a map is unknown and often high; it is not a correction.',
    pages: ['statistics/multiple-comparisons', 'statistics/compare-corrections'],
  },
  {
    group: 'statistics',
    title: 'Calling a peak inside a significant cluster significant',
    why: 'Cluster inference says only that somewhere in the cluster is active; say which regions it spans, and avoid liberal cluster-forming thresholds that make clusters huge.',
    pages: ['statistics/cluster-inference', 'statistics/compare-corrections'],
  },
  {
    group: 'statistics',
    title: 'Circular analysis',
    why: 'Selecting voxels, regions or a small-volume mask with the same data and contrast that are then tested inflates both the test and the reported effect size.',
    pages: ['statistics/circularity', 'analysis/roi-analysis', 'statistics/small-volume', 'design-acquisition/localizers'],
  },
  {
    group: 'statistics',
    title: 'Treating a non-significant map as evidence of no effect',
    why: 'A correction trades sensitivity for error control, and an underpowered study misses real effects; absence of evidence is not evidence of absence.',
    pages: ['statistics/multiple-comparisons', 'statistics/power-sample-size', 'statistics/bayesian'],
  },
  {
    group: 'statistics',
    title: 'Switching from FWE to FDR after an empty map',
    why: 'Choose the error rate before looking; and q = .05 is an average share of false discoveries, not each voxel’s chance of being false.',
    pages: ['statistics/fdr'],
  },
  {
    group: 'statistics',
    title: 'Fixed-effects results presented as population findings',
    why: 'Testing against scan-to-scan noise leaves out between-participant variance and generalizes only to the people scanned.',
    pages: ['statistics/group-glm', 'statistics/mixed-effects'],
  },
  {
    group: 'statistics',
    title: '"Controlling for" a variable that differs between groups',
    why: 'The adjustment extrapolates and cannot remove differences tied to group membership; the groups are not made comparable.',
    pages: ['statistics/covariates'],
  },
  {
    group: 'statistics',
    title: 'Planning or reporting effect sizes from selected peaks',
    why: 'Peak and small-study effect sizes are inflated by selection (the winner’s curse), so power analyses built on them are optimistic.',
    pages: ['statistics/power-sample-size', 'design-acquisition/scan-time', 'analysis/roi-analysis'],
  },

  // Reporting
  {
    group: 'reporting',
    title: 'Reading blank cortex as "no effect"',
    why: 'It means "did not pass this threshold", and a display threshold different from the inferential one, or unstated, misleads further.',
    pages: ['reporting/visualization'],
  },
  {
    group: 'reporting',
    title: 'Rainbow or hot colour maps for signed statistics',
    why: 'Rainbow lightness is not monotonic, so strong values can look darker than weak ones, and hot maps make negative effects vanish without a trace.',
    pages: ['reporting/visualization'],
  },
  {
    group: 'reporting',
    title: 'Coordinates without a space',
    why: '"MNI" without the template or software named, or MNI and Talairach mixed without conversion, places results millimetres off.',
    pages: ['reporting/coordinates-labels', 'preprocessing/normalization'],
  },
  {
    group: 'reporting',
    title: 'Naming a cluster by the label of its peak',
    why: 'Clusters often span several regions or networks; list the regions covered and several local maxima.',
    pages: ['reporting/coordinates-labels'],
  },
  {
    group: 'reporting',
    title: '"Region X was active, so process Y occurred"',
    why: 'Reverse inference presented as a result rather than as an inference whose strength depends on how selective the region is.',
    pages: ['reporting/reverse-inference', 'reporting/coordinates-labels'],
  },
];
