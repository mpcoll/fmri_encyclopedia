import type { SectionQuizzes } from '../quiz';

export default {
  censoring: [
    {
      q: 'After censoring at FD 0.2 mm and excluding participants with less than 5 minutes left, QC-FC almost disappears, but 40 % of the children were excluded. What should you check before crediting censoring itself?',
      options: [
        {
          text: 'Whether DVARS was also used, because FD alone cannot detect motion artifacts.',
          why: 'FD is the standard motion measure and DVARS is optional; adding it does not tell you where the improvement came from.',
        },
        {
          text: 'Whether regression alone gives similar QC-FC in the same retained participants.',
          correct: true,
          why: 'Much of the benefit of censoring comes from the minimum-data rule removing high movers; comparing in the same participants separates the two effects, and you should also check whether the excluded children differ on the variables you analyse.',
        },
        {
          text: 'Whether the threshold could be lowered further, since QC-FC keeps improving as the threshold tightens.',
          why: 'Below a point QC-FC stops improving while exclusions keep growing; the threshold should be fixed in advance, not tuned until the result looks clean.',
        },
        {
          text: 'Nothing: low QC-FC after censoring shows the remaining data are free of motion artifact.',
          why: 'Low QC-FC can arise because the high movers were removed, which changes the sample and can bias group comparisons by age or clinical status.',
        },
      ],
    },
    {
      q: 'You delete the censored volumes from a resting-state run and then band-pass filter the remaining time series. What goes wrong?',
      options: [
        {
          text: 'Nothing serious, as long as fewer than half of the volumes in the run were censored.',
          why: 'The problem does not depend on the fraction censored: any gap makes the filter treat distant time points as neighbours.',
        },
        {
          text: 'The filter brings the censored volumes back, because it reconstructs the missing time points.',
          why: 'A filter does not reconstruct deleted volumes; the issue is that the remaining data are no longer regularly sampled.',
        },
        {
          text: 'The filter treats the gaps as continuous and joins segments that were far apart in time.',
          correct: true,
          why: 'Joining distant segments introduces artificial transitions, because filters assume regular sampling; the usual fix is to interpolate censored volumes, filter, and then remove them again before computing connectivity.',
        },
      ],
    },
    {
      q: 'In a task GLM, you add one spike regressor (1 at that volume, 0 elsewhere) for each of 20 high-motion volumes. What is the effect on the other estimates?',
      options: [
        {
          text: 'The spike regressors absorb only the motion part of those volumes, so their task signal is still used.',
          why: 'A spike regressor fits its volume exactly, leaving a zero residual; the volume contributes nothing to the task betas.',
        },
        {
          text: 'The other betas are exactly as if those 20 volumes had been deleted, and 20 degrees of freedom are lost.',
          correct: true,
          why: 'Each spike regressor is equivalent to deleting its volume, and each costs one degree of freedom (n - p - c remain).',
        },
        {
          text: 'The task betas are unchanged but the degrees of freedom are not affected, because spike regressors are not task regressors.',
          why: 'Every column in the design costs a degree of freedom, and removing those volumes generally changes the task estimates.',
        },
      ],
    },
  ],
  'compare-denoising': [
    {
      q: 'Adding global signal regression to your pipeline lowers the number of connections correlated with motion (QC-FC), but the remaining effect becomes more distance dependent. What is the best explanation?',
      options: [
        {
          text: 'GSR adds motion artifact back into the data because the global signal is itself motion.',
          why: 'GSR removes variance rather than adding it; the issue is which part of the artifact it cannot remove.',
        },
        {
          text: 'The increase is a statistical fluke, because distance dependence cannot change if QC-FC falls.',
          why: 'The two benchmarks measure different things and can move in opposite directions, as Ciric and colleagues and Parkes and colleagues found for GSR.',
        },
        {
          text: 'GSR shifts all correlations towards negative values, which by itself creates distance dependence.',
          why: 'The negative shift changes the meaning of correlations, but the distance dependence comes from the spatially patterned artifact that GSR leaves behind.',
        },
        {
          text: 'GSR removes the global part of the artifact but not the spatially patterned part.',
          correct: true,
          why: 'The spatially patterned part inflates correlations between nearby regions; once the global component is gone, what remains is mostly this local, movement-specific artifact, so the residual effect is concentrated in short-distance connections.',
        },
      ],
    },
    {
      q: 'A large benchmark in healthy adults found that 24 motion parameters plus aCompCor brought QC-FC close to chance. You plan a connectivity study of young children. What follows?',
      options: [
        {
          text: 'Use the same pipeline: a published benchmark establishes the best strategy for any sample.',
          why: 'Rankings depend on how much participants move; aCompCor in particular was viable only in low-motion data.',
        },
        {
          text: 'The ranking may not hold in a high-motion sample; check QC-FC in your own data.',
          correct: true,
          why: 'Strategies that work in low-motion adults can fail in children (aCompCor degrades with motion); choose a strategy suited to high motion and fix exclusion criteria in advance, because much of what helps there (censoring with exclusion) changes who is in the sample, so it must be planned and reported.',
        },
        {
          text: 'Use 24 motion parameters alone, because more regressors cost too many degrees of freedom in children.',
          why: 'Motion parameters alone leave strong motion artifacts in connectivity, and the problem is worse in high-motion samples.',
        },
      ],
    },
    {
      q: 'You need continuous time series for a dynamic connectivity analysis and have single-echo data with moderate motion. Which strategy fits best?',
      options: [
        {
          text: 'Censoring at FD 0.2 mm, because it leaves the least residual motion artifact of all strategies.',
          why: 'Censoring removes volumes, which breaks the regular sampling that dynamic and spectral analyses need.',
        },
        {
          text: 'Multi-echo ICA (tedana), because it separates BOLD from non-BOLD components best.',
          why: 'Tedana needs multi-echo data, which this study does not have.',
        },
        {
          text: 'Six motion parameters only, to keep as many degrees of freedom as possible for the analysis.',
          why: 'Motion parameters alone leave strong motion artifact in connectivity.',
        },
        {
          text: 'Regression (24P, WM/CSF, GSR) or ICA-AROMA without censoring, excluding high movers.',
          correct: true,
          why: 'These keep every volume, so the time series stay regularly sampled; high motion is handled by excluding participants, by criteria set in advance, rather than by deleting volumes.',
        },
      ],
    },
  ],
  'compare-smoothing': [
    {
      q: 'Your hypothesis concerns a small, focal effect in the amygdala in a group of 2-3 mm data. Which kernel is the most sensible choice?',
      options: [
        {
          text: '10 mm, because larger kernels always increase sensitivity to any effect.',
          why: 'Larger kernels help large, weak effects but dilute and can erase small ones, and shift their peaks towards larger neighbours.',
        },
        {
          text: '4 mm, because the best kernel is about as wide as the effect itself.',
          correct: true,
          why: 'By the matched filter principle, a small kernel suits a small effect and keeps its peak in place; the cost is lower group overlap, which may need more participants.',
        },
        {
          text: '8 mm, because it is the optimal kernel for any group analysis of this kind.',
          why: 'About 8 mm was optimal for typical effects in one study; it is a compromise for 5-15 mm regions, not the best choice for focal effects.',
        },
      ],
    },
    {
      q: 'Orientation decoding in V1 is just as accurate after 6 mm smoothing as without smoothing. What can you conclude?',
      options: [
        {
          text: 'The orientation information must be carried by coarse-scale maps, since fine patterns would have been erased.',
          why: 'Robustness to smoothing does not settle the scale of the information: fine-scale information can survive smoothing depending on the noise, and decoding has several sources.',
        },
        {
          text: 'Smoothing should be used for all decoding analyses, since it never harms them.',
          why: 'Decoding of voxel-scale patterns can drop quickly with smoothing; the default is no or light smoothing, with smoothing tested as a sensitivity analysis.',
        },
        {
          text: 'The decoding result is invalid, because smoothing should always reduce decoding accuracy.',
          why: 'Decoding is often surprisingly robust to smoothing, so this result is plausible and not a sign of an error.',
        },
        {
          text: 'Decoding is robust here, but this does not reveal the scale of the information.',
          correct: true,
          why: 'Smoothing changes pattern and noise together, so robustness does not show whether decoding relies on fine- or coarse-scale structure.',
        },
      ],
    },
    {
      q: 'With a 10 mm kernel, a group map shows one large cluster whose peak lies between two regions you expected to activate separately. How should you read it?',
      options: [
        {
          text: 'The two regions are functionally one area, since the data show a single cluster.',
          why: 'Large kernels merge neighbouring effects; a single cluster at 10 mm does not show the regions are one.',
        },
        {
          text: 'The kernel has probably merged the two effects, so the peak and extent are misleading.',
          correct: true,
          why: 'Neither the peak location nor the cluster extent reflects the true regions: peaks shift and neighbouring effects merge before sensitivity falls; precise localization needs smaller kernels, and extent should not be read as size.',
        },
        {
          text: 'The peak marks the true source, and the two expected regions were false hypotheses.',
          why: 'A peak between two smoothed effects can lie where neither effect is; with large kernels peaks drift towards larger neighbours.',
        },
      ],
    },
  ],
  'compare-spaces': [
    {
      q: 'In an MNI-space group analysis, an activation known to lie on one bank of a sulcus appears weaker than in single participants and spills onto the opposite bank. Which two causes does surface-based analysis address?',
      options: [
        {
          text: 'Head motion and slice timing, which are corrected only in surface pipelines.',
          why: 'Motion and slice-timing correction are done in the same way before either output space; they are not what differs between volume and surface analyses.',
        },
        {
          text: 'Misaligned folds across participants and 3D smoothing that mixes signal across the sulcus.',
          correct: true,
          why: 'Surface registration aligns the folds on the sphere and surface smoothing spreads signal only along the cortex, so the group peak stays high and on its bank.',
        },
        {
          text: 'The low resolution of the MNI template and the use of a T1w rather than a T2w image.',
          why: 'Template resolution is not the main problem; the loss comes from registration leaving folds misaligned and from volume smoothing.',
        },
      ],
    },
    {
      q: 'You study a patient group whose T1w images are often affected by motion and lesions, and your regions include the thalamus and basal ganglia. Which analysis space fits best?',
      options: [
        {
          text: 'Surface space (fsaverage), because it always localizes better than volume space.',
          why: 'Surface methods depend on accurate surfaces from good T1w images and do not apply to subcortical structures.',
        },
        {
          text: 'Native space without any ROIs, because each participant keeps their own anatomy.',
          why: 'Native space needs regions defined in each participant for group statistics; without them there is no correspondence across people.',
        },
        {
          text: 'A volume template with nonlinear registration, which tolerates poor T1w images.',
          correct: true,
          why: 'Volume processing tolerates poor anatomical images better than surface reconstruction, and subcortical regions have no surface representation.',
        },
      ],
    },
    {
      q: 'Your retinotopic mapping study needs precise areal boundaries in each participant, and you will compare ROI values across people. Which approach is the best fit?',
      options: [
        {
          text: 'Native space with ROIs defined in each participant from independent localizers.',
          correct: true,
          why: 'Native space is the most precise for individual localization; group comparisons then work through ROIs defined in each person.',
        },
        {
          text: 'MNI volume space with an 8 mm kernel, so the areas overlap across participants.',
          why: 'Volume registration and 3D smoothing blur fine cortical topography across sulci, the opposite of what areal mapping needs.',
        },
        {
          text: 'An affine volume registration, which aligns sulci across participants as well as surface registration.',
          why: 'Affine registration leaves folds misaligned and can put a group peak on the wrong bank of a sulcus.',
        },
      ],
    },
  ],
  coregistration: [
    {
      q: "Why does normalized correlation (or least squares) fail when registering an EPI to the same participant's T1w image?",
      options: [
        {
          text: 'The EPI has lower resolution, and correlation needs both images at the same voxel size.',
          why: 'Images are resampled to a common grid during registration; resolution is not what breaks the cost function.',
        },
        {
          text: 'It needs a 12-parameter affine to converge across modalities, not a rigid transform.',
          why: 'The number of parameters is unrelated; the problem is the assumption about how intensities relate.',
        },
        {
          text: 'It assumes the same contrast in both images, but EPI and T1w contrasts are inverted.',
          correct: true,
          why: 'In EPI, CSF is bright and white matter dark, the reverse of T1w, so a same-contrast cost has its optimum at the wrong place; cross-modal costs such as correlation ratio and mutual information only assume that one intensity predicts the other, which holds even when contrasts are inverted.',
        },
      ],
    },
    {
      q: 'After rigid coregistration, the surfaces fit the EPI well in the occipital lobe but the frontal pole of the EPI is stretched beyond the T1w boundary. What is the right fix?',
      options: [
        {
          text: 'Switch to a 12-parameter affine so the registration can stretch the EPI to fit.',
          why: 'Susceptibility distortion is local and nonlinear; extra affine parameters cannot undo it and can introduce scaling errors elsewhere.',
        },
        {
          text: 'Correct the susceptibility distortion first, then register the corrected EPI.',
          correct: true,
          why: 'No rigid transform can make a locally distorted frontal edge fit; distortion has to be corrected separately before registration.',
        },
        {
          text: 'Use mutual information instead of BBR, because it is more robust to distortion.',
          why: 'Every cost function finds the bulk alignment but none can remove geometric distortion with a rigid transform.',
        },
        {
          text: 'Accept it: a few millimetres of misregistration does not affect group results.',
          why: 'A shift of 3-5 mm can put activation in the wrong sulcus, and it passes unnoticed in the statistics.',
        },
      ],
    },
    {
      q: 'You acquire high-resolution EPI covering only a slab of occipital cortex, and FreeSurfer surfaces are available. Which registration approach is most suitable?',
      options: [
        {
          text: 'Boundary-based registration to the white-matter surface from FreeSurfer.',
          correct: true,
          why: 'BBR aligns the EPI contrast across the white-matter surface, pooling it along the boundary present in the slab, and was shown to align partial-brain images where intensity-based methods often failed.',
        },
        {
          text: 'Normalized correlation with the whole-brain T1w image, since high-resolution EPI has good anatomical contrast.',
          why: 'Even high-resolution EPI has a different contrast from T1w, so a same-contrast cost is wrong, and whole-brain intensity costs struggle with partial coverage.',
        },
        {
          text: 'No registration: use the scanner coordinates, since both images come from the same session.',
          why: 'The participant can move between scans and the images are reconstructed with different geometries, so the transform must be estimated and checked.',
        },
      ],
    },
  ],
  'distortion-correction': [
    {
      q: 'In the fMRIPrep report, the "corrected" EPI is stretched even further beyond the frontal anatomy than the uncorrected one. What is the most likely cause?',
      options: [
        {
          text: 'The participant moved during the field map, which always doubles the distortion.',
          why: 'Movement makes a single field map an approximation, but it does not systematically reverse the correction.',
        },
        {
          text: 'Fieldmap-less correction was used, which cannot correct frontal regions.',
          why: 'Fieldmap-less methods correct part of the distortion; they under-correct rather than making it worse.',
        },
        {
          text: 'Signal dropout in the frontal lobe, which distortion correction amplifies.',
          why: 'Dropout is missing signal that correction cannot restore, but it does not stretch the image further.',
        },
        {
          text: 'A wrong phase-encoding polarity, readout time or field-map scaling.',
          correct: true,
          why: 'The displacement is the field times the readout time with a polarity sign, so an error applies it in the wrong direction or by the wrong amount; with the wrong sign, correction doubles the distortion instead of removing it.',
        },
      ],
    },
    {
      q: 'A colleague proposes skipping distortion correction because nonlinear normalization to MNI will warp the EPI into the right shape anyway. What is wrong with this argument?',
      options: [
        {
          text: 'Normalization cannot tell distortion from anatomy, nor the direction of displacement.',
          correct: true,
          why: 'Cusack and colleagues showed that undistorting before normalization improved shape, reduced the warping needed and increased group power.',
        },
        {
          text: 'Nothing: nonlinear registration corrects distortion as well as a field map, at no extra scan time.',
          why: 'Nonlinear registration to a template is not a substitute for distortion correction; group overlap and localization suffer without it.',
        },
        {
          text: 'Normalization only uses 12 affine parameters, which is too few to fix distortion.',
          why: 'Nonlinear normalization has many more degrees of freedom; the problem is that it lacks information about the field and the phase-encoding direction.',
        },
      ],
    },
    {
      q: 'After TOPUP correction, the EPI outline matches the anatomy, but there is still almost no signal in orbitofrontal cortex. What does this mean for an orbitofrontal hypothesis?',
      options: [
        {
          text: 'TOPUP failed in that region; a field map would recover the missing signal.',
          why: 'No correction method recovers signal lost to dropout, whichever way the field was estimated.',
        },
        {
          text: 'The signal was lost to dropout, which no distortion correction can restore.',
          correct: true,
          why: 'Correction fixes geometry, not signal that dephased during acquisition; the region should be masked or reported, and dropout needs acquisition fixes such as shorter echo times or thinner or tilted slices.',
        },
        {
          text: 'The region is inactive in this task, so there is nothing to correct.',
          why: 'Missing signal is an acquisition artifact near air-tissue interfaces, not evidence about neural activity.',
        },
      ],
    },
  ],
  fmriprep: [
    {
      q: "A student computes resting-state connectivity directly from fMRIPrep's desc-preproc_bold files and finds strong correlations everywhere. What is the most likely problem?",
      options: [
        {
          text: "fMRIPrep's single-step resampling smooths the data so much that all regions correlate.",
          why: 'fMRIPrep does not smooth, and single-step resampling was designed to minimize added smoothness.',
        },
        {
          text: 'The data were normalized to MNI space, which introduces correlations between regions.',
          why: 'Normalization changes geometry, not the temporal structure that drives widespread correlations.',
        },
        {
          text: 'The files still contain motion, physiological noise and drift: fMRIPrep does not denoise.',
          correct: true,
          why: 'fMRIPrep is analysis-agnostic: it writes a confounds file, and the analysis must choose and regress confounds (and filter, and censor if needed).',
        },
      ],
    },
    {
      q: "You select fMRIPrep's aCompCor components as confounds but leave out the cosine regressors. Why is this a problem?",
      options: [
        {
          text: 'fMRIPrep computes aCompCor on high-pass filtered data, so the model needs the same filter.',
          correct: true,
          why: 'Using components derived from filtered data in a model of unfiltered data mismatches the two; the cosine terms apply the same filter in the same model.',
        },
        {
          text: 'The cosine regressors also contain the motion parameters that aCompCor needs.',
          why: 'Cosine regressors model slow drift only; motion parameters are separate columns.',
        },
        {
          text: 'It is not a problem: aCompCor already removes slow drift, so the cosine terms are redundant.',
          why: 'aCompCor captures noise in white matter and CSF; fMRIPrep computes it after high-pass filtering, so the drift terms are still required.',
        },
      ],
    },
    {
      q: 'To be thorough, a researcher regresses out every column of the confounds file (over a hundred) from each run. What is the main consequence?',
      options: [
        {
          text: 'The data become fully denoised, which is ideal for connectivity.',
          why: 'More regressors are not better: many are redundant expansions, and removing them all can also remove signal.',
        },
        {
          text: 'Nilearn raises an error, because it refuses more than 36 regressors.',
          why: 'There is no such limit; the problem is statistical, not a software restriction.',
        },
        {
          text: 'The outlier columns are ignored, because they are only indicators.',
          why: 'Outlier columns are one-hot spike regressors; including them censors those volumes, adding further data loss.',
        },
        {
          text: 'Many correlated regressors waste degrees of freedom and can remove signal.',
          correct: true,
          why: 'Each regressor costs a degree of freedom, and the confound choice strongly affects results, so it should be a planned, documented subset such as a benchmarked preset.',
        },
      ],
    },
  ],
  'global-signal': [
    {
      q: 'After GSR, the default mode network is negatively correlated with the dorsal attention network. What can you conclude about their relationship?',
      options: [
        {
          text: 'The networks have opposing neural activity, since GSR removes only non-neural noise.',
          why: 'GSR also removes neural and arousal-related fluctuations, and it creates negative correlations by itself.',
        },
        {
          text: 'Little about the sign: after GSR, anticorrelation appears whether or not it is real.',
          correct: true,
          why: "GSR forces each seed's correlations to sum to a negative value, as Murphy and colleagues showed; relative differences between connections remain informative, but negative values after GSR are not evidence of anticorrelation.",
        },
        {
          text: 'The networks are truly anticorrelated, because without GSR the anticorrelation would also be present.',
          why: 'Before GSR almost all correlations are positive; shared fluctuations can hide a true anticorrelation and GSR can create a false one, so the sign after GSR cannot tell them apart.',
        },
      ],
    },
    {
      q: 'You compare connectivity between medicated patients and controls, and the patients have lower global signal amplitude. How should GSR be handled?',
      options: [
        {
          text: 'Apply GSR: it removes the amplitude difference, so the groups become directly comparable.',
          why: 'Because the global signal depends on the whole correlation structure, regressing it out when it differs between groups can move group differences to regions that did not have them.',
        },
        {
          text: 'GSR is irrelevant here, because global signal amplitude only reflects motion.',
          why: 'The global signal also reflects respiration, heart rate and vigilance-related neural activity, all of which can differ with medication or clinical status.',
        },
        {
          text: 'Test the amplitude difference itself, and report results with and without GSR.',
          correct: true,
          why: 'A group difference in the global signal makes GSR results hard to interpret on their own; the amplitude difference may itself be a finding, and robustness across both analyses is more convincing.',
        },
      ],
    },
    {
      q: 'In a high-motion developmental sample you will analyse relative differences in connectivity strength, not the sign of correlations. What does the literature suggest?',
      options: [
        {
          text: 'Avoid GSR, because it increases the motion-connectivity relationship.',
          why: 'GSR reduces the motion-connectivity relationship more than any other single regressor; what it increases is the distance dependence of the residual artifact.',
        },
        {
          text: 'Include GSR combined with censoring, and check residual QC-FC in your data.',
          correct: true,
          why: 'GSR removes widespread motion and respiratory artifacts that other methods miss, and censoring addresses the distance-dependent residue, which you should check too; benchmarks support this combination when motion is a major concern.',
        },
        {
          text: 'Replace GSR with multi-echo denoising, which removes the same widespread respiratory signals.',
          why: 'Widespread respiratory and motion-related signals act through the BOLD mechanism and are poorly removed by multi-echo methods.',
        },
        {
          text: 'Use GSR alone without other confounds, since it already captures all motion effects.',
          why: 'GSR captures the global part of the artifact only; motion parameters, tissue signals and censoring address other parts.',
        },
      ],
    },
  ],
  'ica-denoising': [
    {
      q: 'In a block-design task, participants tend to move at each block onset. ICA-AROMA flags several motion components whose time courses partly follow the task. Which removal should you use?',
      options: [
        {
          text: 'Aggressive removal, because it removes more motion and task-locked motion is the most damaging kind.',
          why: 'Aggressive removal regresses the noise time courses out on their own, taking any task signal correlated with them; with task-locked motion it can cut the task effect sharply.',
        },
        {
          text: 'Either: the two kinds of removal give identical results whenever ICA has converged.',
          why: 'They agree only when noise and signal time courses are orthogonal; task-locked motion is exactly the case where they differ.',
        },
        {
          text: 'Non-aggressive removal, and check how strongly the removed components correlate with the design.',
          correct: true,
          why: 'Non-aggressive removal fits all components jointly and subtracts only the noise share, keeping variance shared with signal components; checking correlations catches task components misclassified as motion.',
        },
      ],
    },
    {
      q: 'Why is it recommended to regress mean white-matter and CSF signals after ICA-AROMA, and to keep a high-pass filter?',
      options: [
        {
          text: 'AROMA targets motion only, and its classifier often keeps slow drifts as signal.',
          correct: true,
          why: "AROMA's four features are designed to find motion, so physiological noise can remain and slow drifts look signal-like; other confounds and a filter are still needed.",
        },
        {
          text: 'AROMA removes the white-matter and CSF signals, and they must be added back to restore the data.',
          why: 'Confound regression removes variance; regressing these signals does not restore anything AROMA removed.',
        },
        {
          text: 'Because AROMA uses aggressive removal by default, which leaves residual noise.',
          why: "AROMA's default, and fMRIPrep's output, is non-aggressive; the reason for extra regressors is what AROMA targets, not how it removes.",
        },
      ],
    },
    {
      q: 'In a multi-echo run, one component changes the signal by the same percentage at every echo time. How does tedana treat it, and why?',
      options: [
        {
          text: 'As BOLD, because a consistent change across echoes shows a reliable neural signal.',
          why: 'Consistency across echoes is not the BOLD signature: a BOLD change is a change in T2*, so its size grows with echo time.',
        },
        {
          text: 'As non-BOLD, because BOLD (T2*) changes grow with echo time.',
          correct: true,
          why: 'Many artifacts change the signal by the same proportion at every echo; tedana scores components on how well they fit the echo-time-dependent (BOLD) and echo-time-independent models, separating them without a trained classifier.',
        },
        {
          text: "As BOLD or non-BOLD depending on whether its map lies at the brain's edge.",
          why: 'Edge fraction is an ICA-AROMA feature; tedana relies on the echo-time dependence of the signal.',
        },
        {
          text: 'It cannot be classified without a classifier trained on hand-labelled multi-echo data.',
          why: "Training on hand-labelled data is FIX's approach; tedana separates components from the physics of echo-time dependence.",
        },
      ],
    },
  ],
  'motion-correction': [
    {
      q: 'Realignment estimates match the true movements to within hundredths of a millimetre, yet a carpet plot still shows banded signal changes for several volumes after each large movement. Why?',
      options: [
        {
          text: 'The realignment failed and should be rerun with a different reference volume.',
          why: 'The estimates are accurate; the remaining changes come from what motion does to the signal, which no choice of reference fixes.',
        },
        {
          text: 'Realignment fixes position, not the intensity changes motion causes, such as spin history.',
          correct: true,
          why: 'Spins moved between slices carry a different excitation history for several TRs, and distortion and coil sensitivity change too; these effects must be modelled, censored or removed by denoising.',
        },
        {
          text: "The changes are neural responses to the participant's own movement and should be kept.",
          why: 'Banded, widespread signal changes after movements are characteristic motion artifacts, not task-related neural activity.',
        },
      ],
    },
    {
      q: 'In an overt speech task, activation appears in a rim at the edges of the brain, and the motion parameters correlate with the speech regressor. What is the best way to think about this?',
      options: [
        {
          text: 'Add 24 motion regressors: they will remove the artifact without affecting the speech effect.',
          why: 'When motion is correlated with the task, motion regressors also remove task signal; how much must be checked, not assumed.',
        },
        {
          text: 'Edge activation is typical of speech production, so no further action is needed.',
          why: 'Activation at brain edges is a classic sign of stimulus-correlated motion, not of language processing.',
        },
        {
          text: 'Task-correlated motion: regressing motion would also remove task signal, so check first.',
          correct: true,
          why: 'Task-locked movement is the most dangerous kind: regressing motion removes task signal and leaving it produces edge artifacts, so the handling must be chosen and reported deliberately.',
        },
      ],
    },
    {
      q: 'Why do resting-state pipelines often include 24 motion regressors (the parameters, their derivatives and the squares of both) rather than just the 6 parameters?',
      options: [
        {
          text: 'Because the 6 parameters are inaccurate and the expansion corrects the estimation error.',
          why: 'The parameters are estimated accurately; the expansion models the effects of motion on the signal, not estimation errors.',
        },
        {
          text: 'Because 24 regressors make realignment itself unnecessary.',
          why: 'Realignment is always needed to put voxels back in place; regressors model the residual effects it leaves.',
        },
        {
          text: 'Because more regressors always improve the model without any cost.',
          why: 'Every regressor costs a degree of freedom, which is why task models often use only 6.',
        },
        {
          text: 'Because the signal depends nonlinearly on the current and previous head positions.',
          correct: true,
          why: 'Spin-history effects depend on past positions and the effects are not linear; the expansion approximates this, at the cost of more degrees of freedom.',
        },
      ],
    },
  ],
  'noise-sources': [
    {
      q: 'With a TR of 2 s, a student argues that cardiac pulsation (about 1 Hz) cannot affect a block design at 0.025 Hz, because the two frequencies are so far apart. What is wrong with this argument?',
      options: [
        {
          text: 'Nothing: a high-pass filter at 1/128 Hz removes everything above the task frequency.',
          why: 'A high-pass filter removes slow components, not fast ones, and aliased cardiac noise sits in the same band as the signal.',
        },
        {
          text: 'Sampled every 2 s, the cardiac signal aliases to low frequencies that overlap the task.',
          correct: true,
          why: 'Above the Nyquist frequency (0.25 Hz at TR 2 s) fluctuations fold back to low frequencies, where filtering cannot separate them; they need their own model, such as recorded physiology.',
        },
        {
          text: 'Cardiac noise is thermal noise and is therefore present at every frequency.',
          why: 'Cardiac noise is physiological and periodic, concentrated near vessels, CSF and the brainstem; thermal noise is a separate, white source.',
        },
        {
          text: 'A long TR averages the cardiac cycles within each volume, so it is already removed.',
          why: 'Each slice is a brief snapshot, not an average over the TR; aliasing moves cardiac noise to low frequencies rather than removing it.',
        },
      ],
    },
    {
      q: 'A lab starts recording cardiac and respiratory signals and expects that the slow drift in their data will disappear once physiology is modelled. Why will it not?',
      options: [
        {
          text: 'Because physiological recordings are too noisy to model anything.',
          why: 'Recordings are useful for modelling cardiac and respiratory noise; the point is that drift has another cause.',
        },
        {
          text: 'Because drift is caused by head motion, which only censoring can remove.',
          why: 'Drift is present in cadavers and phantoms, which do not move, so motion is not its main cause.',
        },
        {
          text: 'Because drift is largely a property of the scanner and needs a high-pass filter.',
          correct: true,
          why: 'Smith and colleagues found drift in cadavers and non-homogeneous phantoms comparable to that in a living volunteer, strongest at steep intensity gradients; high-pass filters or drift regressors remove it.',
        },
      ],
    },
    {
      q: 'Moving from 3 T to 7 T with large voxels greatly increases image SNR, but temporal SNR increases much less. What explains this?',
      options: [
        {
          text: 'Physiological noise grows with the signal, so temporal SNR saturates.',
          correct: true,
          why: 'Thermal noise does not grow with the signal but physiological noise does; once it dominates, more signal brings no gain in tSNR.',
        },
        {
          text: 'Thermal noise increases faster than the signal at high field.',
          why: 'Thermal noise is independent of the signal; it is the signal-proportional physiological noise that limits tSNR.',
        },
        {
          text: 'Head motion is larger at 7 T because the bore is narrower.',
          why: 'Motion does not explain a systematic saturation of tSNR with image SNR; the signal-dependence of physiological noise does.',
        },
      ],
    },
  ],
  normalization: [
    {
      q: 'Your data were normalized by fMRIPrep to MNI152NLin2009cAsym, and you extract ROI signals with an atlas distributed in MNI152NLin6Asym. What is the problem?',
      options: [
        {
          text: 'None: all MNI152 templates share exactly the same coordinate system.',
          why: 'The MNI152 versions differ by a few millimetres in places, so the same coordinate does not refer to exactly the same structure.',
        },
        {
          text: 'The atlas will be off by a few millimetres in places; use a version in your template.',
          correct: true,
          why: 'Atlases, masks and coordinates must match the template of the data; mixing versions misplaces regions, especially small ones.',
        },
        {
          text: 'The atlas must first be converted to Talairach space, which both templates are based on.',
          why: 'Talairach coordinates refer to a single post-mortem brain and are not the same as MNI coordinates; converting through it adds error.',
        },
      ],
    },
    {
      q: 'After excellent nonlinear (SyN) normalization, grey matter overlaps well across participants, but a functional area defined in each participant by a localizer overlaps in only some of them. Why?',
      options: [
        {
          text: 'The registration needed more parameters; a stronger deformation would align the area in everyone.',
          why: 'A smooth deformation cannot create or remove folds, and even perfect anatomical alignment would not align areas whose position varies relative to the folds.',
        },
        {
          text: 'The localizer must have failed in the participants whose area does not overlap.',
          why: 'Variable position across people is expected even when every localizer works; it is a property of anatomy and function, not of the localizer.',
        },
        {
          text: 'Folds differ in ways no smooth warp can match, and areas vary in position relative to folds.',
          correct: true,
          why: 'Normalization aligns anatomy only approximately and function less; this is why group maps are smoothed and why localizers or surface methods are used for some questions.',
        },
      ],
    },
    {
      q: 'You normalize T1w images of stroke patients with large lesions. What should you do to protect the registration?',
      options: [
        {
          text: 'Use cost-function masking so the lesion does not drive the deformation.',
          correct: true,
          why: 'Lesions violate the assumptions of template matching; masking them from the cost keeps the deformation driven by intact tissue, and each result should be checked against the template.',
        },
        {
          text: 'Register the EPI directly to an EPI template, which is less affected by lesions.',
          why: 'Direct EPI-to-template registration is less accurate because of contrast and distortion, and it does not solve the lesion problem.',
        },
        {
          text: 'Increase the regularization to zero so the registration can match the lesion exactly.',
          why: 'Removing regularization lets the registration produce implausible deformations; an unmasked lesion would distort the warp further.',
        },
        {
          text: 'Use an affine transform only, because nonlinear methods fail in patients.',
          why: 'Affine registration matches only size and orientation; the recommended approach keeps nonlinear registration but masks the lesion.',
        },
      ],
    },
  ],
  'nuisance-regression': [
    {
      q: 'To keep the design matrix simple, a researcher regresses motion parameters out of the task data first and then fits a GLM containing only the task regressors. Motion is moderately correlated with the task. What happens?',
      options: [
        {
          text: 'The result is identical to putting the motion parameters in the GLM, since least squares is linear.',
          why: 'Equivalence holds only if the task regressors are cleaned the same way; regressing the cleaned data on the unadjusted design is not equivalent.',
        },
        {
          text: 'The task estimates are biased and the degrees of freedom are overstated.',
          correct: true,
          why: 'Because task and confounds are correlated, the confound-cleaned data are fitted with a design that still contains the shared variance, and the lost degrees of freedom are not counted; confounds belong in the GLM.',
        },
        {
          text: 'The task estimates become more precise, because the noise has already been removed.',
          why: 'The noise variance removed in the first step is not accounted for in the second, so precision is overstated, not improved.',
        },
      ],
    },
    {
      q: 'A home-made white-matter mask includes a rim of partial-volume grey matter. What is the likely consequence of using its mean signal as a confound?',
      options: [
        {
          text: 'Better denoising, because the regressor now captures more of the noise shared with grey matter.',
          why: 'The extra variance it captures is partly neural, and regression removes it whatever its origin.',
        },
        {
          text: 'No effect, because white matter and grey matter signals are uncorrelated.',
          why: 'White matter shares motion, cardiac and respiratory fluctuations with grey matter; with grey matter in the mask it also shares neural signal.',
        },
        {
          text: 'The regressor carries neural signal, which regression then removes from grey matter.',
          correct: true,
          why: 'Regression removes everything linearly predictable from a regressor, so tissue masks are eroded away from grey matter to keep neural signal out of the confounds.',
        },
      ],
    },
    {
      q: 'After denoising, few connections show QC-FC, but the QC-FC values that remain are clearly larger for short connections than for long ones. How should this be read?',
      options: [
        {
          text: 'A residual motion artifact remains, since motion inflates short-range connectivity most.',
          correct: true,
          why: 'Distance dependence of QC-FC is a benchmark precisely because it reveals spatially structured motion artifact that a low count of QC-FC edges can hide.',
        },
        {
          text: 'Short connections are neurally stronger, so they naturally correlate more with motion.',
          why: 'QC-FC measures the relation of connectivity with motion across participants; neural strength alone should not make it depend on distance.',
        },
        {
          text: 'The denoising worked: distance dependence only matters when many edges show QC-FC.',
          why: 'Distance dependence can remain or increase even when the number of QC-FC edges is small, as with global signal regression.',
        },
        {
          text: 'The pipeline removed too many degrees of freedom, which creates distance dependence.',
          why: 'Lost degrees of freedom make correlations noisier but do not create a systematic relation between QC-FC and distance.',
        },
      ],
    },
  ],
  'physio-correction': [
    {
      q: 'With a TR of 2 s, the heartbeat is sampled less than once per cycle. Why can RETROICOR still remove cardiac noise?',
      options: [
        {
          text: 'It low-pass filters the data below the aliased cardiac frequency.',
          why: 'Aliased cardiac energy is smeared over a band overlapping the signal, so a filter cannot remove it; RETROICOR does not filter.',
        },
        {
          text: 'It interpolates the data to a faster sampling rate before fitting the cardiac waveform.',
          why: 'No interpolation is involved; the method uses the known acquisition time of each slice relative to the cycles.',
        },
        {
          text: 'It cannot: at TR 2 s RETROICOR only corrects respiratory noise.',
          why: 'RETROICOR corrects both cardiac and respiratory noise at any TR, because it relies on phase, not on sampling the cycles.',
        },
        {
          text: "It models the noise as a function of each slice's cardiac and respiratory phase.",
          correct: true,
          why: 'The phases are known from the recordings, and sorting samples by phase rather than time reveals the waveform whatever the TR; a few Fourier terms in phase then fit it by regression.',
        },
      ],
    },
    {
      q: 'In a resting-state study, RETROICOR removes some variance in cortical voxels but captures only a small part of the physiological noise there. What is most likely missing from the model?',
      options: [
        {
          text: 'Higher Fourier orders: six or more harmonics per cycle would capture the rest.',
          why: 'Two to three harmonics capture most of the cycle-locked waveform; higher orders add little.',
        },
        {
          text: 'A shorter TR, which would let RETROICOR sample the cycles directly.',
          why: 'RETROICOR works about equally well at any TR; the missing noise is not cycle-locked.',
        },
        {
          text: 'Regressors for slow changes in breathing depth and heart rate (RVT and HR).',
          correct: true,
          why: 'In cortex, much of the physiological noise comes from across-breath and heart-rate variations that change CO2 and blood flow over tens of seconds, which phase regressors cannot model; RVT and HR are convolved with their response functions.',
        },
      ],
    },
    {
      q: 'A pipeline runs slice-timing correction first and RETROICOR afterwards, using per-slice phases. Why is this order a problem?',
      options: [
        {
          text: 'Slice-timing interpolation mixes samples taken at different cardiac phases.',
          correct: true,
          why: 'RETROICOR relies on the exact acquisition time of each slice; after temporal interpolation, a sample no longer corresponds to one phase, so RETROICOR should come before slice-timing correction.',
        },
        {
          text: 'It is not a problem: slice-timing correction makes all slices simultaneous, which is exactly what RETROICOR needs.',
          why: 'Shifting slices in time by interpolation does not make the noise simultaneous; it blends samples from different phases.',
        },
        {
          text: 'Slice-timing correction removes the physiological noise, leaving nothing for RETROICOR.',
          why: 'Slice-timing correction is an interpolation in time; it does not remove physiological fluctuations.',
        },
      ],
    },
  ],
  'pipeline-order': [
    {
      q: 'A resting-state script band-pass filters the data (0.009-0.08 Hz) and then regresses out the 24 motion parameters and tissue signals taken straight from the confounds file. Connectivity is high everywhere. What went wrong?',
      options: [
        {
          text: 'The band is too narrow, so only the slowest, most correlated fluctuations remain.',
          why: 'A narrow band can raise correlations somewhat, but the specific error here is the mismatch between filtered data and unfiltered regressors.',
        },
        {
          text: 'The regressors were not filtered, so their out-of-band noise was put back into the data.',
          correct: true,
          why: 'Subtracting the fitted unfiltered regressors adds noise that is correlated across regions, because filtering and regression do not commute; filter the regressors the same way or do both in one model, which Hallquist and colleagues showed avoids the inflation.',
        },
        {
          text: 'Regression should always come before filtering; the order alone explains the inflation, whatever is done to the regressors.',
          why: 'What matters is that data and regressors have the same frequency content; filtering both, or one combined model, works.',
        },
        {
          text: 'Twenty-six regressors are too few to remove motion artifact from connectivity.',
          why: 'More unfiltered regressors make the damage larger, not smaller, in this sequential approach.',
        },
      ],
    },
    {
      q: 'Why should white-matter, CSF and CompCor signals be extracted before spatial smoothing?',
      options: [
        {
          text: 'Smoothing changes the number of volumes, so the confounds would not match the data length.',
          why: 'Spatial smoothing does not change the number of volumes; the issue is spatial mixing.',
        },
        {
          text: 'Smoothing removes the noise from white matter and CSF, leaving nothing to regress.',
          why: 'Smoothing averages neighbouring voxels; it does not remove the noise in those tissues.',
        },
        {
          text: 'Smoothing mixes signal across tissue boundaries, so grey matter leaks into the noise regressors.',
          correct: true,
          why: 'Noise regressors must contain as little neural signal as possible, because regression removes whatever they share with grey matter.',
        },
      ],
    },
    {
      q: "A pipeline writes the realigned data to disk, then unwarps them, then normalizes them, each as a separate resampling. What is the main cost compared with fMRIPrep's approach?",
      options: [
        {
          text: 'Each interpolation smooths the data again, so the blurring accumulates.',
          correct: true,
          why: 'Estimating each transform separately but applying them as one composed transform keeps the data as sharp as possible.',
        },
        {
          text: 'The transforms cannot be estimated correctly unless they are applied in one step.',
          why: 'The transforms are estimated separately in both approaches; only how they are applied differs.',
        },
        {
          text: 'There is no cost, as long as a high-order interpolation such as sinc is used.',
          why: 'Every interpolation alters the data and adds some smoothing, so repeated resampling accumulates it whatever the kernel.',
        },
      ],
    },
  ],
  'quality-control': [
    {
      q: 'A carpet plot shows a single bright, striped column at one volume; DVARS peaks there but FD stays flat. What is the most likely cause, and will motion-based censoring catch it?',
      options: [
        {
          text: 'A head movement between volumes; FD-based censoring will remove it.',
          why: 'A movement would produce an FD peak and bands lasting several seconds, not a single column with flat FD.',
        },
        {
          text: 'A deep breath; the motion regressors in the confound model will remove it.',
          why: 'A deep breath gives a delayed, widespread dip in grey matter rather than a single striped column, and motion regressors do not describe it.',
        },
        {
          text: 'An RF spike from the scanner; FD will not flag it, but DVARS will.',
          correct: true,
          why: 'DVARS responds to anything that changes the whole image at once, including scanner artifacts that have nothing to do with head motion.',
        },
      ],
    },
    {
      q: 'Children in your study have higher mean FD than adults, and you find weaker long-distance connectivity in children. What is the most important quality-control step before interpreting this as development?',
      options: [
        {
          text: 'Test and control for the group difference in motion, which can mimic this pattern.',
          correct: true,
          why: 'Report the difference, include mean FD as a covariate and check residual motion effects: motion weakens long-distance and inflates short-distance correlations, so a group difference in data quality can masquerade as a difference in brain function.',
        },
        {
          text: 'None: realignment and confound regression make the two groups comparable.',
          why: 'Even after confound regression, high-motion runs remain noisier than low-motion ones, so data quality can still differ between groups.',
        },
        {
          text: 'Exclude children until their mean FD matches the adults, without reporting how many were removed.',
          why: 'Heavy exclusion changes the sample non-randomly (for example towards older children), and exclusions must be reported per group.',
        },
      ],
    },
    {
      q: 'After seeing that a group effect is significant only when two high-motion patients are removed, a researcher sets the exclusion threshold at a mean FD that removes exactly those two. What is wrong?',
      options: [
        {
          text: 'Nothing, provided the threshold and its rationale are reported in the paper.',
          why: 'Reporting does not fix a threshold chosen to produce a result; the flexibility itself inflates false positives.',
        },
        {
          text: 'The threshold should have been based on tSNR rather than on head motion.',
          why: 'The measure is not the issue; the problem is setting any exclusion rule after seeing its effect on the result.',
        },
        {
          text: 'Mean FD is never a valid criterion for excluding participants.',
          why: 'Mean FD is a common, reasonable criterion when fixed in advance; it should be combined with other checks, not discarded.',
        },
        {
          text: 'The criterion was chosen after seeing the results instead of being fixed in advance.',
          correct: true,
          why: 'Data-dependent exclusions are a form of analytic flexibility; criteria set in advance and applied blind to group and condition avoid biasing the result.',
        },
      ],
    },
  ],
  'slice-timing': [
    {
      q: 'For which of these studies does slice-timing correction matter most?',
      options: [
        {
          text: 'A block design with 30 s blocks acquired with 2D EPI at a TR of 2 s.',
          why: 'The block response is slow, so offsets of up to a TR barely change the fit; correction is optional.',
        },
        {
          text: 'An event-related design acquired with multiband EPI at a TR of 0.8 s.',
          why: 'With short multiband TRs, slice offsets are a fraction of a second and correction changes little, even for events.',
        },
        {
          text: 'A rapid event-related design acquired with 2D EPI at a TR of 2.5 s.',
          correct: true,
          why: 'Brief events produce responses that rise and fall within seconds, so an offset of up to a TR between slices misaligns data and model, more so at long TRs.',
        },
        {
          text: 'An event-related design acquired with 3D EPI at a TR of 2.5 s.',
          why: 'In 3D acquisitions all slices share the same time, so there are no slice offsets to correct.',
        },
      ],
    },
    {
      q: 'fMRIPrep shifted every slice to the middle of the TR, but your GLM samples the predicted response at the start of each TR. What is the consequence?',
      options: [
        {
          text: 'None: slice-timing correction already aligned all slices, so the model time no longer matters.',
          why: 'Correction aligns slices to a reference time; the model must be sampled at that same time or every voxel is offset.',
        },
        {
          text: 'Data and model are offset by half a TR everywhere; the model reference must match.',
          correct: true,
          why: 'The reference time of the data and the frame times of the model must agree: sample the model at the middle of the TR (slice_time_ref=0.5 in Nilearn) or shift the onsets.',
        },
        {
          text: 'Only the slices acquired late in the TR, near the top of the brain, are affected.',
          why: 'After correction all slices refer to the middle of the TR, so the mismatch applies to every slice equally.',
        },
      ],
    },
    {
      q: 'After slice-timing correction, you plan to censor one high-motion volume. Why should you also consider its neighbours?',
      options: [
        {
          text: 'Because slice-timing interpolation spreads the spike into neighbouring volumes.',
          correct: true,
          why: 'Band-limited interpolation uses many samples to compute each new one, so a single bad volume contaminates the volumes around it.',
        },
        {
          text: 'Because slice-timing correction moves the spike to a later volume.',
          why: 'Interpolation does not relocate the spike; it smears it over adjacent time points.',
        },
        {
          text: 'Because neighbouring volumes always contain motion of the same size.',
          why: 'Neighbouring volumes need not contain motion themselves; the reason here is the interpolation.',
        },
      ],
    },
  ],
  smoothing: [
    {
      q: 'Increasing the kernel from 4 to 12 mm makes a large, weak activation significant but makes a small, strong activation weaker. Why?',
      options: [
        {
          text: 'Larger kernels always raise sensitivity; the small effect must be a false positive at 4 mm.',
          why: "Sensitivity rises only until the kernel matches the effect's size; beyond that, smoothing dilutes the signal, which is what happened to the small effect.",
        },
        {
          text: 'Smoothing increases the noise level within small regions of activation.',
          why: 'Smoothing reduces independent noise everywhere; the small effect weakens because its signal is spread out, not because noise grows.',
        },
        {
          text: 'Peak z is highest when the kernel is about as wide as the effect.',
          correct: true,
          why: 'A wide kernel favours the large effect and dilutes the small one: by the matched filter theorem, narrower kernels leave more noise and wider ones dilute the signal; any single kernel favours effects of its own size.',
        },
      ],
    },
    {
      q: 'Why do group analyses often use larger kernels than the matched-filter argument for single participants would suggest?',
      options: [
        {
          text: 'Because the same area lies a few millimetres apart in different participants after normalization.',
          correct: true,
          why: "Smoothing increases the overlap: spreading each participant's activation raises the group average at the true location; the benefit is larger when alignment is poorer or effects less robust.",
        },
        {
          text: "Because group data contain more thermal noise than any single participant's data.",
          why: 'Thermal noise is a property of each acquisition; averaging across participants reduces noise rather than increasing it.',
        },
        {
          text: 'Because random field theory requires a kernel of at least 10 mm at the group level.',
          why: 'Random field theory needs sufficiently smooth residuals, typically a few voxels, not a specific large kernel; misalignment is the main reason.',
        },
      ],
    },
    {
      q: 'After 10 mm smoothing, a cluster spans about 14 mm. A student reports that the activated region is 14 mm wide. What is wrong with this reading?',
      options: [
        {
          text: 'Nothing: smoothing preserves the extent of activations, only lowering their peak.',
          why: 'Smoothing spreads signal outward, so clusters appear larger than the activated tissue.',
        },
        {
          text: 'The region must be smaller than 4 mm, since smoothing quadruples extents.',
          why: 'There is no fixed factor; widths combine in quadrature, so the true width depends on both the kernel and the cluster.',
        },
        {
          text: 'The cluster is a false positive, because real effects cannot be wider than the kernel.',
          why: 'Real effects can be any size; the issue is that smoothing inflates their apparent extent, not that they are false.',
        },
        {
          text: 'Smoothing inflates extent: widths add in quadrature, so the region is narrower than 14 mm.',
          correct: true,
          why: "A 10 mm effect seen through a 10 mm kernel looks about 14 mm wide; cluster extent after smoothing should not be read as the size of the activated region, and the kernel and the data's own smoothness both contribute.",
        },
      ],
    },
  ],
  'surface-processing': [
    {
      q: 'A pipeline smooths the functional data with a 6 mm kernel in the volume and then samples them onto the cortical surface. What is the problem?',
      options: [
        {
          text: 'Volume smoothing has already mixed signal across sulcal banks, which sampling cannot undo.',
          correct: true,
          why: 'Points on opposite banks are close in 3D but far apart along the cortex, and volume smoothing also spreads signal into white matter and CSF; to keep activation on its bank, sample unsmoothed data and smooth along the surface.',
        },
        {
          text: 'Nothing: smoothing before or after sampling to the surface gives the same result.',
          why: 'Volume smoothing averages neighbours in 3D, including across the sulcus; surface smoothing averages only along the cortex, so the order matters.',
        },
        {
          text: 'Sampling to the surface will double the effective kernel, but the blurring stays within grey matter.',
          why: 'The main issue is not the size of the kernel but that volume smoothing spreads signal through the sulcus and into other tissues.',
        },
      ],
    },
    {
      q: 'After folding-based spherical registration, sulci are well aligned across participants, but a functional area still overlaps poorly in some regions. What could improve its alignment?',
      options: [
        {
          text: 'A larger volume smoothing kernel before sampling to the surface.',
          why: 'Volume smoothing raises overlap only by blurring, and it reintroduces cross-sulcal mixing.',
        },
        {
          text: 'Switching to nonlinear volume registration, which aligns areas better than surface registration.',
          why: 'Volume registration aligns sulci less precisely than surface registration and localizes cortical areas worse.',
        },
        {
          text: 'Surface registration on areal features such as myelin maps or networks (MSM).',
          correct: true,
          why: 'Areas vary in position relative to folds, which folding-based registration cannot fix; multimodal surface matching uses areal features to align them.',
        },
      ],
    },
    {
      q: 'Your hypotheses involve both cortical areas and the thalamus and hippocampus, and your T1w images are good. Which output fits best?',
      options: [
        {
          text: 'fsaverage surface outputs only, since surface analysis is more accurate everywhere.',
          why: 'Pure surface analyses leave out subcortical structures, which have no surface representation.',
        },
        {
          text: 'CIFTI grayordinates: cortex as surface vertices and subcortex as voxels, in one file.',
          correct: true,
          why: 'CIFTI keeps the surface advantages for cortex while handling subcortex and cerebellum as volumes.',
        },
        {
          text: 'A volume analysis whose group results are then mapped onto the surface for interpretation.',
          why: 'Mapping volume results to the surface does not make them a surface analysis; the mapping is often inaccurate and the cross-sulcal blurring remains.',
        },
        {
          text: 'Native volume space with an 8 mm kernel, to cover cortex and subcortex equally.',
          why: 'Volume smoothing blurs cortical effects across sulci; with good T1w images, CIFTI handles both kinds of region better.',
        },
      ],
    },
  ],
  'temporal-filtering': [
    {
      q: 'Your block design alternates 60 s of task with 60 s of rest. Is the common 128 s high-pass cutoff appropriate?',
      options: [
        {
          text: 'Yes: 128 s is longer than either block, so the task is safe.',
          why: 'What matters is the full on-off cycle (120 s here), not a single block; a 128 s cutoff is barely above it and removes a substantial part of the task.',
        },
        {
          text: 'Yes: the cutoff only affects drift, never the task regressor.',
          why: 'A high-pass filter removes everything slower than the cutoff, task or drift alike.',
        },
        {
          text: 'No: use a shorter cutoff, such as 60 s, to remove more drift.',
          why: 'A cutoff shorter than the cycle removes most of the task along with the drift.',
        },
        {
          text: 'No: the cutoff should be about 1.5-2 times the 120 s cycle.',
          correct: true,
          why: 'That means about 180-240 s: 128 s suits typical designs with cycles up to about 60-80 s, but slower designs need a higher cutoff, which leaves more drift, or shorter cycles.',
        },
      ],
    },
    {
      q: 'A study compares condition A, presented in the first half of each run, with condition B in the second half. Why is this design a problem for filtering?',
      options: [
        {
          text: 'The contrast is as slow as the drift, so no filter can separate them.',
          correct: true,
          why: 'The A-B difference has its power at the lowest frequencies, where drift and 1/f noise are strongest; the design should be changed rather than the filter.',
        },
        {
          text: 'A low-pass filter would be needed here instead of a high-pass filter.',
          why: 'A low-pass filter removes fast fluctuations and does nothing to separate a slow contrast from slow drift.',
        },
        {
          text: 'It is not a problem as long as the high-pass cutoff is set to 128 s.',
          why: 'A half-run contrast is slower than 128 s in any typical run, so the filter removes it, and with no filter it is confounded with drift.',
        },
      ],
    },
    {
      q: 'After high-pass filtering with cosine regressors, a researcher argues that prewhitening is no longer needed because the drift is gone. What is wrong with this?',
      options: [
        {
          text: 'Nothing: once the drift is removed, the residuals are independent over time.',
          why: 'High-pass filtering removes only the slowest components; the remaining noise is still autocorrelated.',
        },
        {
          text: 'Filtering does not make the noise white, so t would still be inflated without prewhitening.',
          correct: true,
          why: 'Ignoring the remaining autocorrelation underestimates the variance of the estimates: a white-noise GLM gives t values that are too large whenever residual noise has more power near the task frequencies; prewhitening (for example AR(1)) handles this.',
        },
        {
          text: 'Prewhitening is needed only because the cosine regressors introduce autocorrelation.',
          why: 'The autocorrelation is a property of fMRI noise (roughly 1/f), not something added by the cosine regressors.',
        },
      ],
    },
  ],
} satisfies SectionQuizzes;
