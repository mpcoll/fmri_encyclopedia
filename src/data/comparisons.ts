/**
 * Every compare page of the site in one place, for /reference/comparison-matrix/.
 *
 * `table` is copied from the page's own compare table (first <div class="compare-table">): criteria,
 * method names and cells as written there, with markdown and citations removed. The test
 * src/lib/fmri/__tests__/reference-comparisons.test.ts re-reads each MDX file and fails if they drift.
 *
 * `entries` summarizes each method in one row for the filterable matrix. `use` and `risk` are copied
 * from the "Typical use" / "Best for" / "Best when" / "Best design" and "Main risk" rows when the page
 * has them; otherwise they are paraphrased from the table cells and the page's TL;DR. `bottomLine`
 * condenses the TL;DR. `page` is the method page that explains the method (null if only the compare
 * page covers it).
 */

export interface CompareRow {
  criterion: string;
  cells: string[];
}

export interface MatrixEntry {
  method: string;
  page: string | null;
  use: string;
  strengths: string;
  risk: string;
}

export interface ComparePage {
  /** Topic id of the compare page, "<section>/<slug>". */
  id: string;
  bottomLine: string;
  table: { methods: string[]; rows: CompareRow[] };
  entries: MatrixEntry[];
}

/** Rows whose cells are copied verbatim into `use` and `risk`. */
export const USE_ROWS = ['Typical use', 'Best for', 'Best when', 'Best design'];
export const RISK_ROWS = ['Main risk'];

export const COMPARE_PAGES: ComparePage[] = [
  {
    id: 'design-acquisition/compare-designs',
    bottomLine:
      'Block designs for detection, rapid randomized event-related designs for response shape and robustness to the HRF, slow event-related designs only for psychological or interpretive reasons.',
    table: {
      methods: ['Block', 'Slow event-related', 'Rapid event-related'],
      rows: [
        { criterion: 'Detection power', cells: ['highest', 'lowest', 'intermediate'] },
        {
          criterion: 'Estimating the response shape',
          cells: ['poor (not possible with strictly periodic blocks)', 'possible, few trials', 'best'],
        },
        {
          criterion: 'Sensitivity to the assumed HRF',
          cells: ['low: sustained responses are similar whatever the HRF', 'high', 'moderate; can be relaxed with flexible HRF models'],
        },
        { criterion: 'Trial order', cells: ['predictable', 'can be random', 'random'] },
        { criterion: 'Sorting trials after the fact', cells: ['no', 'yes', 'yes'] },
        { criterion: 'Relies on linear summation', cells: ['yes, within blocks', 'little', 'yes'] },
        {
          criterion: 'Typical use',
          cells: [
            'localizers, clinical mapping, small effects',
            'HRF studies, long responses, special populations',
            'most cognitive experiments, decoding, RSA',
          ],
        },
      ],
    },
    entries: [
      {
        method: 'Block',
        page: 'design-acquisition/design-types',
        use: 'localizers, clinical mapping, small effects',
        strengths: 'highest detection power; low sensitivity to the assumed HRF',
        risk: 'cannot estimate the response shape; predictable trial order',
      },
      {
        method: 'Slow event-related',
        page: 'design-acquisition/design-types',
        use: 'HRF studies, long responses, special populations',
        strengths: 'random order; trials can be sorted after the fact; relies little on linear summation',
        risk: 'lowest detection power; high sensitivity to the assumed HRF',
      },
      {
        method: 'Rapid event-related',
        page: 'design-acquisition/design-efficiency',
        use: 'most cognitive experiments, decoding, RSA',
        strengths: 'best estimate of the response shape; random order; trials can be sorted after the fact',
        risk: 'relies on linear summation; detection power below blocks',
      },
    ],
  },
  {
    id: 'design-acquisition/compare-protocols',
    bottomLine:
      'No protocol is best for everything: choose by the regions, the spatial scale and the analysis, then pilot the protocol on the regions that matter.',
    table: {
      methods: ['Single-band (3 T)', 'Multiband (3 T)', 'Multiband multi-echo (3 T)', 'High resolution (7 T)'],
      rows: [
        { criterion: 'Typical voxel / TR', cells: ['3 mm / 2 s', '2 mm / 0.7–1 s', '2.5 mm / 1–1.5 s', '1–1.5 mm / 1.5–2.5 s'] },
        {
          criterion: 'Temporal SNR per voxel',
          cells: ['highest', 'low (small voxels, short TR)', 'intermediate', 'low per voxel, high for its size'],
        },
        { criterion: 'Short-T2* regions', cells: ['poor', 'poor to moderate', 'best', 'poor without care'] },
        {
          criterion: 'Distortion',
          cells: ['moderate', 'moderate to large (long readout)', 'small (in-plane acceleration)', 'large unless accelerated'],
        },
        { criterion: 'Artifact risks', cells: ['few', 'slice leakage, g-factor noise', 'as multiband', 'B0 and B1 inhomogeneity, SAR'] },
        { criterion: 'Processing', cells: ['standard', 'standard', 'combination (and ME-ICA)', 'specialized for laminar work'] },
        { criterion: 'Data per hour', cells: ['small', 'large', 'larger', 'large'] },
        {
          criterion: 'Typical use',
          cells: [
            'task studies, clinical',
            'resting state, connectomes, fine timing',
            'regions near sinuses, resting state, moving participants',
            'columns, layers, small nuclei',
          ],
        },
      ],
    },
    entries: [
      {
        method: 'Single-band (3 T)',
        page: 'design-acquisition/epi-parameters',
        use: 'task studies, clinical',
        strengths: 'highest temporal SNR per voxel; few artifact risks; standard processing',
        risk: 'coarse and slow (3 mm / 2 s); poor in short-T2* regions',
      },
      {
        method: 'Multiband (3 T)',
        page: 'design-acquisition/acceleration',
        use: 'resting state, connectomes, fine timing',
        strengths: '2 mm / 0.7–1 s; large amount of data per hour',
        risk: 'slice leakage, g-factor noise; low temporal SNR per voxel',
      },
      {
        method: 'Multiband multi-echo (3 T)',
        page: 'design-acquisition/multi-echo',
        use: 'regions near sinuses, resting state, moving participants',
        strengths: 'best in short-T2* regions; small distortion',
        risk: 'artifact risks as multiband; extra processing (combination, ME-ICA)',
      },
      {
        method: 'High resolution (7 T)',
        page: 'design-acquisition/high-field',
        use: 'columns, layers, small nuclei',
        strengths: '1–1.5 mm voxels; high temporal SNR for the voxel size',
        risk: 'B0 and B1 inhomogeneity, SAR; large distortion unless accelerated',
      },
    ],
  },
  {
    id: 'preprocessing/compare-spaces',
    bottomLine:
      'Volume space is adequate for subcortical or whole-brain questions at standard resolution; for cortical topography, surface or native space is better.',
    table: {
      methods: ['Native', 'Volume template (MNI)', 'Surface (fsaverage, fsLR)'],
      rows: [
        {
          criterion: 'Alignment across participants',
          cells: ['none (each in own anatomy)', 'approximate; small sulci misaligned', 'folds aligned on the sphere'],
        },
        { criterion: 'Smoothing', cells: ['in 3D (or none)', 'in 3D, mixes sulcal banks', 'along the cortex'] },
        { criterion: 'Coverage', cells: ['whole brain', 'whole brain', 'cortex (plus subcortex in CIFTI)'] },
        { criterion: 'Group statistics', cells: ['ROI-based', 'voxelwise', 'vertexwise'] },
        {
          criterion: 'Requirements',
          cells: ['individual ROIs or localizers', 'T1w and registration', 'good T1w (and T2w), surface reconstruction'],
        },
        {
          criterion: 'Comparability with literature',
          cells: ['through ROI definitions', 'MNI coordinates', 'parcellations and surface atlases'],
        },
        {
          criterion: 'Typical use',
          cells: [
            'localizer-based ROIs, MVPA, single-case',
            'standard task and resting-state studies',
            'retinotopy, areal mapping, HCP-style connectomics',
          ],
        },
      ],
    },
    entries: [
      {
        method: 'Native',
        page: 'preprocessing/coregistration',
        use: 'localizer-based ROIs, MVPA, single-case',
        strengths: 'each participant in their own anatomy; whole-brain coverage',
        risk: 'no alignment across participants: group statistics need individual ROIs',
      },
      {
        method: 'Volume template (MNI)',
        page: 'preprocessing/normalization',
        use: 'standard task and resting-state studies',
        strengths: 'whole-brain, voxelwise statistics; MNI coordinates comparable with the literature',
        risk: 'approximate alignment (small sulci misaligned); 3D smoothing mixes sulcal banks',
      },
      {
        method: 'Surface (fsaverage, fsLR)',
        page: 'preprocessing/surface-processing',
        use: 'retinotopy, areal mapping, HCP-style connectomics',
        strengths: 'folds aligned on the sphere; smoothing along the cortex',
        risk: 'cortex only (subcortex in CIFTI); needs a good T1w and surface reconstruction',
      },
    ],
  },
  {
    id: 'preprocessing/compare-smoothing',
    bottomLine:
      'Choose the kernel for the expected effect size and the analysis before seeing the results, and report it; 6–8 mm is a good compromise for standard group analyses.',
    table: {
      methods: ['None', '4 mm', '6–8 mm', '10 mm or more'],
      rows: [
        { criterion: 'Small, focal effects', cells: ['detected only if strong', 'best', 'diluted', 'lost'] },
        { criterion: 'Large, weak effects', cells: ['poor', 'poor', 'good', 'best'] },
        { criterion: 'Group overlap', cells: ['low', 'moderate', 'good', 'best'] },
        { criterion: 'Peak location', cells: ['exact', 'close', 'can shift several mm', 'shifts towards larger neighbours'] },
        { criterion: 'Neighbouring effects', cells: ['separate', 'separate', 'may merge', 'merge'] },
        { criterion: 'Fine-grained patterns (MVPA)', cells: ['preserved', 'mostly preserved', 'partly removed', 'largely removed'] },
        {
          criterion: 'Typical use',
          cells: [
            'MVPA, ROI, high resolution, laminar',
            'small structures, single participants',
            'standard group analyses',
            'weak, extended effects; low-precision alignment',
          ],
        },
      ],
    },
    entries: [
      {
        method: 'None',
        page: 'preprocessing/smoothing',
        use: 'MVPA, ROI, high resolution, laminar',
        strengths: 'exact peak location; fine-grained patterns preserved; neighbouring effects stay separate',
        risk: 'small effects detected only if strong; low group overlap',
      },
      {
        method: '4 mm',
        page: 'preprocessing/smoothing',
        use: 'small structures, single participants',
        strengths: 'best for small, focal effects; peaks stay close',
        risk: 'poor for large, weak effects',
      },
      {
        method: '6–8 mm',
        page: 'preprocessing/smoothing',
        use: 'standard group analyses',
        strengths: 'good for large, weak effects; good group overlap',
        risk: 'small effects diluted; peaks can shift several mm; neighbours may merge',
      },
      {
        method: '10 mm or more',
        page: 'preprocessing/smoothing',
        use: 'weak, extended effects; low-precision alignment',
        strengths: 'best for large, weak effects and group overlap',
        risk: 'small effects lost; neighbouring effects merge; peaks shift towards larger neighbours',
      },
    ],
  },
  {
    id: 'preprocessing/compare-denoising',
    bottomLine:
      'No strategy wins on every criterion: choose for the data and the question, decide exclusion criteria in advance, and report QC-FC benchmarks for your own data.',
    table: {
      methods: ['24P', '24P + WM/CSF', '24P + aCompCor', 'ICA-AROMA + WM/CSF', '+ GSR', '+ censoring'],
      rows: [
        {
          criterion: 'Residual motion–connectivity relation',
          cells: ['large', 'moderate to large', 'moderate (good in low motion)', 'small to moderate', 'small', 'smallest'],
        },
        { criterion: 'Distance dependence', cells: ['present', 'present', 'present', 'low to moderate', 'increased', 'smallest'] },
        {
          criterion: 'Degrees of freedom lost',
          cells: ['24', '26', '24 + components', 'number of components + 2', '+ 1 to 4', '+ censored volumes'],
        },
        { criterion: 'Continuous time series', cells: ['yes', 'yes', 'yes', 'yes', 'yes', 'no'] },
        { criterion: 'Changes the meaning of correlations', cells: ['no', 'no', 'no', 'no', 'yes: shifts them towards negative', 'no'] },
        {
          criterion: 'Main risk',
          cells: [
            'residual artifact',
            'residual artifact',
            'fails in high motion',
            'misclassified components',
            'removes global neural signal',
            'unequal data per participant',
          ],
        },
      ],
    },
    entries: [
      {
        method: '24P',
        page: 'preprocessing/nuisance-regression',
        use: '24 motion parameters only',
        strengths: 'continuous time series; 24 degrees of freedom',
        risk: 'residual artifact',
      },
      {
        method: '24P + WM/CSF',
        page: 'preprocessing/nuisance-regression',
        use: 'motion parameters plus white-matter and CSF signals',
        strengths: 'continuous time series; 26 degrees of freedom',
        risk: 'residual artifact',
      },
      {
        method: '24P + aCompCor',
        page: 'preprocessing/nuisance-regression',
        use: 'motion parameters plus noise components, low-motion data',
        strengths: 'reduced distance dependence; good in low motion',
        risk: 'fails in high motion',
      },
      {
        method: 'ICA-AROMA + WM/CSF',
        page: 'preprocessing/ica-denoising',
        use: 'removing motion-related ICA components',
        strengths: 'small to moderate residual motion–connectivity relation',
        risk: 'misclassified components',
      },
      {
        method: '+ GSR',
        page: 'preprocessing/global-signal',
        use: 'adding the global signal to a strategy',
        strengths: 'small residual motion–connectivity relation; 1 to 4 extra regressors',
        risk: 'removes global neural signal',
      },
      {
        method: '+ censoring',
        page: 'preprocessing/censoring',
        use: 'dropping high-motion volumes on top of a strategy',
        strengths: 'smallest motion–connectivity relation and distance dependence',
        risk: 'unequal data per participant',
      },
    ],
  },
  {
    id: 'analysis/compare-hrf',
    bottomLine:
      'The canonical HRF is the most powerful when the shape is right; with derivatives use a combined amplitude or an F test; use FIR only when the response shape is the question.',
    table: {
      methods: ['Canonical', '+ temporal derivative', '+ both derivatives', 'FIR'],
      rows: [
        { criterion: 'Columns per condition', cells: ['1', '2', '3', '10–15'] },
        { criterion: 'Shape assumption', cells: ['fixed', 'small latency shifts', 'small latency and width changes', 'none'] },
        { criterion: 'Power, canonical response', cells: ['highest', 'slightly lower (F test lower still)', 'lower', 'lowest'] },
        {
          criterion: 'Amplitude with a shifted response',
          cells: ['biased down', 'biased down (β only) or less biased (combined)', 'less biased', 'unbiased in expectation per bin'],
        },
        {
          criterion: 'Latency estimate',
          cells: ['none', 'from β ratio, small shifts', 'small shifts and widths', 'yes, at the bin resolution'],
        },
        {
          criterion: 'Group-level summary',
          cells: ['β', 'β or combined amplitude', 'combined amplitude or F', 'a window average or peak (biased)'],
        },
        {
          criterion: 'Typical use',
          cells: ['detection in standard designs', 'uncertain latency', 'uncertain latency and duration', 'response shape is the question'],
        },
      ],
    },
    entries: [
      {
        method: 'Canonical',
        page: 'analysis/hrf-modeling',
        use: 'detection in standard designs',
        strengths: 'highest power; one column; β goes straight to the group',
        risk: 'amplitude biased down when the response is shifted; no latency estimate',
      },
      {
        method: '+ temporal derivative',
        page: 'analysis/hrf-modeling',
        use: 'uncertain latency',
        strengths: 'absorbs small latency shifts; latency from the β ratio',
        risk: 'canonical β alone stays biased down',
      },
      {
        method: '+ both derivatives',
        page: 'analysis/hrf-modeling',
        use: 'uncertain latency and duration',
        strengths: 'absorbs small latency and width changes; less biased amplitude',
        risk: 'lower power; group summary needs a combined amplitude or F',
      },
      {
        method: 'FIR',
        page: 'analysis/hrf-modeling',
        use: 'response shape is the question',
        strengths: 'no shape assumption; latency at the bin resolution',
        risk: 'lowest power; 10–15 columns; peak summaries biased',
      },
    ],
  },
  {
    id: 'analysis/compare-single-trial',
    bottomLine:
      'LSS for rapid designs with small trial-to-trial variability, LSA when that variability is large, ridge-regularized LSA (GLMsingle) in between; keep runs separate in later analyses.',
    table: {
      methods: ['LSA', 'LSS', 'LSS by condition', 'LSA + ridge (GLMsingle)'],
      rows: [
        {
          criterion: 'Models',
          cells: [
            'One GLM, one regressor per trial',
            'One GLM per trial: the trial + all others',
            'One GLM per trial: the trial + others of each condition',
            'One GLM, ridge penalty on trial betas',
          ],
        },
        { criterion: 'Bias', cells: ['Unbiased', 'Toward the mean of the other trials', 'Toward the condition means', 'Toward zero'] },
        { criterion: 'Variance in rapid designs', cells: ['High', 'Low', 'Low', 'Intermediate'] },
        {
          criterion: 'Neighbouring estimates',
          cells: ['Anticorrelated', 'Positively correlated', 'Positively correlated', 'Anticorrelated, less so'],
        },
        {
          criterion: 'Best when',
          cells: [
            'Slow designs; large true variability',
            'Rapid designs; small true variability',
            'Rapid designs, MVPA with few conditions',
            'Condition-rich designs; any SOA',
          ],
        },
        {
          criterion: 'Cost',
          cells: ['One fit', 'One fit per trial', 'One fit per trial', 'One fit per λ (plus HRF and noise steps in GLMsingle)'],
        },
      ],
    },
    entries: [
      {
        method: 'LSA',
        page: 'analysis/single-trial',
        use: 'Slow designs; large true variability',
        strengths: 'unbiased; one fit',
        risk: 'high variance in rapid designs; neighbouring estimates anticorrelated',
      },
      {
        method: 'LSS',
        page: 'analysis/single-trial',
        use: 'Rapid designs; small true variability',
        strengths: 'low variance in rapid designs',
        risk: 'biased toward the mean of the other trials; neighbours positively correlated',
      },
      {
        method: 'LSS by condition',
        page: 'analysis/single-trial',
        use: 'Rapid designs, MVPA with few conditions',
        strengths: 'low variance in rapid designs',
        risk: 'biased toward the condition means; neighbours positively correlated',
      },
      {
        method: 'LSA + ridge (GLMsingle)',
        page: 'analysis/single-trial',
        use: 'Condition-rich designs; any SOA',
        strengths: 'intermediate variance; neighbours less anticorrelated',
        risk: 'biased toward zero; one fit per λ',
      },
    ],
  },
  {
    id: 'analysis/compare-classifiers',
    bottomLine:
      'Cross-validation matters more than the classifier: linear classifiers or the correlation classifier usually do best, and trials of one run must never be split between training and test sets.',
    table: {
      methods: ['Correlation', 'Gaussian naive Bayes', 'Shrinkage LDA', 'Linear SVM', 'RBF SVM', 'k-NN'],
      rows: [
        {
          criterion: 'Boundary',
          cells: ['Linear (on normalized patterns)', 'Quadratic, voxels independent', 'Linear', 'Linear', 'Nonlinear', 'Nonlinear, local'],
        },
        {
          criterion: 'Uses noise correlations',
          cells: ['Partly (removes the pattern mean)', 'No', 'Yes', 'Implicitly', 'Implicitly', 'No'],
        },
        { criterion: 'Sees mean-level differences', cells: ['No', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'] },
        { criterion: 'Hyperparameters', cells: ['None', 'None', 'Shrinkage (automatic)', 'C', 'C, γ', 'k'] },
        {
          criterion: 'Interpretability',
          cells: ['Class-mean patterns', 'Per-voxel statistics', 'Weights (with care)', 'Weights (with care)', 'Hard', 'Hard'],
        },
        { criterion: 'Speed', cells: ['Fastest', 'Fast', 'Fast', 'Fast', 'Moderate', 'Fast'] },
      ],
    },
    entries: [
      {
        method: 'Correlation',
        page: 'analysis/decoding',
        use: 'a parameter-free baseline on normalized patterns',
        strengths: 'no hyperparameters; fastest; class-mean patterns',
        risk: 'blind to mean-level differences',
      },
      {
        method: 'Gaussian naive Bayes',
        page: 'analysis/decoding',
        use: 'decoding with voxels treated as independent',
        strengths: 'no hyperparameters; per-voxel statistics',
        risk: 'ignores noise correlations across voxels',
      },
      {
        method: 'Shrinkage LDA',
        page: 'analysis/decoding',
        use: 'linear decoding with automatic regularization',
        strengths: 'uses noise correlations; shrinkage set automatically; fast',
        risk: 'weights interpretable only with care',
      },
      {
        method: 'Linear SVM',
        page: 'analysis/decoding',
        use: 'standard linear decoding',
        strengths: 'linear boundary; fast; one hyperparameter (C)',
        risk: 'weights interpretable only with care',
      },
      {
        method: 'RBF SVM',
        page: 'analysis/decoding',
        use: 'nonlinear boundaries',
        strengths: 'nonlinear boundary',
        risk: 'rarely helps and can overfit; hard to interpret; C and γ to tune',
      },
      {
        method: 'k-NN',
        page: 'analysis/decoding',
        use: 'local, nonlinear decoding',
        strengths: 'fast; one hyperparameter (k)',
        risk: 'usually the weakest; ignores noise correlations; hard to interpret',
      },
    ],
  },
  {
    id: 'connectivity/compare-parcellations',
    bottomLine:
      'Pick a parcellation for the question, compare atlases at the same number of parcels, and check that conclusions survive a second atlas.',
    table: {
      methods: [
        'Anatomical atlas (AAL, Harvard–Oxford)',
        'Group functional atlas (Schaefer, Gordon)',
        'Multimodal atlas (HCP-MMP1)',
        'Coordinate spheres (Power, Seitzman)',
        'Data-driven on your own group',
        'Individual parcels',
      ],
      rows: [
        {
          criterion: 'Homogeneity of parcels',
          cells: [
            'low',
            'moderate to high',
            'high (on the surface)',
            'high near the centres; gaps between spheres',
            'high in the fitting data',
            'highest in that person',
          ],
        },
        { criterion: 'Comparable across studies', cells: ['yes', 'yes', 'yes', 'yes', 'no', 'no'] },
        { criterion: 'Comparable across people', cells: ['yes', 'yes', 'yes', 'yes', 'yes', 'no (nodes differ)'] },
        { criterion: 'Whole-brain coverage', cells: ['yes', 'cortex; add subcortex', 'cortex; add subcortex', 'partial', 'yes', 'yes'] },
        {
          criterion: 'Data needed',
          cells: ['none', 'none', 'none (surface data preferable)', 'none', 'an independent sample', 'a lot per person'],
        },
        {
          criterion: 'Main risk',
          cells: [
            'mixed signals in large regions',
            'misfit in individuals and atypical brains',
            'volume resampling blurs areas',
            'ignores most of the brain',
            'circularity if fitted on the test data',
            'not comparable, unreliable with little data',
          ],
        },
      ],
    },
    entries: [
      {
        method: 'Anatomical atlas (AAL, Harvard–Oxford)',
        page: 'connectivity/parcellations',
        use: 'regions defined by anatomy',
        strengths: 'comparable across studies and people; whole-brain coverage; no data needed',
        risk: 'mixed signals in large regions',
      },
      {
        method: 'Group functional atlas (Schaefer, Gordon)',
        page: 'connectivity/parcellations',
        use: 'standard functional nodes',
        strengths: 'moderate to high homogeneity; comparable; no data needed',
        risk: 'misfit in individuals and atypical brains',
      },
      {
        method: 'Multimodal atlas (HCP-MMP1)',
        page: 'connectivity/parcellations',
        use: 'cortical areas, best used on the surface',
        strengths: 'high homogeneity (on the surface); comparable',
        risk: 'volume resampling blurs areas',
      },
      {
        method: 'Coordinate spheres (Power, Seitzman)',
        page: 'connectivity/parcellations',
        use: 'nodes around published coordinates',
        strengths: 'high homogeneity near the centres; comparable',
        risk: 'ignores most of the brain',
      },
      {
        method: 'Data-driven on your own group',
        page: 'connectivity/parcellations',
        use: 'parcels fitted to an independent sample',
        strengths: 'high homogeneity in the fitting data; whole brain',
        risk: 'circularity if fitted on the test data',
      },
      {
        method: 'Individual parcels',
        page: 'connectivity/parcellations',
        use: 'person-specific nodes',
        strengths: 'highest homogeneity in that person',
        risk: 'not comparable, unreliable with little data',
      },
    ],
  },
  {
    id: 'connectivity/compare-fc-estimators',
    bottomLine:
      'Pearson correlation for description, Ledoit–Wolf partial correlation or the graphical lasso for direct links, tangent space for comparing and predicting across people.',
    table: {
      methods: ['Pearson correlation', 'Partial (sample)', 'Partial (Ledoit–Wolf)', 'Graphical lasso', 'Tangent space'],
      rows: [
        {
          criterion: 'What an edge means',
          cells: [
            'any shared fluctuation',
            'association given all other regions',
            'same, shrunk towards zero',
            'same, weak ones set to zero',
            "deviation from the group's covariance",
          ],
        },
        { criterion: 'Indirect links', cells: ['included', 'mostly removed', 'mostly removed', 'removed', '–'] },
        { criterion: 'Volumes needed', cells: ['few', 'many more than regions', 'any', 'any', 'any (uses Ledoit–Wolf)'] },
        {
          criterion: 'Split-half reliability here',
          cells: ['highest', 'lowest', 'intermediate', 'not tested on real data', 'intermediate'],
        },
        {
          criterion: 'Tuning',
          cells: ['none', 'none', 'none (shrinkage estimated)', 'λ, by cross-validation', 'reference matrix, fitted on training data'],
        },
        {
          criterion: 'Best for',
          cells: [
            'description, seeds, comparison with the literature',
            'many volumes, few regions',
            'direct links with modest data',
            'sparse graphs',
            'group comparisons, prediction',
          ],
        },
        {
          criterion: 'Main risk',
          cells: [
            'reading correlations as direct links',
            'noise, undefined with few volumes',
            'bias towards zero',
            'missing weak links',
            'interpreting edges as connectivity',
          ],
        },
      ],
    },
    entries: [
      {
        method: 'Pearson correlation',
        page: 'connectivity/fc-estimators',
        use: 'description, seeds, comparison with the literature',
        strengths: 'highest split-half reliability; no tuning; few volumes needed',
        risk: 'reading correlations as direct links',
      },
      {
        method: 'Partial (sample)',
        page: 'connectivity/fc-estimators',
        use: 'many volumes, few regions',
        strengths: 'mostly removes indirect links; no tuning',
        risk: 'noise, undefined with few volumes',
      },
      {
        method: 'Partial (Ledoit–Wolf)',
        page: 'connectivity/fc-estimators',
        use: 'direct links with modest data',
        strengths: 'mostly removes indirect links; any number of volumes; shrinkage estimated',
        risk: 'bias towards zero',
      },
      {
        method: 'Graphical lasso',
        page: 'connectivity/fc-estimators',
        use: 'sparse graphs',
        strengths: 'removes indirect links; any number of volumes',
        risk: 'missing weak links',
      },
      {
        method: 'Tangent space',
        page: 'connectivity/fc-estimators',
        use: 'group comparisons, prediction',
        strengths: 'intermediate reliability; any number of volumes',
        risk: 'interpreting edges as connectivity',
      },
    ],
  },
  {
    id: 'connectivity/compare-task-connectivity',
    bottomLine:
      'Generalized PPI is the most powerful in block designs, beta series gains with many trials, PPI needs deconvolution in event-related designs: simulate your own design before choosing.',
    table: {
      methods: [
        'Standard PPI',
        'Generalized PPI',
        'PPI without deconvolution',
        'Beta series (LSS / LSA)',
        'Residual correlation by condition',
      ],
      rows: [
        {
          criterion: 'Signal used',
          cells: [
            'seed × task, neural level',
            'seed × each condition, neural level',
            'seed BOLD × convolved task',
            'single-trial amplitudes',
            'task-free residuals in each condition',
          ],
        },
        {
          criterion: 'Best design',
          cells: [
            'blocks, two conditions',
            'blocks and events, any number of conditions',
            'blocks only',
            'events with many trials',
            'long blocks',
          ],
        },
        { criterion: 'Sees background coupling', cells: ['yes', 'yes', 'yes', 'no', 'yes'] },
        { criterion: 'Sees trial-evoked coupling', cells: ['yes', 'yes', 'yes', 'yes', 'no (removed with the task)'] },
        {
          criterion: 'Sensitive to HRF mismatch',
          cells: ['yes (deconvolution, products)', 'yes', 'yes', 'less (scales the betas)', 'yes (task residuals)'],
        },
        {
          criterion: 'Main risk',
          cells: [
            'unmodelled task variance',
            'few trials per condition',
            'wrong regressor in fast designs',
            'too few trials; dependent estimates',
            'autocorrelated volumes, wrong df',
          ],
        },
      ],
    },
    entries: [
      {
        method: 'Standard PPI',
        page: 'connectivity/ppi',
        use: 'blocks, two conditions',
        strengths: 'sees background and trial-evoked coupling',
        risk: 'unmodelled task variance',
      },
      {
        method: 'Generalized PPI',
        page: 'connectivity/ppi',
        use: 'blocks and events, any number of conditions',
        strengths: 'sees background and trial-evoked coupling; fits better than the standard form',
        risk: 'few trials per condition',
      },
      {
        method: 'PPI without deconvolution',
        page: 'connectivity/ppi',
        use: 'blocks only',
        strengths: 'sees background and trial-evoked coupling',
        risk: 'wrong regressor in fast designs',
      },
      {
        method: 'Beta series (LSS / LSA)',
        page: 'connectivity/beta-series',
        use: 'events with many trials',
        strengths: 'less sensitive to HRF mismatch; sees trial-evoked coupling',
        risk: 'too few trials; dependent estimates',
      },
      {
        method: 'Residual correlation by condition',
        page: null,
        use: 'long blocks',
        strengths: 'sees background coupling apart from evoked responses',
        risk: 'autocorrelated volumes, wrong df',
      },
    ],
  },
  {
    id: 'statistics/compare-corrections',
    bottomLine:
      'Choose the correction before seeing the data, for the claim you want to make; an uncorrected p < .001 is not a correction.',
    table: {
      methods: ['Uncorrected p < .001', 'Bonferroni', 'FDR (q < .05)', 'Permutation max-t', 'Cluster extent', 'TFCE'],
      rows: [
        {
          criterion: 'Controls',
          cells: [
            'nothing across the map',
            'family-wise error (FWE)',
            'expected share of false discoveries',
            'FWE',
            'FWE, for clusters',
            "FWE, for vertices' TFCE scores",
          ],
        },
        {
          criterion: 'What a significant result means',
          cells: [
            'this vertex passed a threshold',
            'this vertex is active',
            'most of the marked vertices are active',
            'this vertex is active',
            'at least one vertex in this cluster is active',
            'this vertex, given its support, is unlikely under the null',
          ],
        },
        {
          criterion: 'Uses spatial smoothness',
          cells: ['no', 'no (conservative when smooth)', 'no', 'yes, through the permutation null', 'yes', 'yes'],
        },
        {
          criterion: 'Free choices',
          cells: [
            'the threshold',
            'none',
            'q',
            'number of permutations',
            'cluster-forming threshold, connectivity',
            'E, H, connectivity (defaults exist)',
          ],
        },
        {
          criterion: 'Assumptions',
          cells: [
            '–',
            'none beyond valid p values',
            'positive dependence',
            'exchangeability under the null',
            'exchangeability (permutation) or a smooth Gaussian field (parametric)',
            'exchangeability',
          ],
        },
        {
          criterion: 'Sensitivity here',
          cells: ['high, but not controlled', 'lowest', 'high', 'low', 'highest at CDT .01, intermediate at .001', 'high'],
        },
        {
          criterion: 'Main risk',
          cells: [
            'false positives',
            'missed effects',
            'reading q as the chance of any error',
            'missed effects',
            'claiming the peak or a region inside a large cluster',
            'reading the shape of the TFCE map as the extent of the effect',
          ],
        },
      ],
    },
    entries: [
      {
        method: 'Uncorrected p < .001',
        page: 'statistics/multiple-comparisons',
        use: 'not a correction: controls nothing across the map',
        strengths: 'high sensitivity',
        risk: 'false positives',
      },
      {
        method: 'Bonferroni',
        page: 'statistics/voxelwise-fwe',
        use: 'claims about single vertices (FWE)',
        strengths: 'no free choices; no assumptions beyond valid p values',
        risk: 'missed effects',
      },
      {
        method: 'FDR (q < .05)',
        page: 'statistics/fdr',
        use: 'claims that most marked vertices are active',
        strengths: 'high sensitivity',
        risk: 'reading q as the chance of any error',
      },
      {
        method: 'Permutation max-t',
        page: 'statistics/permutation',
        use: 'claims about single vertices (FWE)',
        strengths: 'uses smoothness through the permutation null; needs only exchangeability',
        risk: 'missed effects',
      },
      {
        method: 'Cluster extent',
        page: 'statistics/cluster-inference',
        use: 'claims that a cluster contains activity (FWE)',
        strengths: 'highest sensitivity (at a cluster-forming threshold of .01)',
        risk: 'claiming the peak or a region inside a large cluster',
      },
      {
        method: 'TFCE',
        page: 'statistics/tfce',
        use: 'claims about vertices, with support from neighbours',
        strengths: 'high sensitivity; defaults exist for its parameters',
        risk: 'reading the shape of the TFCE map as the extent of the effect',
      },
    ],
  },
];
