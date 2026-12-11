/**
 * Recommended defaults at a glance, for /reference/cheat-sheets/.
 *
 * Every `value` is the "Recommended default" of a Decisions table on the linked page (`page`), copied
 * or shortened; `why` condenses the trade-off column of the same row. Nothing here is new advice:
 * change a default on its page first, then here. Every id must exist in src/data/structure.ts
 * (checked by src/lib/fmri/__tests__/reference-comparisons.test.ts).
 */

export interface CheatDefault {
  decision: string;
  value: string;
  why: string;
  /** Topic id, "<section>/<slug>", whose Decisions table gives this default. */
  page: string;
}

export interface CheatStage {
  id: string;
  title: string;
  defaults: CheatDefault[];
}

export const CHEAT_STAGES: CheatStage[] = [
  {
    id: 'design',
    title: 'Design',
    defaults: [
      {
        decision: 'Block length',
        value: '10–20 s per block, rest of similar length (period 20–40 s)',
        why: 'Shorter blocks lose the build-up of the response; longer ones put the signal where the high-pass filter removes it.',
        page: 'design-acquisition/design-types',
      },
      {
        decision: 'Rapid event-related spacing',
        value: 'Mean SOA 2–6 s, randomized order, jitter or null trials',
        why: 'Fixed short intervals make condition versus baseline nearly unestimable.',
        page: 'design-acquisition/design-types',
      },
      {
        decision: 'Jitter and null events',
        value: 'Exponential-like jitter (minimum 1–2 s); null events in 25–50 % of slots if baseline matters',
        why: 'Too few null events leave the baseline poorly estimated; very long intervals waste time.',
        page: 'design-acquisition/design-efficiency',
      },
      {
        decision: 'Contrast to optimize',
        value: 'The main contrast of the study, stated in advance; check efficiency on the actual design matrix',
        why: 'Efficiency for A − B and for A versus baseline can differ by an order of magnitude.',
        page: 'design-acquisition/design-efficiency',
      },
      {
        decision: 'Trials per condition',
        value: '30–60 for univariate contrasts; more for single-trial or individual-difference analyses',
        why: 'Rare, behaviour-defined conditions (errors, forgotten items) often end up with too few trials.',
        page: 'design-acquisition/scan-time',
      },
      {
        decision: 'Runs and task time',
        value: 'Several runs of 5–10 min; 20–30 min of task per participant',
        why: 'Long runs tire participants and accumulate drift; the total depends on effect size and efficiency.',
        page: 'design-acquisition/scan-time',
      },
      {
        decision: 'Resting state',
        value: '10 min or more per session, eyes open on a fixation cross',
        why: 'Reliability keeps improving with length; eyes closed changes networks and invites sleep.',
        page: 'connectivity/resting-state',
      },
      {
        decision: 'Participants',
        value: 'Justified by a power analysis at the threshold you will use, with effect sizes from large studies, shrunk',
        why: 'Pilot and peak effect sizes are inflated, and power at p < .05 overstates whole-brain power.',
        page: 'statistics/power-sample-size',
      },
    ],
  },
  {
    id: 'acquisition',
    title: 'Acquisition',
    defaults: [
      {
        decision: 'Voxel size and TR (3 T)',
        value: '2–2.5 mm isotropic; TR 0.8–2 s',
        why: 'Smaller voxels and shorter TRs cost SNR per volume and add acceleration artifacts.',
        page: 'design-acquisition/epi-parameters',
      },
      {
        decision: 'TE',
        value: '≈ T2* of the target region (25–35 ms at 3 T)',
        why: 'Shorter keeps signal near the sinuses but lowers BOLD contrast elsewhere.',
        page: 'design-acquisition/epi-parameters',
      },
      {
        decision: 'Coverage and phase encoding',
        value: 'Whole brain including the cerebellum; anterior–posterior, the same for all runs',
        why: 'Partial coverage limits what can be analysed; left–right encoding distorts the hemispheres asymmetrically.',
        page: 'design-acquisition/epi-parameters',
      },
      {
        decision: 'Acceleration',
        value: 'In-plane ×2; multiband 2–4 at 3 T; keep the single-band reference',
        why: 'Higher factors add g-factor noise and slice leakage; the SBRef helps registration.',
        page: 'design-acquisition/acceleration',
      },
      {
        decision: 'Field map',
        value: 'Always: spin-echo EPI pair of opposite polarity, same readout as the BOLD runs, every session after the shim',
        why: 'Needed for distortion correction; a mismatched readout or shim gives the wrong displacement.',
        page: 'design-acquisition/field-maps',
      },
      {
        decision: 'Multi-echo',
        value: '3 echoes, first TE ≈ 12–15 ms; T2*-weighted combination; ME-ICA with manual review',
        why: 'The short first echo captures short-T2* regions; automatic classification can mislabel components.',
        page: 'design-acquisition/multi-echo',
      },
      {
        decision: 'Anatomy',
        value: '3D MPRAGE, 1 mm isotropic (0.8 mm for surface work); deface before sharing',
        why: 'Higher resolution takes longer and is more motion-sensitive; faces in 3D scans are identifiable.',
        page: 'design-acquisition/structural-scans',
      },
      {
        decision: 'Physiology',
        value: 'Pulse and respiration at ≥ 100 Hz, with scanner triggers on the same system',
        why: 'Without triggers, alignment depends on clocks and logs.',
        page: 'design-acquisition/physio-recording',
      },
    ],
  },
  {
    id: 'preprocessing',
    title: 'Preprocessing',
    defaults: [
      {
        decision: 'Pipeline',
        value: 'One pinned fMRIPrep version; MNI152NLin2009cAsym:res-2; surface reconstruction on; read every report and run MRIQC',
        why: 'Versions differ in outputs and confounds; reports catch failures the pipeline cannot detect.',
        page: 'preprocessing/fmriprep',
      },
      {
        decision: 'Slice timing',
        value: 'Apply for 2D EPI with TR ≥ 1.5 s in event-related designs, using the recorded SliceTiming',
        why: 'Assumed slice orders are often wrong for interleaved and multiband sequences.',
        page: 'preprocessing/slice-timing',
      },
      {
        decision: 'Resampling',
        value: 'One interpolation combining realignment, distortion correction and normalization',
        why: 'Each separate resampling smooths the data.',
        page: 'preprocessing/motion-correction',
      },
      {
        decision: 'Smoothing',
        value: 'Gaussian 2–3 × voxel size (6 mm for 2–3 mm voxels), after normalization; report the FWHM',
        why: 'Larger kernels gain sensitivity to large effects and lose specificity.',
        page: 'preprocessing/smoothing',
      },
      {
        decision: 'High-pass filter',
        value: 'Cosine regressors in the GLM: 128 s for task; 0.008–0.01 Hz for rest',
        why: 'A shorter cutoff removes task signal; filtering separately requires filtering the design identically.',
        page: 'preprocessing/temporal-filtering',
      },
      {
        decision: 'Nuisance model',
        value: '6P for task, 24P for rest; eroded WM/CSF or aCompCor; decide on GSR explicitly; filter in the same model',
        why: 'More terms model more artifact but cost degrees of freedom; separate filtering reintroduces noise.',
        page: 'preprocessing/nuisance-regression',
      },
      {
        decision: 'Censoring',
        value: 'FD > 0.5 mm (lenient) or 0.2 mm (strict), plus 1 volume before and 2 after',
        why: 'Motion effects outlast the flagged volume; stricter thresholds remove more data.',
        page: 'preprocessing/censoring',
      },
      {
        decision: 'Motion exclusion',
        value: 'Task: mean FD > 0.5 mm. Rest: mean FD > 0.2–0.3 mm or < 5 min left. Fixed in advance',
        why: 'Connectivity is much more sensitive to motion than activation; exclusions often hit some groups more.',
        page: 'preprocessing/quality-control',
      },
      {
        decision: 'Visual QC',
        value: 'Mean image, carpet plot and registration for every run',
        why: 'Catches failures that metrics miss.',
        page: 'preprocessing/quality-control',
      },
    ],
  },
  {
    id: 'glm',
    title: 'Task GLM',
    defaults: [
      {
        decision: 'Response model',
        value: 'Canonical HRF; add the temporal derivative when latency may vary',
        why: 'Flexible bases fit more shapes but cost power and are harder to summarize.',
        page: 'analysis/hrf-modeling',
      },
      {
        decision: 'Inference with basis sets',
        value: 't test for one column; F test or combined amplitude for basis sets',
        why: 'The canonical β alone stays biased for shifted responses; F does not give a signed effect.',
        page: 'analysis/hrf-modeling',
      },
      {
        decision: 'Noise model',
        value: 'Prewhitening: AR(1) for TR ≥ 2 s, higher order for short TRs',
        why: 'OLS standard errors are wrong for autocorrelated noise.',
        page: 'analysis/autocorrelation',
      },
      {
        decision: 'Confounds and scaling',
        value: '6 or 24 motion parameters (plus outlier regressors if needed); data scaled to a mean of 100',
        why: 'Each regressor costs a degree of freedom; scaling makes betas comparable.',
        page: 'analysis/glm-intro',
      },
      {
        decision: 'Runs',
        value: 'One model per run, or run-specific regressors and drifts',
        why: 'Concatenating runs without run-specific terms biases betas.',
        page: 'analysis/glm-intro',
      },
      {
        decision: 'Contrasts',
        value: 'Weights summing to zero; one-sided t with a direction stated in advance, or F',
        why: 'Unbalanced weights change the scale; testing both directions with t doubles false positives.',
        page: 'analysis/contrasts',
      },
      {
        decision: 'Single-trial estimates',
        value: 'LSS for rapid designs, LSA for slow designs',
        why: 'LSS biases toward the mean; LSA is noisy when regressors overlap.',
        page: 'analysis/single-trial',
      },
      {
        decision: 'Decoding',
        value: 'Linear classifier; no or light smoothing (≤ 4 mm); leave one run out; permutations within runs',
        why: 'Nonlinear classifiers rarely help; splitting trials within runs inflates accuracy.',
        page: 'analysis/decoding',
      },
      {
        decision: 'Cross-validation hygiene',
        value: 'Feature selection and scaling inside training folds; nested tuning or defaults',
        why: 'Anything fitted on all data leaks into the test set.',
        page: 'analysis/cross-validation',
      },
    ],
  },
  {
    id: 'connectivity',
    title: 'Connectivity',
    defaults: [
      {
        decision: 'Denoising for connectivity',
        value: '24P + aCompCor or WM/CSF, with censoring; consider GSR; check QC-FC',
        why: 'Connectivity is very sensitive to motion; more regressors cost degrees of freedom.',
        page: 'connectivity/motion-connectivity',
      },
      {
        decision: 'Motion at the group level',
        value: 'Mean FD as a covariate, exclusion thresholds fixed in advance',
        why: 'A covariate removes only linear effects, and can remove real ones if motion tracks the variable of interest.',
        page: 'connectivity/motion-connectivity',
      },
      {
        decision: 'Atlas',
        value: 'A functional atlas, 200–400 cortical parcels plus subcortex and cerebellum, in its own space',
        why: 'Anatomical atlases are heterogeneous; finer parcels are noisier and harder to align.',
        page: 'connectivity/parcellations',
      },
      {
        decision: 'Estimator',
        value: 'Pearson for description; Ledoit–Wolf partial correlation or tangent space for comparisons',
        why: 'Partial measures are closer to direct links but noisier.',
        page: 'connectivity/fc-estimators',
      },
      {
        decision: 'Averaging correlations',
        value: 'Fisher z before averaging or testing; tangent reference fitted on training data only',
        why: 'A reference fitted on everyone leaks test information.',
        page: 'connectivity/fc-estimators',
      },
      {
        decision: 'Task connectivity',
        value: 'Generalized PPI with deconvolution and all task regressors',
        why: 'Standard PPI leaves task variance unmodelled; missing task regressors turn activation into coupling.',
        page: 'connectivity/ppi',
      },
      {
        decision: 'Graphs',
        value: 'Proportional thresholds over a range of densities; degree-preserving random reference',
        why: 'Absolute thresholds let density vary with mean connectivity.',
        page: 'connectivity/graph-theory',
      },
      {
        decision: 'Prediction',
        value:
          'Repeated 5- or 10-fold or a held-out sample; linear models; confounds removed inside folds; R² and MAE; permute the whole pipeline',
        why: 'Leave-one-out is unstable, r ignores bias and scale, and parametric tests on fold scores are invalid.',
        page: 'connectivity/predictive-modelling',
      },
    ],
  },
  {
    id: 'group',
    title: 'Group inference',
    defaults: [
      {
        decision: 'What to pass up',
        value: 'One contrast estimate per participant, not a t map',
        why: 't maps mix effect size with each participant’s noise.',
        page: 'statistics/group-glm',
      },
      {
        decision: 'Second-level estimator',
        value: 'OLS; mixed effects when first-level precision varies widely; fixed effects only within a participant',
        why: 'Mixed effects needs well-estimated first-level variances; fixed effects across people do not generalize.',
        page: 'statistics/mixed-effects',
      },
      {
        decision: 'Covariates',
        value: 'A short list chosen in advance, centred on the whole-sample mean; report VIFs',
        why: 'Within-group centring gives back the unadjusted group difference.',
        page: 'statistics/covariates',
      },
      {
        decision: 'Error rate and search space',
        value: 'FWE at 5 % for claims about locations, over the whole brain or a region declared in advance; test both directions',
        why: 'Smaller search spaces help only if chosen independently of the data.',
        page: 'statistics/multiple-comparisons',
      },
      {
        decision: 'Cluster inference',
        value: 'Cluster-forming threshold p < .001 or stricter; permutation null',
        why: 'Liberal thresholds give large, unlocalized clusters and fail with parametric nulls.',
        page: 'statistics/cluster-inference',
      },
      {
        decision: 'TFCE',
        value: 'H = 2; E = 0.5 for volumes, 1 for surfaces; fixed in advance',
        why: 'Larger E favours broad effects, larger H sharp ones.',
        page: 'statistics/tfce',
      },
      {
        decision: 'Permutations',
        value: '5,000 or more for final results; Freedman–Lane with nuisance covariates',
        why: 'p values cannot go below 1/(N + 1); shuffling raw data with covariates is not exact.',
        page: 'statistics/permutation',
      },
      {
        decision: 'Effect sizes',
        value: "Cohen's d or partial r with confidence intervals, from independent data or the whole map",
        why: 'Peak effect sizes from the same thresholded map are inflated.',
        page: 'statistics/group-glm',
      },
    ],
  },
  {
    id: 'reporting',
    title: 'Reporting',
    defaults: [
      {
        decision: 'What to show',
        value: 'The full map, with significant regions highlighted',
        why: 'Thresholded-only figures hide signs, sizes and context.',
        page: 'reporting/visualization',
      },
      {
        decision: 'Colour maps',
        value: 'Diverging and symmetric for signed data; perceptually uniform sequential for unsigned data',
        why: 'Positive-only maps drop a sign; rainbow maps create false boundaries.',
        page: 'reporting/visualization',
      },
      {
        decision: 'Range and threshold',
        value: 'Symmetric, fixed range across panels with a colour bar; display threshold = inferential threshold, stated',
        why: 'Automatic ranges and display thresholds chosen for appearance mislead.',
        page: 'reporting/visualization',
      },
      {
        decision: 'Coordinate space',
        value: 'MNI with the exact template named; Lancaster transforms to convert Talairach',
        why: '"MNI" alone is ambiguous across templates and software.',
        page: 'reporting/coordinates-labels',
      },
      {
        decision: 'Labels',
        value: 'A named probabilistic or surface atlas (e.g. Desikan–Killiany) and a named network atlas (e.g. Yeo)',
        why: 'The Talairach Daemon labels a single post-mortem brain.',
        page: 'reporting/coordinates-labels',
      },
      {
        decision: 'Cluster tables',
        value: 'Size, corrected p, peak statistic and coordinates, region shares; several maxima ≥ 8 mm apart; negative effects included',
        why: 'One label per cluster hides its extent; omitting negative effects biases meta-analyses.',
        page: 'reporting/coordinates-labels',
      },
      {
        decision: 'Reverse inference',
        value: "Labelled as a hypothesis, with the region's selectivity stated",
        why: 'Unlabelled reverse inferences read as findings; selectivity decides how much an activation says.',
        page: 'reporting/reverse-inference',
      },
      {
        decision: 'Which guideline',
        value: 'COBIDAS for the full list; the 2008 checklist for a short paper',
        why: 'A complete report is long: put the details in supplementary material, not nowhere.',
        page: 'reporting/reporting-guidelines',
      },
      {
        decision: 'Level of detail',
        value: 'Enough to rerun the analysis without asking the authors; every package with its exact version',
        why: 'Results can change between software versions; share code and parameter files instead of prose.',
        page: 'reporting/reporting-guidelines',
      },
      {
        decision: 'Contrasts',
        value: 'List every contrast and analysis that was run',
        why: 'Reporting only the significant ones hides the number of tests.',
        page: 'reporting/reporting-guidelines',
      },
      {
        decision: 'Pre-registration',
        value: 'Yes for confirmatory analyses, time-stamped on a public registry; a registered report when offered',
        why: 'Takes time before data collection; deviations must be reported.',
        page: 'reporting/open-science',
      },
      {
        decision: 'Sharing',
        value: 'Raw data in BIDS on OpenNeuro (faces removed), unthresholded maps on NeuroVault, code in a versioned repository',
        why: 'Needs consent and curation; unthresholded maps enable image-based meta-analysis.',
        page: 'reporting/open-science',
      },
      {
        decision: 'Meta-analysis method',
        value: 'Image-based random effects when maps exist; otherwise ALE or MKDA on pre-specified experiments in one space',
        why: 'Peaks discard sub-threshold information; mixing Talairach and MNI shifts peaks by millimetres.',
        page: 'reporting/meta-analysis',
      },
      {
        decision: 'Meta-analysis threshold',
        value: 'Family-wise or cluster-level correction, one experiment per sample per question',
        why: 'Uncorrected or FDR thresholds are lenient for convergence maps; contrasts from one sample are not independent.',
        page: 'reporting/meta-analysis',
      },
    ],
  },
];
