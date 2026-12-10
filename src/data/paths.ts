/** Learning paths: curated sequences of topic ids ("section/slug"). */
export interface LearningPath {
  id: string;
  title: string;
  description: string;
  topics: string[];
}

export const learningPaths: LearningPath[] = [
  {
    id: 'refresher',
    title: 'fMRI refresher',
    description: 'The foundations in one sitting: how images are made, what BOLD measures and how the hemodynamic response behaves.',
    topics: ['foundations/mr-physics', 'foundations/kspace-epi', 'foundations/bold-signal', 'foundations/neurovascular-coupling', 'foundations/hrf', 'foundations/linearity', 'foundations/what-fmri-sees'],
  },
  {
    id: 'first-task',
    title: 'My first task fMRI study',
    description: 'From design to group statistics for a classic task experiment.',
    topics: ['design-acquisition/design-types', 'design-acquisition/design-efficiency', 'design-acquisition/epi-parameters', 'preprocessing/fmriprep', 'preprocessing/motion-correction', 'preprocessing/smoothing', 'analysis/glm-intro', 'analysis/design-matrix', 'analysis/hrf-modeling', 'analysis/contrasts', 'statistics/group-glm', 'statistics/cluster-inference'],
  },
  {
    id: 'resting-state',
    title: 'Resting state & connectivity',
    description: 'Denoising for connectivity, the main connectivity estimators, and the confounds that matter most.',
    topics: ['connectivity/resting-state', 'preprocessing/nuisance-regression', 'preprocessing/censoring', 'preprocessing/global-signal', 'preprocessing/compare-denoising', 'connectivity/motion-connectivity', 'connectivity/parcellations', 'connectivity/fc-estimators', 'connectivity/graph-theory', 'connectivity/predictive-modelling'],
  },
  {
    id: 'multivariate',
    title: 'Patterns & representations',
    description: 'Single-trial estimates, decoding, RSA and encoding models, and how to validate them.',
    topics: ['analysis/single-trial', 'analysis/decoding', 'analysis/cross-validation', 'analysis/searchlight', 'analysis/rsa', 'analysis/encoding-models', 'statistics/circularity'],
  },
  {
    id: 'choosing',
    title: 'Choosing methods',
    description: 'All comparison pages, in pipeline order.',
    topics: ['design-acquisition/compare-designs', 'design-acquisition/compare-protocols', 'preprocessing/compare-spaces', 'preprocessing/compare-smoothing', 'preprocessing/compare-denoising', 'analysis/compare-hrf', 'analysis/compare-single-trial', 'analysis/compare-classifiers', 'connectivity/compare-parcellations', 'connectivity/compare-fc-estimators', 'connectivity/compare-task-connectivity', 'statistics/compare-corrections'],
  },
  {
    id: 'reviewing',
    title: 'Reviewing an fMRI paper',
    description: 'What to check, what is often missing, and what good reporting looks like.',
    topics: ['preprocessing/pipeline-order', 'statistics/multiple-comparisons', 'statistics/cluster-inference', 'statistics/circularity', 'statistics/multiverse', 'reporting/reverse-inference', 'reporting/reporting-guidelines', 'reference/pitfalls'],
  },
];
