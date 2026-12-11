/**
 * Toolbox comparison data for /reference/toolboxes/. `TOOLS` describes each package; `STEPS` says, for each
 * analysis step the site covers, which module of each main package does it and which page explains the step.
 * Module names are the packages' own; capabilities change between releases, so the page presents them "at the
 * time of writing".
 */

export type ToolId = 'nilearn' | 'spm' | 'fsl' | 'afni' | 'freesurfer' | 'fmriprep';

export interface Tool {
  id: ToolId;
  name: string;
  language: string;
  licence: string;
  platform: string;
  /** What the package is mainly for. */
  scope: string;
  strengths: string;
  typical: string;
  /** Reference key in src/data/references.ts. */
  ref: string;
}

export const TOOLS: Tool[] = [
  {
    id: 'nilearn',
    name: 'Nilearn',
    language: 'Python',
    licence: 'BSD',
    platform: 'Any (pip)',
    scope: 'GLM (first and second level), connectivity, decoding, permutation tests, plotting; no preprocessing',
    strengths: 'scriptable, integrates with scikit-learn and pandas; reads fMRIPrep outputs and confounds directly',
    typical: 'analysis of fMRIPrep outputs; machine learning; figures',
    ref: 'abraham2014',
  },
  {
    id: 'spm',
    name: 'SPM',
    language: 'MATLAB (standalone version available)',
    licence: 'GPL',
    platform: 'Any with MATLAB, or the standalone build',
    scope: 'preprocessing, GLM with ReML, random field theory inference, DCM',
    strengths: 'batch system, long-standing reference implementation of the GLM and random field theory; DCM',
    typical: 'task fMRI from preprocessing to group maps; effective connectivity',
    ref: 'ashburner2012',
  },
  {
    id: 'fsl',
    name: 'FSL',
    language: 'C++ and shell (with GUIs)',
    licence: 'FSL licence (free for non-commercial use)',
    platform: 'Linux, macOS',
    scope: 'preprocessing, GLM (FEAT/FILM), Bayesian group models (FLAME), ICA (MELODIC), permutation (randomise)',
    strengths: 'complete GUI pipeline (FEAT); ICA and dual regression; permutation and TFCE',
    typical: 'task and resting-state studies; ICA-based analyses',
    ref: 'jenkinson2012',
  },
  {
    id: 'afni',
    name: 'AFNI',
    language: 'C, shell and Python scripts',
    licence: 'Open source (mostly GPL)',
    platform: 'Linux, macOS',
    scope: 'preprocessing, GLM with ARMA noise (3dREMLfit), group models (3dMEMA, 3dttest++), clustering, SUMA surfaces',
    strengths: 'fine-grained command-line control; afni_proc.py pipelines with detailed QC; serial-correlation modelling',
    typical: 'task and resting-state studies driven by scripts',
    ref: 'cox1996',
  },
  {
    id: 'freesurfer',
    name: 'FreeSurfer',
    language: 'C/C++ and shell',
    licence: 'FreeSurfer licence (free)',
    platform: 'Linux, macOS',
    scope: 'cortical surface reconstruction, surface registration (fsaverage), anatomical atlases; FS-FAST for fMRI',
    strengths: 'reference surface pipeline; boundary-based registration; cortical parcellations',
    typical: 'surfaces and anatomy, usually run inside fMRIPrep',
    ref: 'fischl2012',
  },
  {
    id: 'fmriprep',
    name: 'fMRIPrep',
    language: 'Python (Nipype), in a container',
    licence: 'Apache 2.0',
    platform: 'Docker or Apptainer/Singularity',
    scope: 'preprocessing only: anatomical and functional workflows, confounds file, HTML report',
    strengths: 'standardized, adaptive to the BIDS dataset; one-step resampling; reports for QC',
    typical: 'first stage of most new analyses, before Nilearn, FSL, SPM or AFNI',
    ref: 'esteban2019',
  },
];

export type StageId = 'preprocessing' | 'task' | 'connectivity' | 'group' | 'reporting';
export const STAGES: { id: StageId; label: string }[] = [
  { id: 'preprocessing', label: 'Preprocessing' },
  { id: 'task', label: 'Task analysis' },
  { id: 'connectivity', label: 'Connectivity' },
  { id: 'group', label: 'Group inference' },
  { id: 'reporting', label: 'Reporting' },
];

export interface Step {
  stage: StageId;
  step: string;
  /** Topic ids ("section/slug") of the pages that explain the step; the first is the main one. */
  pages: string[];
  /** Module or command of each main package that does the step; absent when the package does not. */
  tools: Partial<Record<ToolId, string>>;
  /** Specialized tools the site's pages mention for this step. */
  others?: string;
}

export const STEPS: Step[] = [
  {
    stage: 'preprocessing',
    step: 'Slice-timing correction',
    pages: ['preprocessing/slice-timing'],
    tools: { spm: 'Slice Timing', fsl: 'slicetimer', afni: '3dTshift', fmriprep: 'yes (AFNI 3dTshift)' },
  },
  {
    stage: 'preprocessing',
    step: 'Head-motion correction',
    pages: ['preprocessing/motion-correction'],
    tools: { spm: 'Realign', fsl: 'MCFLIRT', afni: '3dvolreg', fmriprep: 'yes (FSL MCFLIRT)' },
  },
  {
    stage: 'preprocessing',
    step: 'Distortion correction',
    pages: ['preprocessing/distortion-correction', 'design-acquisition/field-maps'],
    tools: { spm: 'FieldMap toolbox', fsl: 'topup, FUGUE', afni: '3dQwarp (reversed phase encoding)', fmriprep: 'yes (SDCFlows)' },
  },
  {
    stage: 'preprocessing',
    step: 'Functional-to-anatomical registration',
    pages: ['preprocessing/coregistration'],
    tools: { spm: 'Coregister', fsl: 'FLIRT (BBR)', afni: 'align_epi_anat.py', freesurfer: 'bbregister', fmriprep: 'yes (boundary-based)' },
  },
  {
    stage: 'preprocessing',
    step: 'Spatial normalization',
    pages: ['preprocessing/normalization'],
    tools: { spm: 'Normalise, DARTEL', fsl: 'FNIRT', afni: '3dQwarp, @SSwarper', fmriprep: 'yes (ANTs SyN)' },
    others: 'ANTs',
  },
  {
    stage: 'preprocessing',
    step: 'Surface reconstruction and surface data',
    pages: ['preprocessing/surface-processing', 'design-acquisition/structural-scans'],
    tools: { nilearn: 'surface plotting and models', afni: 'SUMA', freesurfer: 'recon-all', fmriprep: 'yes (FreeSurfer)' },
    others: 'Connectome Workbench (CIFTI)',
  },
  {
    stage: 'preprocessing',
    step: 'Spatial smoothing',
    pages: ['preprocessing/smoothing'],
    tools: { nilearn: 'smooth_img', spm: 'Smooth', fsl: 'SUSAN, fslmaths', afni: '3dBlurToFWHM', freesurfer: 'mri_surf2surf --fwhm' },
  },
  {
    stage: 'preprocessing',
    step: 'Temporal filtering',
    pages: ['preprocessing/temporal-filtering'],
    tools: {
      nilearn: 'clean_img; cosine drifts in the GLM',
      spm: 'high-pass filter in the GLM',
      fsl: 'FEAT high-pass',
      afni: '3dTproject',
    },
  },
  {
    stage: 'preprocessing',
    step: 'ICA-based denoising',
    pages: ['preprocessing/ica-denoising'],
    tools: { fsl: 'MELODIC, FIX' },
    others: 'ICA-AROMA; tedana for multi-echo data',
  },
  {
    stage: 'preprocessing',
    step: 'Confound regression and censoring',
    pages: ['preprocessing/nuisance-regression', 'preprocessing/censoring'],
    tools: { nilearn: 'load_confounds, clean_img', afni: '3dTproject', fmriprep: 'confounds file only (no regression)' },
    others: 'XCP-D',
  },
  {
    stage: 'preprocessing',
    step: 'Quality control',
    pages: ['preprocessing/quality-control'],
    tools: { afni: 'afni_proc.py QC report', fmriprep: 'HTML report' },
    others: 'MRIQC',
  },
  {
    stage: 'task',
    step: 'First-level GLM',
    pages: ['analysis/glm-intro', 'analysis/design-matrix', 'analysis/contrasts'],
    tools: { nilearn: 'FirstLevelModel', spm: 'fMRI model specification', fsl: 'FEAT (FILM)', afni: '3dDeconvolve', freesurfer: 'FS-FAST' },
  },
  {
    stage: 'task',
    step: 'Serial correlations (prewhitening)',
    pages: ['analysis/autocorrelation'],
    tools: { nilearn: 'AR(1)', spm: 'AR(1) with ReML', fsl: 'FILM', afni: '3dREMLfit (ARMA(1,1))' },
  },
  {
    stage: 'task',
    step: 'Single-trial estimates',
    pages: ['analysis/single-trial', 'connectivity/beta-series'],
    tools: { nilearn: 'FirstLevelModel, one model per trial (LSS)' },
  },
  {
    stage: 'task',
    step: 'Decoding and searchlight',
    pages: ['analysis/decoding', 'analysis/searchlight', 'analysis/cross-validation'],
    tools: { nilearn: 'Decoder, SearchLight' },
    others: 'scikit-learn',
  },
  {
    stage: 'task',
    step: 'Representational similarity analysis',
    pages: ['analysis/rsa'],
    tools: {},
    others: 'rsatoolbox',
  },
  {
    stage: 'task',
    step: 'Naturalistic data and functional alignment',
    pages: ['analysis/naturalistic', 'analysis/functional-alignment'],
    tools: {},
    others: 'BrainIAK',
  },
  {
    stage: 'connectivity',
    step: 'Seed and region connectivity',
    pages: ['connectivity/seed-based', 'connectivity/fc-estimators'],
    tools: { nilearn: 'maskers, ConnectivityMeasure' },
  },
  {
    stage: 'connectivity',
    step: 'Group ICA and dual regression',
    pages: ['connectivity/ica-networks'],
    tools: { nilearn: 'CanICA, DictLearning', fsl: 'MELODIC, dual_regression' },
    others: 'GIFT',
  },
  {
    stage: 'connectivity',
    step: 'Parcellations and atlases',
    pages: ['connectivity/parcellations', 'reporting/coordinates-labels'],
    tools: { nilearn: 'datasets.fetch_atlas_*', freesurfer: 'aparc parcellations' },
  },
  {
    stage: 'connectivity',
    step: 'Psychophysiological interactions',
    pages: ['connectivity/ppi'],
    tools: { nilearn: 'build the interaction regressor', spm: 'PPI', fsl: 'FEAT with a PPI regressor' },
  },
  {
    stage: 'connectivity',
    step: 'Effective connectivity (DCM)',
    pages: ['connectivity/effective-connectivity', 'connectivity/dcm'],
    tools: { spm: 'DCM' },
  },
  {
    stage: 'connectivity',
    step: 'Graph measures',
    pages: ['connectivity/graph-theory'],
    tools: {},
    others: 'networkx, Brain Connectivity Toolbox',
  },
  {
    stage: 'group',
    step: 'Group-level GLM and mixed effects',
    pages: ['statistics/group-glm', 'statistics/mixed-effects'],
    tools: { nilearn: 'SecondLevelModel', spm: 'second-level models (ReML)', fsl: 'FLAME', afni: '3dttest++, 3dMEMA' },
  },
  {
    stage: 'group',
    step: 'Permutation tests and TFCE',
    pages: ['statistics/permutation', 'statistics/tfce'],
    tools: { nilearn: 'non_parametric_inference', fsl: 'randomise' },
    others: 'PALM',
  },
  {
    stage: 'group',
    step: 'Cluster-extent and random field theory inference',
    pages: ['statistics/cluster-inference', 'statistics/voxelwise-fwe'],
    tools: {
      nilearn: 'threshold_stats_img, cluster_level_inference',
      spm: 'random field theory (built in)',
      fsl: 'cluster',
      afni: '3dClustSim',
    },
  },
  {
    stage: 'group',
    step: 'False discovery rate',
    pages: ['statistics/fdr'],
    tools: { nilearn: 'threshold_stats_img (fdr)', spm: 'FDR thresholds' },
  },
  {
    stage: 'reporting',
    step: 'Visualization',
    pages: ['reporting/visualization'],
    tools: { nilearn: 'plotting', spm: 'results viewer', fsl: 'FSLeyes', afni: 'AFNI viewer, SUMA', freesurfer: 'Freeview' },
    others: 'Connectome Workbench',
  },
  {
    stage: 'reporting',
    step: 'Meta-analysis',
    pages: ['reporting/meta-analysis'],
    tools: {},
    others: 'NiMARE, GingerALE',
  },
  {
    stage: 'reporting',
    step: 'Data organization and sharing',
    pages: ['design-acquisition/formats-bids', 'reporting/open-science'],
    tools: { fmriprep: 'requires BIDS input' },
    others: 'BIDS validator, OpenNeuro, NeuroVault',
  },
];
