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
    definition:
      'Blood-oxygen-level-dependent signal: the change in T2*-weighted MR signal caused by changes in the local concentration of deoxyhemoglobin, an indirect marker of neural activity.',
    see: 'foundations/bold-signal',
  },
  hrf: {
    term: 'Hemodynamic response function (HRF)',
    definition:
      'The BOLD response to a brief event: it peaks about 4–6 s after the event, is often followed by an undershoot, and returns to baseline after 15–20 s.',
    see: 'foundations/hrf',
  },
  tr: {
    term: 'Repetition time (TR)',
    definition: 'The time between successive acquisitions of the same slice; in fMRI, usually the time to acquire one whole-brain volume.',
    see: 'design-acquisition/epi-parameters',
  },
  te: {
    term: 'Echo time (TE)',
    definition:
      'The time between excitation and signal readout. It sets the sensitivity to BOLD (T2*) contrast, which is greatest when TE is close to the tissue T2*.',
    see: 'design-acquisition/epi-parameters',
  },
  epi: {
    term: 'Echo-planar imaging (EPI)',
    definition:
      'A fast acquisition that reads a whole slice after a single excitation. It makes fMRI possible, at the cost of geometric distortion and signal dropout near air–tissue boundaries.',
    see: 'foundations/kspace-epi',
  },
  voxel: {
    term: 'Voxel',
    definition: 'A volume element: the 3D equivalent of a pixel, typically 2–3 mm on a side in fMRI.',
  },
  tsnr: {
    term: 'Temporal SNR (tSNR)',
    definition: "The mean of a voxel's time series divided by its standard deviation over time: a simple measure of data quality.",
    see: 'preprocessing/quality-control',
  },
  fd: {
    term: 'Framewise displacement (FD)',
    definition: 'A scalar summary of head motion from one volume to the next, computed from the six realignment parameters.',
    see: 'preprocessing/motion-correction',
  },
  glm: {
    term: 'General linear model (GLM)',
    definition:
      "A linear regression of each voxel's time series on a set of predicted responses (the design matrix), giving one beta estimate per regressor.",
    see: 'analysis/glm-intro',
  },
  contrast: {
    term: 'Contrast',
    definition: 'A weighted combination of GLM betas that expresses a hypothesis, such as condition A > condition B.',
    see: 'analysis/contrasts',
  },
  mni: {
    term: 'MNI space',
    definition:
      'A standard coordinate space defined by templates from the Montreal Neurological Institute, used to compare and report results across participants and studies.',
    see: 'preprocessing/normalization',
  },
  fwe: {
    term: 'Family-wise error rate (FWE)',
    definition: 'The probability of at least one false positive anywhere in the set of tests, such as all voxels in the brain.',
    see: 'statistics/multiple-comparisons',
  },
  t1: {
    term: 'T1 (longitudinal relaxation)',
    definition:
      'The time constant with which magnetization recovers along the main field after excitation. It differs between tissues and sets contrast in anatomical (T1-weighted) images.',
    see: 'foundations/mr-physics',
  },
  t2: {
    term: 'T2 (transverse relaxation)',
    definition:
      'The time constant with which the signal fades after excitation because spins lose phase coherence through interactions between them.',
    see: 'foundations/mr-physics',
  },
  t2star: {
    term: 'T2*',
    definition:
      'The effective decay time of the signal, shorter than T2 because local magnetic field inhomogeneities, including those from deoxyhemoglobin, add dephasing. fMRI uses T2*-weighted images.',
    see: 'foundations/mr-physics',
  },
  larmor: {
    term: 'Larmor frequency',
    definition:
      'The frequency at which hydrogen nuclei precess in a magnetic field, proportional to the field strength (about 128 MHz at 3 T).',
    see: 'foundations/mr-physics',
  },
  'flip-angle': {
    term: 'Flip angle',
    definition:
      'How far the radio-frequency pulse tips the magnetization away from the main field. In fast fMRI it is usually set below 90° to balance signal against short TR.',
    see: 'design-acquisition/epi-parameters',
  },
  kspace: {
    term: 'k-space',
    definition: 'The spatial-frequency representation in which MR data are acquired; the image is obtained from it by a Fourier transform.',
    see: 'foundations/kspace-epi',
  },
  susceptibility: {
    term: 'Magnetic susceptibility artifact',
    definition:
      'Distortion and signal loss near air–tissue boundaries (sinuses, ear canals), where differences in magnetic susceptibility make the field inhomogeneous.',
    see: 'preprocessing/distortion-correction',
  },
  dropout: {
    term: 'Signal dropout',
    definition:
      'Loss of signal in regions with strong field inhomogeneity, such as orbitofrontal and inferior temporal cortex, caused by dephasing within a voxel.',
    see: 'design-acquisition/epi-parameters',
  },
  deoxyhemoglobin: {
    term: 'Deoxyhemoglobin',
    definition:
      'Hemoglobin without bound oxygen. It is paramagnetic and shortens T2*, so a local drop in its concentration raises the BOLD signal.',
    see: 'foundations/bold-signal',
  },
  'neurovascular-coupling': {
    term: 'Neurovascular coupling',
    definition:
      'The chain of signals by which neural activity increases local blood flow. It links the BOLD signal to neural activity and varies across regions, ages, diseases and drugs.',
    see: 'foundations/neurovascular-coupling',
  },
  cbf: {
    term: 'Cerebral blood flow (CBF)',
    definition:
      'The rate of blood delivery to tissue. Its increase during activity outstrips the increase in oxygen use, which is why deoxyhemoglobin falls and the BOLD signal rises.',
    see: 'foundations/bold-signal',
  },
  'initial-dip': {
    term: 'Initial dip',
    definition:
      'A small, inconsistently observed decrease of the BOLD signal in the first second or two after neural activity, before the main rise.',
    see: 'foundations/neurovascular-coupling',
  },
  undershoot: {
    term: 'Post-stimulus undershoot',
    definition: 'The dip below baseline that often follows the main BOLD response and can last tens of seconds.',
    see: 'foundations/hrf',
  },
  lti: {
    term: 'Linear time-invariant (LTI) system',
    definition:
      'The assumption that BOLD responses scale with neural input and add up across events. It holds approximately for events a few seconds apart and breaks down for very brief or closely spaced events.',
    see: 'foundations/linearity',
  },
  'balloon-model': {
    term: 'Balloon model',
    definition:
      'A biophysical model of how blood flow, blood volume and deoxyhemoglobin change after neural activity and produce the BOLD signal.',
    see: 'foundations/neurovascular-coupling',
  },
  lfp: {
    term: 'Local field potential (LFP)',
    definition:
      'The summed extracellular electrical activity of a population of neurons, dominated by synaptic currents. BOLD tracks it somewhat better than spiking output.',
    see: 'foundations/neurovascular-coupling',
  },
  'draining-vein': {
    term: 'Draining-vein effect',
    definition:
      'BOLD signal changes in larger veins downstream of the active tissue, which displace and blur the apparent location of activity.',
    see: 'foundations/what-fmri-sees',
  },
  'block-design': {
    term: 'Block design',
    definition:
      'A design in which conditions alternate in blocks of many seconds. It gives high detection power but little information about the response shape.',
    see: 'design-acquisition/design-types',
  },
  'event-related': {
    term: 'Event-related design',
    definition: 'A design in which brief trials are presented individually, allowing responses to be sorted and modelled trial by trial.',
    see: 'design-acquisition/design-types',
  },
  'mixed-design': {
    term: 'Mixed design',
    definition: 'A design combining blocks and events to separate sustained (block) from transient (trial) responses.',
    see: 'design-acquisition/design-types',
  },
  efficiency: {
    term: 'Design efficiency',
    definition: 'How precisely a design estimates a given contrast, computed from the design matrix alone, before any data are collected.',
    see: 'design-acquisition/design-efficiency',
  },
  jitter: {
    term: 'Jitter',
    definition:
      'Variation in the interval between trials. In rapid designs it makes responses to overlapping trials, and to each condition versus baseline, estimable.',
    see: 'design-acquisition/design-efficiency',
  },
  isi: {
    term: 'Inter-stimulus interval (ISI) and SOA',
    definition:
      'The gap between the end of one stimulus and the start of the next (ISI), or between successive onsets (stimulus-onset asynchrony, SOA).',
    see: 'design-acquisition/design-efficiency',
  },
  'null-event': {
    term: 'Null event',
    definition: 'A trial slot with no stimulus, inserted to sample baseline and to jitter the intervals between real trials.',
    see: 'design-acquisition/design-efficiency',
  },
  baseline: {
    term: 'Baseline',
    definition: 'The reference condition against which responses are measured. Its choice determines what a contrast actually isolates.',
    see: 'design-acquisition/baselines-confounds',
  },
  subtraction: {
    term: 'Cognitive subtraction',
    definition:
      'The logic of comparing two conditions assumed to differ in one process only, so that their difference reflects that process (pure insertion).',
    see: 'design-acquisition/baselines-confounds',
  },
  localizer: {
    term: 'Functional localizer',
    definition:
      'A separate, independent scan or contrast used to define regions of interest in each participant, such as face-selective cortex.',
    see: 'design-acquisition/localizers',
  },
  multiband: {
    term: 'Multiband (simultaneous multi-slice)',
    definition:
      'An acceleration that excites several slices at once and separates them using coil sensitivities, shortening the TR by the multiband factor.',
    see: 'design-acquisition/acceleration',
  },
  'grappa-sense': {
    term: 'In-plane acceleration (GRAPPA, SENSE)',
    definition:
      'Acceleration that skips phase-encoding lines and recovers them from coil sensitivities. It shortens the readout, reducing distortion and minimum TE, at a cost in SNR.',
    see: 'design-acquisition/acceleration',
  },
  'g-factor': {
    term: 'g-factor',
    definition:
      'The noise amplification caused by unfolding accelerated images; it depends on coil geometry and the acceleration factor and varies across the image.',
    see: 'design-acquisition/acceleration',
  },
  'multi-echo': {
    term: 'Multi-echo EPI',
    definition:
      'An acquisition that records several echoes after each excitation. Combining them improves sensitivity, and their TE dependence separates BOLD from non-BOLD signal.',
    see: 'design-acquisition/multi-echo',
  },
  'me-ica': {
    term: 'ME-ICA (tedana)',
    definition:
      'Multi-echo ICA: denoising that classifies ICA components as BOLD-like or not according to how their amplitude changes with echo time.',
    see: 'design-acquisition/multi-echo',
  },
  'field-map': {
    term: 'Field map',
    definition: 'A measurement of the static magnetic field inhomogeneity, used to correct the geometric distortion of EPI images.',
    see: 'design-acquisition/field-maps',
  },
  'phase-encoding': {
    term: 'Phase-encoding direction',
    definition:
      'The direction along which EPI is most sensitive to field inhomogeneity, so distortion stretches or compresses the image along it. Reversed-direction scans allow distortion correction.',
    see: 'design-acquisition/field-maps',
  },
  t1w: {
    term: 'T1-weighted image',
    definition:
      'A high-resolution anatomical scan with good grey–white contrast, used for registration, normalization and surface reconstruction.',
    see: 'design-acquisition/structural-scans',
  },
  sbref: {
    term: 'Single-band reference (SBRef)',
    definition: 'A single-band image acquired with multiband runs; its better contrast helps registration.',
    see: 'design-acquisition/structural-scans',
  },
  physio: {
    term: 'Physiological recordings',
    definition: 'Cardiac (pulse) and respiratory traces recorded during scanning, used to model physiological noise.',
    see: 'design-acquisition/physio-recording',
  },
  'ultra-high-field': {
    term: 'Ultra-high field (7 T)',
    definition:
      'Scanners at 7 T or above, which increase BOLD sensitivity and allow sub-millimetre resolution, with more distortion and B1 inhomogeneity.',
    see: 'design-acquisition/high-field',
  },
  laminar: {
    term: 'Laminar (layer) fMRI',
    definition:
      'High-resolution fMRI that resolves responses across cortical depth, typically at 7 T, where draining veins bias signals toward the surface.',
    see: 'design-acquisition/high-field',
  },
  dicom: {
    term: 'DICOM',
    definition: 'The standard format in which scanners export images, one file per slice or volume with extensive metadata.',
    see: 'design-acquisition/formats-bids',
  },
  nifti: {
    term: 'NIfTI',
    definition: 'The standard file format for neuroimaging volumes, storing the image array with its orientation (affine) and voxel size.',
    see: 'design-acquisition/formats-bids',
  },
  bids: {
    term: 'Brain Imaging Data Structure (BIDS)',
    definition:
      'A community standard for naming and organizing neuroimaging data and metadata, which lets tools such as fMRIPrep run without configuration.',
    see: 'design-acquisition/formats-bids',
  },
  affine: {
    term: 'Affine transform',
    definition:
      'A linear mapping (translation, rotation, scaling, shearing) between voxel indices and world coordinates, or between two images.',
    see: 'preprocessing/coregistration',
  },
  qc: {
    term: 'Quality control (QC)',
    definition: 'Systematic inspection of raw and processed data (images, motion, tSNR, carpet plots) to detect problems before analysis.',
    see: 'preprocessing/quality-control',
  },
  'carpet-plot': {
    term: 'Carpet plot',
    definition:
      "An image of all voxels' time series stacked as rows, which makes global artifacts such as motion bursts visible as vertical bands.",
    see: 'preprocessing/quality-control',
  },
  dvars: {
    term: 'DVARS',
    definition:
      'The root-mean-square change in signal across the brain from one volume to the next; spikes mark volumes corrupted by motion or other artifacts.',
    see: 'preprocessing/quality-control',
  },
  'slice-timing': {
    term: 'Slice-timing correction',
    definition:
      "Interpolation of each slice's time series to a common reference time, compensating for slices being acquired at different moments within a TR.",
    see: 'preprocessing/slice-timing',
  },
  realignment: {
    term: 'Realignment (motion correction)',
    definition:
      'Rigid-body registration of every volume to a reference, which yields six motion parameters (three translations, three rotations).',
    see: 'preprocessing/motion-correction',
  },
  'motion-parameters': {
    term: 'Motion parameters',
    definition:
      'The six rigid-body translations and rotations estimated by realignment, used as nuisance regressors and to compute framewise displacement.',
    see: 'preprocessing/motion-correction',
  },
  'spin-history': {
    term: 'Spin-history effect',
    definition:
      'Signal changes after motion because tissue moves into slices with a different excitation history; realignment cannot undo it.',
    see: 'preprocessing/noise-sources',
  },
  'distortion-correction': {
    term: 'Susceptibility distortion correction (SDC)',
    definition: 'Unwarping of EPI images using a field map or reversed phase-encoding scans so that they match the anatomy.',
    see: 'preprocessing/distortion-correction',
  },
  coregistration: {
    term: 'Coregistration',
    definition:
      "Alignment of the functional images to the participant's own anatomical scan, usually rigid-body with a cost function such as boundary-based registration.",
    see: 'preprocessing/coregistration',
  },
  bbr: {
    term: 'Boundary-based registration (BBR)',
    definition:
      'A coregistration cost function that aligns the grey–white boundary of the functional image to the surface derived from the anatomical scan.',
    see: 'preprocessing/coregistration',
  },
  normalization: {
    term: 'Spatial normalization',
    definition: 'Warping each brain to a standard template (such as MNI) so that voxels correspond across participants.',
    see: 'preprocessing/normalization',
  },
  'nonlinear-registration': {
    term: 'Nonlinear registration',
    definition:
      'Registration with a spatially varying deformation field, used to match individual anatomy to a template more closely than an affine transform.',
    see: 'preprocessing/normalization',
  },
  talairach: {
    term: 'Talairach space',
    definition:
      'An older standard space based on one post-mortem brain. Its coordinates differ from MNI coordinates and must be converted before comparison.',
    see: 'reporting/coordinates-labels',
  },
  fsaverage: {
    term: 'fsaverage',
    definition: "FreeSurfer's average cortical surface template; its meshes (fsaverage4, 5, 6, 7) differ in vertex density.",
    see: 'preprocessing/surface-processing',
  },
  'surface-based': {
    term: 'Surface-based analysis',
    definition: 'Analysis on a mesh of the cortical sheet, which respects the folding of cortex when smoothing and aligning participants.',
    see: 'preprocessing/surface-processing',
  },
  cifti: {
    term: 'CIFTI / grayordinates',
    definition:
      'A file format combining cortical surface vertices and subcortical voxels in one data matrix, as used by the Human Connectome Project.',
    see: 'preprocessing/surface-processing',
  },
  smoothing: {
    term: 'Spatial smoothing',
    definition:
      'Blurring each volume with a Gaussian kernel to increase SNR, reduce anatomical mismatch across participants and meet assumptions of random field theory.',
    see: 'preprocessing/smoothing',
  },
  fwhm: {
    term: 'Full width at half maximum (FWHM)',
    definition:
      'The width of a Gaussian kernel where it falls to half its peak; used to specify smoothing kernels and the smoothness of data.',
    see: 'preprocessing/smoothing',
  },
  'high-pass': {
    term: 'High-pass filter',
    definition: 'Removal of fluctuations slower than a cutoff period, usually with cosine regressors, to remove scanner drift.',
    see: 'preprocessing/temporal-filtering',
  },
  drift: {
    term: 'Scanner drift',
    definition: 'Slow signal changes caused by the scanner and physiology, which add power at low frequencies.',
    see: 'preprocessing/temporal-filtering',
  },
  retroicor: {
    term: 'RETROICOR',
    definition: 'Physiological noise correction that models the signal as a function of the cardiac and respiratory phase at each volume.',
    see: 'preprocessing/physio-correction',
  },
  rvt: {
    term: 'Respiration volume per time (RVT)',
    definition: 'A measure of breathing depth and rate whose slow changes alter blood CO2 and the BOLD signal; modelled as a regressor.',
    see: 'preprocessing/physio-correction',
  },
  'nuisance-regression': {
    term: 'Nuisance regression',
    definition:
      'Removing signals unrelated to the question (motion parameters, white matter, CSF, physiological traces) by regressing them out of each voxel.',
    see: 'preprocessing/nuisance-regression',
  },
  acompcor: {
    term: 'aCompCor',
    definition: 'Anatomical CompCor: principal components of the signal in white matter and CSF, used as nuisance regressors.',
    see: 'preprocessing/nuisance-regression',
  },
  'ica-aroma': {
    term: 'ICA-AROMA',
    definition:
      'Automatic removal of motion artifacts: an ICA-based method that classifies components as motion with a small set of spatial and temporal features.',
    see: 'preprocessing/ica-denoising',
  },
  fix: {
    term: 'FIX',
    definition:
      'An ICA-based classifier trained on hand-labelled components to separate signal from noise, used by the Human Connectome Project.',
    see: 'preprocessing/ica-denoising',
  },
  censoring: {
    term: 'Censoring (scrubbing)',
    definition: 'Removing volumes contaminated by motion from the analysis, either by deleting them or by one spike regressor per volume.',
    see: 'preprocessing/censoring',
  },
  'spike-regressor': {
    term: 'Spike regressor',
    definition: "A regressor that is one at a single volume and zero elsewhere, which removes that volume's influence on the fit.",
    see: 'preprocessing/censoring',
  },
  gsr: {
    term: 'Global signal regression (GSR)',
    definition:
      'Regressing the whole-brain average signal out of every voxel. It removes widespread artifact but also shifts correlations downward and can introduce anticorrelations.',
    see: 'preprocessing/global-signal',
  },
  fmriprep: {
    term: 'fMRIPrep',
    definition:
      'A standardized, robust preprocessing pipeline for BIDS data that produces preprocessed images, confounds and visual reports.',
    see: 'preprocessing/fmriprep',
  },
  'confounds-file': {
    term: 'Confounds file',
    definition:
      'A table of candidate nuisance regressors per volume (motion, FD, DVARS, CompCor, global signal and more) written by fMRIPrep.',
    see: 'preprocessing/fmriprep',
  },
  'design-matrix': {
    term: 'Design matrix',
    definition: 'The matrix whose columns are the predicted responses and nuisance regressors entered into the GLM; one row per scan.',
    see: 'analysis/design-matrix',
  },
  regressor: {
    term: 'Regressor',
    definition: 'One column of the design matrix: for example the convolved response to one condition, a motion parameter or a drift term.',
    see: 'analysis/design-matrix',
  },
  beta: {
    term: 'Beta (parameter estimate)',
    definition:
      "The weight a GLM assigns to one regressor at one voxel: the estimated size of that regressor's contribution to the signal.",
    see: 'analysis/glm-intro',
  },
  convolution: {
    term: 'Convolution',
    definition: 'The operation that turns a stimulus time course into a predicted BOLD response by summing shifted copies of the HRF.',
    see: 'analysis/design-matrix',
  },
  'canonical-hrf': {
    term: 'Canonical HRF',
    definition:
      'A fixed standard shape for the hemodynamic response, typically a difference of two gamma functions, used to build regressors.',
    see: 'analysis/hrf-modeling',
  },
  'temporal-derivative': {
    term: 'Temporal and dispersion derivatives',
    definition: 'Extra regressors that let the model absorb small shifts in latency and width of the response around the canonical HRF.',
    see: 'analysis/hrf-modeling',
  },
  fir: {
    term: 'Finite impulse response (FIR) model',
    definition: 'A model with one regressor per time bin after each event, which estimates the response shape without assuming one.',
    see: 'analysis/hrf-modeling',
  },
  't-statistic': {
    term: 't statistic',
    definition:
      'A contrast estimate divided by its standard error; large absolute values indicate effects unlikely under the null hypothesis.',
    see: 'analysis/contrasts',
  },
  'f-test': {
    term: 'F test',
    definition:
      'A test of several contrasts at once (for example any difference among conditions, or any HRF basis function), giving one statistic per voxel.',
    see: 'analysis/contrasts',
  },
  'parametric-modulation': {
    term: 'Parametric modulation',
    definition: 'A regressor whose event amplitudes vary with a trial-by-trial variable, testing whether the response scales with it.',
    see: 'analysis/parametric-modulation',
  },
  'model-based': {
    term: 'Model-based fMRI',
    definition:
      'Using variables computed by a computational model (such as prediction errors) as parametric regressors to find where the brain tracks them.',
    see: 'analysis/model-based',
  },
  prewhitening: {
    term: 'Prewhitening',
    definition:
      'Filtering data and design to remove temporal autocorrelation of the noise before estimation, so that standard errors are valid.',
    see: 'analysis/autocorrelation',
  },
  autocorrelation: {
    term: 'Temporal autocorrelation',
    definition: 'The similarity of noise at nearby time points; ignoring it makes standard errors too small and t values too large.',
    see: 'analysis/autocorrelation',
  },
  ar1: {
    term: 'AR(1) model',
    definition: 'A first-order autoregressive noise model, in which each noise value depends on the previous one plus independent noise.',
    see: 'analysis/autocorrelation',
  },
  lss: {
    term: 'Least squares separate (LSS)',
    definition: 'A single-trial estimator that fits one model per trial, with that trial as one regressor and all other trials as another.',
    see: 'analysis/single-trial',
  },
  lsa: {
    term: 'Least squares all (LSA)',
    definition: 'A single-trial estimator with one regressor per trial in a single model; unstable when trials are close together.',
    see: 'analysis/single-trial',
  },
  roi: {
    term: 'Region of interest (ROI)',
    definition: 'A set of voxels chosen in advance, anatomically or functionally, whose signal is averaged or analysed together.',
    see: 'analysis/roi-analysis',
  },
  psc: {
    term: 'Percent signal change',
    definition:
      "A response expressed as a percentage of the voxel's mean signal, which makes effect sizes comparable across voxels and studies.",
    see: 'analysis/roi-analysis',
  },
  'repetition-suppression': {
    term: 'Repetition suppression (adaptation)',
    definition: 'The reduced response to a repeated stimulus, used to infer which stimulus properties a region treats as the same.',
    see: 'analysis/adaptation',
  },
  mvpa: {
    term: 'Multivariate pattern analysis (MVPA)',
    definition: 'Analysis of the pattern of activity across many voxels together, rather than each voxel on its own.',
    see: 'analysis/decoding',
  },
  decoding: {
    term: 'Decoding',
    definition:
      'Predicting the experimental condition (or a stimulus feature) from patterns of brain activity, usually with a classifier and cross-validation.',
    see: 'analysis/decoding',
  },
  classifier: {
    term: 'Classifier',
    definition: 'An algorithm that learns to assign patterns to classes, such as a linear support vector machine or logistic regression.',
    see: 'analysis/compare-classifiers',
  },
  'cross-validation': {
    term: 'Cross-validation',
    definition: 'Repeatedly training on part of the data and testing on held-out data, to estimate how well a model generalizes.',
    see: 'analysis/cross-validation',
  },
  leakage: {
    term: 'Data leakage',
    definition:
      'Information from the test data influencing training (for example through feature selection or normalization on all data), which inflates accuracy.',
    see: 'analysis/cross-validation',
  },
  searchlight: {
    term: 'Searchlight',
    definition: 'Decoding repeated in a small sphere around every voxel, giving a map of where local patterns carry information.',
    see: 'analysis/searchlight',
  },
  rsa: {
    term: 'Representational similarity analysis (RSA)',
    definition:
      'Comparing the geometry of brain patterns, summarized as dissimilarities between conditions, with model or behavioural dissimilarities.',
    see: 'analysis/rsa',
  },
  rdm: {
    term: 'Representational dissimilarity matrix (RDM)',
    definition: 'A matrix of the dissimilarities between activity patterns for every pair of conditions.',
    see: 'analysis/rsa',
  },
  'encoding-model': {
    term: 'Encoding model',
    definition:
      "A model that predicts each voxel's response from stimulus features, evaluated by its prediction accuracy on held-out data.",
    see: 'analysis/encoding-models',
  },
  isc: {
    term: 'Intersubject correlation (ISC)',
    definition:
      "The correlation of a region's time course between participants exposed to the same stimulus, which isolates stimulus-driven activity.",
    see: 'analysis/naturalistic',
  },
  naturalistic: {
    term: 'Naturalistic paradigm',
    definition:
      'An experiment with continuous, real-world stimuli such as films or stories, analysed without a conventional trial structure.',
    see: 'analysis/naturalistic',
  },
  hyperalignment: {
    term: 'Functional alignment (hyperalignment)',
    definition: 'Aligning participants by their functional responses rather than anatomy, mapping each into a shared response space.',
    see: 'analysis/functional-alignment',
  },
  'resting-state': {
    term: 'Resting-state fMRI',
    definition: 'Scans acquired without a task, whose spontaneous fluctuations are correlated within large-scale networks.',
    see: 'connectivity/resting-state',
  },
  fc: {
    term: 'Functional connectivity',
    definition:
      'Statistical dependence (usually correlation) between the time series of different regions, without implying a causal direction.',
    see: 'connectivity/fc-estimators',
  },
  'effective-connectivity': {
    term: 'Effective connectivity',
    definition: 'The directed influence one region exerts on another, inferred with a model such as DCM.',
    see: 'connectivity/effective-connectivity',
  },
  'seed-based': {
    term: 'Seed-based correlation',
    definition: 'Correlating the time series of a seed region with every voxel to map the regions that fluctuate with it.',
    see: 'connectivity/seed-based',
  },
  'fisher-z': {
    term: 'Fisher z transform',
    definition:
      'The transform z = atanh(r) that makes correlation coefficients approximately normally distributed, used before averaging or testing them.',
    see: 'connectivity/seed-based',
  },
  dmn: {
    term: 'Default mode network',
    definition:
      'A network including posterior cingulate, medial prefrontal and lateral parietal cortex whose spontaneous activity is strongly correlated at rest and which tends to be anticorrelated with task-positive regions.',
    see: 'connectivity/seed-based',
  },
  alff: {
    term: 'ALFF and fALFF',
    definition:
      "Amplitude of low-frequency fluctuations (about 0.01–0.08 Hz) of a voxel's signal, and its fraction of the whole spectrum (fALFF).",
    see: 'connectivity/local-measures',
  },
  reho: {
    term: 'Regional homogeneity (ReHo)',
    definition: "Kendall's concordance between a voxel's time series and those of its neighbours.",
    see: 'connectivity/local-measures',
  },
  'group-ica': {
    term: 'Group ICA',
    definition:
      'Independent component analysis across participants, which decomposes the data into spatially independent networks and their time courses.',
    see: 'connectivity/ica-networks',
  },
  'dual-regression': {
    term: 'Dual regression',
    definition: 'Back-projecting group ICA maps onto each participant to obtain participant-specific network maps and time courses.',
    see: 'connectivity/ica-networks',
  },
  parcellation: {
    term: 'Parcellation',
    definition: 'A division of the brain into regions (parcels), from anatomy or function, used to reduce data to region time series.',
    see: 'connectivity/parcellations',
  },
  connectome: {
    term: 'Connectome',
    definition: 'The matrix of connectivity values between all pairs of regions for one participant.',
    see: 'connectivity/fc-estimators',
  },
  'partial-correlation': {
    term: 'Partial correlation',
    definition: 'The correlation between two regions after removing what both share with all other regions; closer to direct connections.',
    see: 'connectivity/fc-estimators',
  },
  shrinkage: {
    term: 'Shrinkage (Ledoit–Wolf)',
    definition: 'Pulling a noisy covariance estimate toward a simpler target to make it well conditioned when time points are few.',
    see: 'connectivity/fc-estimators',
  },
  'tangent-space': {
    term: 'Tangent-space parametrization',
    definition:
      "Expressing each participant's covariance relative to a group reference on the manifold of covariance matrices, which improves comparisons across participants.",
    see: 'connectivity/fc-estimators',
  },
  'sliding-window': {
    term: 'Sliding-window correlation',
    definition:
      'Correlations computed in successive short windows to track time-varying connectivity; noisy and sensitive to window length.',
    see: 'connectivity/dynamic-fc',
  },
  gradient: {
    term: 'Connectivity gradient',
    definition:
      'A low-dimensional axis along which connectivity patterns change smoothly, such as the principal gradient from sensory to default regions.',
    see: 'connectivity/gradients',
  },
  ppi: {
    term: 'Psychophysiological interaction (PPI)',
    definition:
      'A regression testing whether the coupling between a seed and other regions changes with the task, via a seed × task interaction term.',
    see: 'connectivity/ppi',
  },
  'beta-series': {
    term: 'Beta-series correlation',
    definition:
      'Correlating single-trial estimates across trials between regions, separately per condition, to measure task-related connectivity.',
    see: 'connectivity/beta-series',
  },
  dcm: {
    term: 'Dynamic causal modelling (DCM)',
    definition:
      'A biophysical model of how regions influence each other, fitted to fMRI data and compared across alternative network models.',
    see: 'connectivity/effective-connectivity',
  },
  granger: {
    term: 'Granger causality',
    definition:
      "The extent to which one time series improves prediction of another's future; in fMRI it is confounded by regional differences in hemodynamics.",
    see: 'connectivity/effective-connectivity',
  },
  'graph-theory': {
    term: 'Graph theory',
    definition:
      'Describing a connectome as nodes and edges and summarizing it with measures such as degree, clustering, path length and modularity.',
    see: 'connectivity/graph-theory',
  },
  modularity: {
    term: 'Modularity',
    definition:
      'A graph measure of how well a network divides into communities with dense connections within and sparse connections between them.',
    see: 'connectivity/graph-theory',
  },
  cpm: {
    term: 'Connectome-based predictive modelling',
    definition:
      'Predicting a trait from connectivity edges in held-out participants, with edge selection done inside the cross-validation.',
    see: 'connectivity/predictive-modelling',
  },
  'summary-statistics': {
    term: 'Summary-statistics approach',
    definition: "Two-stage group analysis: estimate each participant's contrast, then test those estimates across participants.",
    see: 'statistics/group-glm',
  },
  'random-effects': {
    term: 'Random effects',
    definition:
      'A group analysis that treats participants as a sample from a population, so inference generalizes beyond the people scanned.',
    see: 'statistics/group-glm',
  },
  'fixed-effects': {
    term: 'Fixed effects',
    definition: 'An analysis that pools data as if the participants were the whole population; valid only for the people scanned.',
    see: 'statistics/mixed-effects',
  },
  'mixed-effects': {
    term: 'Mixed-effects model',
    definition:
      'A group model that accounts for both within-participant (measurement) and between-participant variance, weighting participants accordingly.',
    see: 'statistics/mixed-effects',
  },
  covariate: {
    term: 'Covariate',
    definition: 'An additional variable in the group model, such as age or head motion, either of interest or to be controlled for.',
    see: 'statistics/covariates',
  },
  centering: {
    term: 'Mean centering',
    definition:
      'Subtracting the mean from a covariate so that the intercept is the group mean at the average covariate value; slopes are unchanged.',
    see: 'statistics/covariates',
  },
  vif: {
    term: 'Variance inflation factor (VIF)',
    definition: "How much collinearity with other regressors inflates the variance of a coefficient's estimate.",
    see: 'statistics/covariates',
  },
  'effect-size': {
    term: 'Effect size',
    definition: "The magnitude of an effect independent of sample size, such as Cohen's d or a correlation.",
    see: 'statistics/power-sample-size',
  },
  'cohens-d': {
    term: "Cohen's d",
    definition: 'A standardized mean difference: the difference (or the mean) divided by the standard deviation across participants.',
    see: 'statistics/power-sample-size',
  },
  power: {
    term: 'Statistical power',
    definition:
      'The probability that a test detects an effect of a given size; it grows with sample size and effect size and falls with stricter thresholds.',
    see: 'statistics/power-sample-size',
  },
  'winners-curse': {
    term: "Winner's curse",
    definition: 'The inflation of effect sizes among results selected for passing a threshold, strongest in small samples.',
    see: 'statistics/power-sample-size',
  },
  icc: {
    term: 'Intraclass correlation (ICC)',
    definition:
      'A reliability measure: the share of variance between participants that is stable across repeated measurements rather than noise.',
    see: 'statistics/reliability',
  },
  'bayes-factor': {
    term: 'Bayes factor',
    definition: 'The ratio of how well two hypotheses predict the data; unlike a p value it can quantify evidence for the null.',
    see: 'statistics/bayesian',
  },
  'multiple-comparisons': {
    term: 'Multiple comparisons problem',
    definition:
      'Testing thousands of voxels at once makes some false positives near-certain unless the threshold accounts for the number of tests.',
    see: 'statistics/multiple-comparisons',
  },
  bonferroni: {
    term: 'Bonferroni correction',
    definition:
      'Dividing the significance level by the number of tests. It controls the family-wise error rate but is conservative when tests are correlated.',
    see: 'statistics/voxelwise-fwe',
  },
  rft: {
    term: 'Random field theory (RFT)',
    definition:
      'A mathematical theory of smooth random fields that gives family-wise error thresholds from the smoothness and search volume.',
    see: 'statistics/voxelwise-fwe',
  },
  resel: {
    term: 'Resel',
    definition:
      'A resolution element: a volume the size of the smoothness (FWHM) of the data, used by random field theory to count effectively independent units.',
    see: 'statistics/voxelwise-fwe',
  },
  'euler-characteristic': {
    term: 'Euler characteristic',
    definition:
      'A topological count of blobs minus holes in a thresholded field; its expected value at high thresholds approximates the family-wise error rate.',
    see: 'statistics/voxelwise-fwe',
  },
  'cluster-inference': {
    term: 'Cluster-extent inference',
    definition:
      'Declaring clusters of suprathreshold voxels significant when they are larger than chance would produce; significance applies to the cluster as a whole.',
    see: 'statistics/cluster-inference',
  },
  cdt: {
    term: 'Cluster-defining threshold (CDT)',
    definition:
      'The voxel-level threshold used to form clusters before testing their extent. Liberal thresholds inflate false positives with parametric methods.',
    see: 'statistics/cluster-inference',
  },
  tfce: {
    term: 'Threshold-free cluster enhancement (TFCE)',
    definition:
      'A score summing, over all thresholds, the cluster extent supporting each voxel, which avoids choosing a CDT; tested by permutation.',
    see: 'statistics/tfce',
  },
  'permutation-test': {
    term: 'Permutation test',
    definition:
      'Inference by recomputing the statistic after shuffling labels or flipping signs, which builds the null distribution from the data themselves.',
    see: 'statistics/permutation',
  },
  'sign-flipping': {
    term: 'Sign flipping',
    definition:
      "The permutation scheme for one-sample tests: each participant's map is multiplied by +1 or −1 at random, valid when maps are symmetric under the null.",
    see: 'statistics/permutation',
  },
  'max-statistic': {
    term: 'Maximum statistic',
    definition: 'The largest statistic across the whole map in each permutation; its distribution gives a family-wise error threshold.',
    see: 'statistics/permutation',
  },
  exchangeability: {
    term: 'Exchangeability',
    definition:
      'The assumption that observations can be swapped without changing their joint distribution under the null hypothesis; it justifies permutation tests.',
    see: 'statistics/permutation',
  },
  fdr: {
    term: 'False discovery rate (FDR)',
    definition:
      'The expected proportion of false positives among the tests declared significant, controlled for example by the Benjamini–Hochberg procedure.',
    see: 'statistics/fdr',
  },
  'benjamini-hochberg': {
    term: 'Benjamini–Hochberg procedure',
    definition: 'Sorting p values and finding the largest one below the line q·k/m; it and all smaller p values are declared significant.',
    see: 'statistics/fdr',
  },
  svc: {
    term: 'Small-volume correction (SVC)',
    definition: 'Correcting for multiple comparisons within a region chosen in advance rather than the whole brain.',
    see: 'statistics/small-volume',
  },
  circularity: {
    term: 'Circular analysis (double dipping)',
    definition:
      'Selecting data with a test and then estimating effects from the same data, which inflates effects and can create them from noise.',
    see: 'statistics/circularity',
  },
  multiverse: {
    term: 'Multiverse analysis',
    definition: 'Running all reasonable combinations of analysis choices and reporting how much the result depends on them.',
    see: 'statistics/multiverse',
  },
  'researcher-degrees': {
    term: 'Researcher degrees of freedom',
    definition: 'The many choices in an analysis pipeline which, if made after seeing the data, inflate false positives.',
    see: 'statistics/multiverse',
  },
  'thresholded-map': {
    term: 'Thresholded map',
    definition:
      'A statistical map showing only values above a significance threshold, which hides the size and spread of sub-threshold effects.',
    see: 'reporting/visualization',
  },
  'dual-coding': {
    term: 'Dual coding',
    definition:
      'Displaying a map with colour for effect size and transparency or outlines for significance, so sub-threshold values remain visible.',
    see: 'reporting/visualization',
  },
  'perceptual-colormap': {
    term: 'Perceptually uniform colour map',
    definition: 'A colour map whose lightness changes evenly, such as viridis; rainbow (jet) maps create false boundaries.',
    see: 'reporting/visualization',
  },
  'peak-table': {
    term: 'Peak table',
    definition: 'A table of cluster peaks with coordinates, statistic values, cluster sizes and atlas labels.',
    see: 'reporting/coordinates-labels',
  },
  atlas: {
    term: 'Atlas',
    definition:
      'A labelled map of brain regions (anatomical or functional) used to name locations; different atlases give different labels for the same point.',
    see: 'reporting/coordinates-labels',
  },
  'reverse-inference': {
    term: 'Reverse inference',
    definition: 'Inferring a cognitive process from activation of a region; weak unless the region is selective for that process.',
    see: 'reporting/reverse-inference',
  },
  cobidas: {
    term: 'COBIDAS',
    definition: 'The OHBM Committee on Best Practices in Data Analysis and Sharing recommendations for reporting neuroimaging studies.',
    see: 'reporting/reporting-guidelines',
  },
  preregistration: {
    term: 'Pre-registration',
    definition:
      'Recording hypotheses and the analysis plan before seeing the data, which separates confirmatory from exploratory analyses.',
    see: 'reporting/open-science',
  },
  'registered-report': {
    term: 'Registered report',
    definition: 'A publication format in which the study plan is peer reviewed and accepted before data collection.',
    see: 'reporting/open-science',
  },
  openneuro: {
    term: 'OpenNeuro',
    definition: "A public repository for BIDS-formatted neuroimaging datasets, such as ds000228 used in this site's demos.",
    see: 'reporting/open-science',
  },
  neurovault: {
    term: 'NeuroVault',
    definition: 'A public repository for unthresholded statistical maps, which enables image-based meta-analysis.',
    see: 'reporting/open-science',
  },
  ale: {
    term: 'Activation likelihood estimation (ALE)',
    definition:
      'Coordinate-based meta-analysis that models reported peaks as Gaussian probability blobs and tests where they converge across studies.',
    see: 'reporting/meta-analysis',
  },
  mkda: {
    term: 'Multilevel kernel density analysis (MKDA)',
    definition: 'Coordinate-based meta-analysis counting the proportion of studies that report a peak within a radius of each voxel.',
    see: 'reporting/meta-analysis',
  },
  ibma: {
    term: 'Image-based meta-analysis',
    definition:
      'Meta-analysis that combines full statistical maps across studies, using information below threshold that peak coordinates discard.',
    see: 'reporting/meta-analysis',
  },
};
