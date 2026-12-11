import type { SectionQuizzes } from '../quiz';

export default {
  'what-fmri-sees': [
    {
      q: 'A study used 2 mm voxels, 6 mm smoothing and group averaging after normalization to a template. A colleague says it can resolve 2 mm structures. What is wrong with this claim?',
      options: [
        {
          text: 'Nothing: with 2 mm voxels the resolution is 2 mm.',
          why: 'Voxel size sets a lower limit on resolution, not the resolution itself; every other source of blur adds on top of it.',
        },
        {
          text: 'Only the smoothing is the problem; without it the study would resolve 2 mm structure.',
          why: 'Smoothing is one source of blur, but the hemodynamic point-spread, draining veins and imperfect alignment of brains after normalization blur the data too.',
        },
        {
          text: 'The hemodynamic point-spread, the smoothing and the imperfect alignment of brains after normalization all blur the data, so the effective resolution is much coarser than the voxel.',
          correct: true,
          why: 'Each step adds blur; for a typical smoothed group study the effective resolution is closer to a centimetre than to the voxel size.',
        },
        {
          text: 'The voxels are too large; smaller voxels would always recover the 2 mm structure.',
          why: 'Smaller voxels cannot recover detail that the hemodynamic response has already blurred, and they cost signal-to-noise ratio.',
        },
      ],
    },
    {
      q: 'In your data the BOLD response in region A peaks about one second earlier than in region B. What can you conclude about the order of neural processing?',
      options: [
        {
          text: 'Very little: the HRF differs between regions by a second or more for vascular reasons, so the order of BOLD peaks need not match the order of neural activity.',
          correct: true,
          why: 'Regional differences in vasculature shift the HRF by about as much as the observed lag, so the lag cannot be attributed to neural timing.',
        },
        {
          text: 'Region A processed the stimulus about one second before region B.',
          why: 'This assumes the two regions have identical HRFs; vascular differences of this size are common and can produce the same lag on their own.',
        },
        {
          text: 'Region A sends its output to region B.',
          why: 'Even a true neural lag would not show a connection or its direction, and here the lag may be purely vascular.',
        },
        {
          text: 'Nothing, because fMRI cannot measure timing differences of any kind.',
          why: 'Overstated: shifts of a few hundred milliseconds between conditions within a region can be measured and follow reaction times. What fails is comparing timing across regions.',
        },
      ],
    },
    {
      q: 'A region shows a reliable BOLD increase during a task. Which conclusion does this justify on its own?',
      options: [
        {
          text: "The region's neurons fired more action potentials, so its output increased.",
          why: 'BOLD follows synaptic input and local processing more closely than spiking output; a region can respond because it receives input.',
        },
        {
          text: 'The region is necessary for performing the task.',
          why: 'fMRI is correlational. Whether a region is required for a task is tested with lesion or stimulation studies.',
        },
        {
          text: 'Excitatory activity in the region increased.',
          why: 'Inhibition also costs energy and can raise the BOLD signal, so the sign of the BOLD change does not identify excitation.',
        },
        {
          text: 'Neural activity in or near the region changed with the task, most likely its synaptic input and local processing.',
          correct: true,
          why: 'That is what BOLD indexes, blurred over millimetres by the blood supply; stronger claims about output, sign or necessity need other evidence.',
        },
      ],
    },
  ],
  'mr-physics': [
    {
      q: 'You replace a gradient-echo EPI with a spin-echo EPI at the same TE. What happens to BOLD sensitivity, and why?',
      options: [
        {
          text: 'It increases, because the 180° pulse recovers signal lost to deoxyhemoglobin.',
          why: 'Recovering that dephasing is exactly what removes much of the BOLD effect: the refocusing pulse undoes dephasing from static field differences, including those around veins.',
        },
        {
          text: 'It decreases, because the 180° pulse refocuses dephasing from static field differences, including much of the dephasing caused by deoxyhemoglobin.',
          correct: true,
          why: 'A spin echo is sensitive to T2 rather than T2*, so it loses part of the BOLD contrast; in return it is more specific to small vessels.',
        },
        {
          text: 'It is unchanged, because BOLD depends on T1, which both sequences measure equally.',
          why: 'Deoxyhemoglobin acts on the transverse decay (T2*, and to a lesser degree T2), not on T1 recovery.',
        },
        {
          text: 'It is unchanged, because TE alone sets BOLD contrast.',
          why: 'TE sets how long dephasing accumulates, but whether the dephasing from static field differences is refocused depends on the type of echo.',
        },
      ],
    },
    {
      q: 'Your functional images (TR 2 s, TE 30 ms) show almost no contrast between grey and white matter. What is the best explanation?',
      options: [
        {
          text: 'The receive-coil bias field is masking the contrast.',
          why: 'A bias field changes brightness smoothly across the image; it does not remove the local contrast between tissues.',
        },
        {
          text: 'The participant moved, blurring the tissue boundaries.',
          why: 'Motion blurs images, but gradient-echo EPI has weak grey-white contrast even when the participant is perfectly still.',
        },
        {
          text: 'The long TR leaves little T1 weighting and the TE is chosen for T2* sensitivity, not for anatomical contrast.',
          correct: true,
          why: 'Contrast is set by TR and TE, and the settings that give good BOLD sensitivity give poor grey-white contrast; this is why functional runs are registered to a separate T1-weighted scan.',
        },
        {
          text: 'The field strength is too low to separate grey and white matter.',
          why: 'The same scanner gives strong grey-white contrast in a T1-weighted scan; the difference comes from the sequence settings, not the field.',
        },
      ],
    },
    {
      q: 'The mean raw EPI intensity is 30% higher in one participant than in another. What does this tell you about their brains?',
      options: [
        {
          text: 'Almost nothing: MR intensity is in arbitrary units that depend on the coil, receiver gain, head position and sequence.',
          correct: true,
          why: 'Raw intensity is not a physiological quantity, which is why fMRI analyses use changes relative to a baseline, such as percent signal change.',
        },
        {
          text: 'The first participant has higher blood flow or neural activity at rest.',
          why: 'Absolute intensity does not measure blood flow or activity; the BOLD signal is only interpretable as a change relative to a baseline.',
        },
        {
          text: 'The first participant has more grey matter in the imaged slices.',
          why: 'Tissue composition affects intensity only slightly compared with coil, gain and position, so it cannot be inferred from the raw mean.',
        },
        {
          text: "The first participant's data have a higher signal-to-noise ratio and will give larger effects.",
          why: 'Receiver gain and coil proximity scale signal and noise alike, so a higher raw intensity says nothing about SNR or effect size.',
        },
      ],
    },
  ],
  'kspace-epi': [
    {
      q: 'In orbitofrontal cortex the mean EPI shows almost no signal, and distortion correction with a field map does not bring it back. Which change to the next acquisition would help most?',
      options: [
        {
          text: 'A longer echo spacing, giving the scanner more time to sample the region.',
          why: 'A longer echo spacing increases geometric distortion and does nothing for dropout, which depends on slice thickness and TE.',
        },
        {
          text: 'Thinner slices, a shorter TE or tilted slices, which reduce the dephasing caused by the field gradient through the slice.',
          correct: true,
          why: 'This is dropout: signal cancelled within the voxel. It cannot be recovered afterwards, only reduced at acquisition.',
        },
        {
          text: 'A more accurate field map, so the correction can restore the lost intensity.',
          why: 'Field maps correct displacement along the phase-encoding axis; they cannot restore signal that has cancelled out.',
        },
        {
          text: 'More spatial smoothing during preprocessing.',
          why: 'Smoothing spreads signal from neighbouring voxels into the area, which can hide the problem but does not restore the missing signal.',
        },
      ],
    },
    {
      q: 'Why is EPI distorted along the phase-encoding direction but hardly at all along the readout direction?',
      options: [
        {
          text: 'The phase-encoding gradient is weaker, so it is more affected by noise.',
          why: 'Distortion is not a noise effect; it comes from how much time passes between successive samples along each direction.',
        },
        {
          text: 'The scanner automatically corrects the readout direction using a reference scan.',
          why: 'No such routine correction is needed: shifts along the readout are negligible because its bandwidth per voxel is high (1 to 2 kHz).',
        },
        {
          text: 'The slices are thicker in the phase-encoding direction.',
          why: 'Slice thickness is along the slice direction; it affects dropout, not in-plane displacement.',
        },
        {
          text: 'Successive phase-encoding lines are a full echo spacing apart, so a small frequency offset accumulates a phase that mimics phase encoding; readout samples are microseconds apart.',
          correct: true,
          why: 'The bandwidth per voxel along phase encoding is only tens of hertz, so an offset of tens of hertz moves signal by whole voxels.',
        },
      ],
    },
    {
      q: 'A reconstruction keeps only the central part of k-space and discards the periphery. What does the image look like?',
      options: [
        {
          text: 'It keeps the overall brightness and contrast of large structures but is blurred.',
          correct: true,
          why: 'The centre of k-space holds low spatial frequencies (contrast of large structures); edges and fine detail live in the periphery.',
        },
        {
          text: 'It shows only the centre of the brain, as if cropped.',
          why: 'Each point of k-space describes one spatial frequency of the whole image, not a location: the centre of k-space is not the centre of the image.',
        },
        {
          text: 'It folds onto itself, because the field of view is halved.',
          why: 'Wrap-around comes from spacing the lines further apart (skipping lines), not from limiting the extent of k-space.',
        },
        {
          text: 'It shows only edges, and the contrast between large regions is lost.',
          why: 'That is what keeping only the periphery does; the centre carries the contrast.',
        },
      ],
    },
  ],
  'bold-signal': [
    {
      q: 'Active neurons consume more oxygen, yet the BOLD signal goes up during activity. Why?',
      options: [
        {
          text: 'Oxyhemoglobin is paramagnetic, so the extra oxygen delivered to active tissue brightens the image.',
          why: 'Reversed: deoxyhemoglobin is paramagnetic and darkens T2*-weighted images; oxyhemoglobin is weakly diamagnetic, like tissue.',
        },
        {
          text: 'Active tissue stops using oxygen during the response, so deoxyhemoglobin falls.',
          why: 'Oxygen consumption does rise during activity; the signal goes up despite this, not because consumption stops.',
        },
        {
          text: 'Blood flow increases far more than oxygen consumption, so deoxyhemoglobin is washed out, T2* lengthens and the signal rises.',
          correct: true,
          why: 'Fresh oxygenated blood arrives faster than the extra oxygen is used, so venous blood leaves more oxygenated than at rest.',
        },
        {
          text: 'The increase in blood volume adds more hemoglobin, which strengthens the signal.',
          why: 'More blood volume on its own means more deoxyhemoglobin in the voxel, which tends to lower the signal; the rise comes from flow outpacing consumption.',
        },
      ],
    },
    {
      q: 'Older adults show smaller BOLD responses than young adults in motor cortex during the same finger-tapping task. What is the most cautious interpretation?',
      options: [
        {
          text: 'The difference may be vascular: baseline blood flow, vessel reactivity and medication change BOLD amplitude, so it does not by itself show less neural activity.',
          correct: true,
          why: 'BOLD depends on blood flow, volume and baseline physiology as well as neural activity, and these change with age; amplitudes across groups need care.',
        },
        {
          text: 'Older adults recruit fewer motor neurons for the same movement.',
          why: 'This is possible, but the BOLD difference alone cannot distinguish it from a difference in vascular physiology.',
        },
        {
          text: 'Older adults have more inhibition in motor cortex, which lowers BOLD.',
          why: 'Inhibitory activity also costs energy and can raise BOLD, and the vascular explanation has not been ruled out.',
        },
        {
          text: 'The difference must be neural, because vascular factors only affect the timing of the response, not its size.',
          why: 'Vascular factors change the amplitude of the response as well as its timing.',
        },
      ],
    },
    {
      q: 'Why is the echo time of a 3 T BOLD protocol around 30 ms rather than as short as possible?',
      options: [
        {
          text: 'The shortest TE gives the most signal, and therefore the largest BOLD effect.',
          why: 'At a very short TE the active and resting signals have not had time to decay differently, so the BOLD difference is near zero even though the signal is largest.',
        },
        {
          text: 'TE must be a fixed fraction of the TR.',
          why: 'TE and TR are set independently; TR governs T1 recovery, TE the T2* weighting.',
        },
        {
          text: 'The longest possible TE maximizes the BOLD difference, and 30 ms is the longest the scanner allows.',
          why: 'Beyond T2* so much signal has decayed that the absolute difference shrinks again; scanners allow much longer TEs.',
        },
        {
          text: 'The difference between active and resting signal grows with TE while the signal decays, so it is largest when TE is close to the tissue T2*.',
          correct: true,
          why: 'BOLD sensitivity is a trade-off between contrast build-up and signal loss; about 30 ms is the usual compromise at 3 T.',
        },
      ],
    },
  ],
  'neurovascular-coupling': [
    {
      q: 'Simultaneous recordings show a sustained BOLD response in an area whose spiking has returned to baseline, while its local field potential remains elevated. Is this a contradiction?',
      options: [
        {
          text: 'Yes: BOLD reflects spiking output, so the measurement must be faulty.',
          why: 'BOLD does not mainly reflect spiking output; this pattern is what Logothetis and colleagues observed at some recording sites.',
        },
        {
          text: 'No: BOLD follows synaptic input and local processing, reflected in field potentials, somewhat better than spiking output.',
          correct: true,
          why: 'Most of the energy budget goes to restoring ion gradients after synaptic activity, so BOLD can stay up while output spiking adapts.',
        },
        {
          text: 'No: BOLD simply lags spiking by a few seconds and will soon drop.',
          why: 'BOLD remained elevated together with the field potential throughout the stimulus; this is not a simple delay.',
        },
        {
          text: 'Yes: blood flow is triggered by oxygen shortage, which requires spiking.',
          why: 'Neurovascular coupling is mostly feedforward, driven by neural signalling rather than by an oxygen shortage.',
        },
      ],
    },
    {
      q: 'A drug selectively increases the activity of inhibitory interneurons in a region, reducing the firing of its output cells. What do you expect for the BOLD signal?',
      options: [
        {
          text: "It must decrease, because the region's output decreases.",
          why: 'BOLD does not track output; inhibitory synaptic activity also costs energy and drives blood flow.',
        },
        {
          text: 'It must stay the same, because excitation and inhibition cancel.',
          why: 'They do not cancel metabolically: both consume energy.',
        },
        {
          text: 'It cannot be predicted from the sign of the neural change: inhibitory activity also drives blood flow, so BOLD may even rise while output falls.',
          correct: true,
          why: 'The sign of the BOLD change does not identify the sign of the neural change, and a drug can also alter vessel reactivity directly.',
        },
        {
          text: 'It must decrease, because interneurons do not affect blood flow.',
          why: 'Inhibitory activity can increase blood flow; neurons and astrocytes release vasoactive signals during activity of either kind.',
        },
      ],
    },
    {
      q: 'One condition produces a deeper post-stimulus undershoot than another. Can you conclude that it causes more neural inhibition after the stimulus?',
      options: [
        {
          text: 'No: the undershoot has several possible origins, such as slow recovery of blood volume, sustained oxygen metabolism or reduced flow.',
          correct: true,
          why: 'Their relative contributions are still debated, so the undershoot is not a simple marker of inhibition.',
        },
        {
          text: 'Yes: the undershoot is the BOLD signature of post-stimulus neural suppression.',
          why: 'In the balloon model the undershoot arises from blood volume returning to baseline more slowly than flow, without any neural suppression.',
        },
        {
          text: 'Yes, provided the difference is statistically significant.',
          why: 'Significance shows that the difference is reliable, not what physiological process causes it.',
        },
        {
          text: 'No: the undershoot is a scanner artifact unrelated to physiology.',
          why: 'The undershoot is physiological; the question is which physiological process produces it.',
        },
      ],
    },
  ],
  hrf: [
    {
      q: 'Using the canonical HRF, children show smaller betas than adults in a region, but their averaged time courses peak about 1.5 s later with a similar height. What should you do?',
      options: [
        {
          text: 'Report that children have weaker responses; the canonical HRF is the standard.',
          why: 'The smaller betas come from a mismatch between the assumed and the true response shape, not necessarily from weaker responses.',
        },
        {
          text: 'Use a more flexible HRF model, such as adding temporal and dispersion derivatives or estimating the shape, because a mismatched canonical HRF lowers and biases amplitude estimates.',
          correct: true,
          why: 'Groups can differ in hemodynamics; a flexible model trades some bias for variance and avoids reading a shape difference as an amplitude difference.',
        },
        {
          text: "Shift the children's event onsets 1.5 s earlier so the canonical HRF fits.",
          why: 'This falsifies the timing of the events and assumes one fixed delay for every region and child; modelling the shape is the principled fix.',
        },
        {
          text: "Smooth the children's data more to match the adults.",
          why: 'Spatial smoothing does nothing about a temporal mismatch between the model and the response.',
        },
      ],
    },
    {
      q: 'A block design alternates 20 s task blocks with 4 s rest periods, and task is compared with rest. What is the main problem?',
      options: [
        {
          text: 'The rest periods are too short to give participants a break, so fatigue will dominate.',
          why: 'Fatigue may matter, but the main problem is in the measurement itself: the signal cannot return to baseline in 4 s.',
        },
        {
          text: 'Four seconds of rest contain too few volumes to estimate the baseline at any TR.',
          why: 'Even with a very short TR the problem would remain, because the BOLD response itself has not returned to baseline.',
        },
        {
          text: 'There is no problem, because convolution with the HRF separates task from rest.',
          why: 'Convolution predicts that the response barely falls during short rests, so the regressor hardly varies and task versus rest is estimated poorly.',
        },
        {
          text: "The response takes 10 s or more to return to baseline and then undershoots, so the 'rest' contains the tail of the previous block, shrinking or distorting the task-versus-rest difference.",
          correct: true,
          why: 'The undershoot lasts 10 s or more after a block; with short rests the baseline is partly undershoot.',
        },
      ],
    },
    {
      q: 'The last trial of a run occurs 2 s before the scanner stops. What is the consequence?',
      options: [
        {
          text: 'None, because the GLM is defined in continuous time and predicts the rest of the response.',
          why: 'The model can predict the response, but there are no data to fit it with; the trial is estimated from a small fraction of its response.',
        },
        {
          text: 'Only the last 2 s of neural activity are lost; the BOLD response is recorded in full.',
          why: 'Reversed: the neural activity happened, but its BOLD response, which lasts 20 to 30 s, falls mostly after the scan ended.',
        },
        {
          text: 'Its BOLD response, which lasts 20 to 30 s, is mostly not recorded, so that trial contributes little; keep scanning after the last trial.',
          correct: true,
          why: 'The response starts after 1 to 2 s and peaks around 5 s, so a scan that stops 2 s after the trial misses nearly all of it.',
        },
      ],
    },
  ],
  linearity: [
    {
      q: 'Condition A is presented with 1 s between trials and condition B with 5 s between trials. A has smaller betas per trial. What is the main concern?',
      options: [
        {
          text: 'At 1 s intervals responses add up less than the linear model predicts, so A is underestimated and the difference partly reflects spacing, not the conditions.',
          correct: true,
          why: 'Linearity holds approximately for events a few seconds apart but breaks down for events within a couple of seconds, so spacing is confounded with condition.',
        },
        {
          text: 'None: the GLM convolves each trial with the HRF, so spacing is fully accounted for.',
          why: 'Convolution assumes linear summation, which is exactly what fails at intervals of 1 to 2 s.',
        },
        {
          text: "B's betas are inflated, because slow designs overestimate responses.",
          why: 'Responses to events several seconds apart add up close to linearly; the departure is at short intervals.',
        },
        {
          text: 'The difference must come from neural adaptation, so it reflects cognition.',
          why: 'Part of the deviation is vascular and the two sources are hard to separate; either way spacing differs between conditions.',
        },
      ],
    },
    {
      q: 'Participants respond more slowly in the hard condition, but every trial is modelled as a 1 s event. The hard condition shows larger responses. Which alternative explanation must you rule out?',
      options: [
        {
          text: 'The hard condition engages more neurons per second.',
          why: 'That is the interpretation being tested, not an alternative to it.',
        },
        {
          text: 'The canonical HRF fits the hard condition better.',
          why: 'A shape mismatch is possible, but the obvious confound here is the longer time on task.',
        },
        {
          text: 'Longer neural activity sums to a larger BOLD response even at the same intensity; model trial durations, or reaction time as a parametric modulator.',
          correct: true,
          why: 'Under superposition, activity that lasts longer produces a larger response, so a timing difference can be read as a difference in activity.',
        },
        {
          text: 'Nonlinear saturation makes long trials look smaller, so the hard effect is underestimated.',
          why: 'Brief stimuli give relatively larger responses per second, but longer activity still gives a larger total response; the confound inflates the hard condition.',
        },
      ],
    },
    {
      q: 'When a second brief stimulus follows the first within 2 s, its response is smaller than that to an isolated stimulus. Where does this deviation from linearity come from?',
      options: [
        {
          text: 'Purely from the scanner: the signal cannot exceed a fixed ceiling.',
          why: 'The responses involved are a few percent of the signal, far from any scanner limit; the deviation is physiological.',
        },
        {
          text: 'Partly from neural adaptation and partly from nonlinear blood-flow and volume dynamics; fMRI measures their combined result.',
          correct: true,
          why: 'Neurons adapt to repeated stimulation, and flow and volume do not respond in proportion to their input, as the balloon model describes; the two are hard to separate.',
        },
        {
          text: 'Purely from the neurons; the vascular response is linear.',
          why: 'The vascular response is itself nonlinear, as the balloon model shows.',
        },
        {
          text: 'Purely from the vessels; neurons respond identically to repeated stimuli.',
          why: 'Neural adaptation to repeated stimuli is well established and is the basis of fMRI adaptation designs.',
        },
      ],
    },
  ],
} satisfies SectionQuizzes;
