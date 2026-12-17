import type { SectionQuizzes } from '../quiz';

export default {
  'design-types': [
    {
      q: 'You want to compare responses to items that participants later remember with items they later forget. Which design fits best?',
      options: [
        {
          text: 'A block design with blocks of remembered and blocks of forgotten items.',
          why: 'Whether an item will be remembered is only known after the scan, so the trials cannot be grouped into blocks in advance.',
        },
        {
          text: 'A slow event-related design with trials 15 s apart.',
          why: 'Trials could be sorted afterwards, but so few fit into a run that each memory bin would have very few trials.',
        },
        {
          text: 'A rapid event-related design with randomized order and jittered intervals.',
          correct: true,
          why: 'Rapid designs keep trial order unpredictable, fit many trials into a run and allow trials to be sorted after the fact by behaviour.',
        },
        {
          text: 'A mixed design with transient and sustained regressors.',
          why: 'Mixed designs separate task-level from trial-level processes; that is not the question here, and they need more scan time.',
        },
      ],
    },
    {
      q: 'In a mixed design, trials come every 2 s without jitter inside 30 s task blocks. You find a strong sustained (block) effect. What is the main caveat?',
      options: [
        {
          text: "With regularly spaced trials, the summed transient responses look almost like a block response, so the 'sustained' effect may simply be summed trial responses.",
          correct: true,
          why: 'Fixed short intervals make the transient regressor nearly a copy of the sustained one; jittered intervals and enough rest between blocks are needed to separate them.',
        },
        {
          text: 'Sustained effects are always artifacts of scanner drift.',
          why: 'Real sustained processes exist, such as maintaining a task set, and a well-designed mixed design can estimate them.',
        },
        {
          text: 'There is no caveat: both regressors were in the model, so each effect is estimated independently.',
          why: 'Including both does not help when they are nearly collinear: the estimates stay unbiased on average but vary too much to trust.',
        },
        {
          text: 'The blocks are too long, so the transient responses saturate.',
          why: 'Blocks of 20 to 40 s are a recommended default for mixed designs; the problem is the fixed trial spacing.',
        },
      ],
    },
    {
      q: 'A block design alternates 20 s blocks of hard and easy visual search, and hard blocks activate the frontal eye fields more. Besides the search process itself, what could explain the difference?',
      options: [
        {
          text: 'Nothing else: the conditions differ only in difficulty.',
          why: 'Conditions that differ in difficulty usually differ in more than the process of interest, and blocking lets those differences persist over a whole block.',
        },
        {
          text: 'Eye movements, time on task, arousal and attention can differ between blocks along with difficulty.',
          correct: true,
          why: 'These states come with blocking and also drive the BOLD signal; eye tracking, modelling reaction times or randomizing trial order reduces the confound.',
        },
        {
          text: 'The block length determines which regions respond.',
          why: 'Block length affects how efficiently a difference is detected, not which region shows it.',
        },
        {
          text: 'Hard blocks contain fewer trials, and fewer trials always increase the BOLD signal.',
          why: 'Fewer trials make an estimate noisier, not larger; there is no such rule.',
        },
      ],
    },
  ],
  'design-efficiency': [
    {
      q: 'A design presents one condition every 3 s at fixed intervals, without null events, and the contrast of interest is condition versus baseline. Its detection efficiency is very low. What fixes it?',
      options: [
        {
          text: 'Collect more runs with the same timing.',
          why: 'The regressor stays nearly constant and indistinguishable from the constant term; the problem is the timing, not the amount of data.',
        },
        {
          text: 'Shorten the TR to sample the response more often.',
          why: 'Sampling faster does not make the predicted response vary more over time, which is what efficiency depends on.',
        },
        {
          text: 'Use a longer high-pass filter cutoff.',
          why: 'Drift filtering is not the issue: a nearly constant regressor is confused with the constant term, whatever the filter.',
        },
        {
          text: 'Jitter the intervals between trials or replace 25 to 50% of trials with null events, so the predicted response fluctuates.',
          correct: true,
          why: 'Varying the timing makes the regressor rise and fall, restoring efficiency for condition-versus-baseline contrasts.',
        },
      ],
    },
    {
      q: 'Conditions A and B are randomly intermixed every 2 s, with no jitter and no null events. Which contrasts are well estimated?',
      options: [
        {
          text: 'Neither A − B nor A versus baseline.',
          why: 'A − B is still estimable, because the random alternation between A and B creates variance in the difference regressor.',
        },
        {
          text: 'Both, because the trials are randomized.',
          why: 'Randomizing the order helps A − B but not A versus baseline: together the trials still form a nearly constant regressor.',
        },
        {
          text: 'A − B is well estimated, but A and B versus baseline are poorly estimated.',
          correct: true,
          why: 'The alternation creates variance for the difference, while the sum of A and B is almost constant; a design optimal for one contrast can be poor for another.',
        },
        {
          text: 'A versus baseline is well estimated, but A − B is not.',
          why: 'Reversed: at short fixed intervals the condition-versus-baseline contrasts are the ones that collapse.',
        },
      ],
    },
    {
      q: 'A block design alternates 60 s of task with 60 s of rest (a 120 s period) and is analysed with the usual 128 s high-pass filter. What is the problem?',
      options: [
        {
          text: 'The task frequency is close to the filter cutoff and to the drift band, so much of the task signal is removed or confused with drift; blocks of 10 to 20 s would be more efficient.',
          correct: true,
          why: 'A 128 s cutoff suits block periods well below it; the cutoff should be at least twice the block period, and long blocks also share frequencies with drift.',
        },
        {
          text: 'None: longer blocks always give more detection power because the response fully saturates.',
          why: 'Detection peaks for blocks of roughly 10 to 20 s and falls for long blocks, as their signal moves towards the low frequencies of drift.',
        },
        {
          text: 'The high-pass filter only removes noise, so it cannot affect the task signal.',
          why: 'The filter removes all slow variance, including the slow part of the task signal when the task period approaches the cutoff.',
        },
        {
          text: 'The problem is nonlinear summation within long blocks.',
          why: 'Linear summation holds well within blocks of trials a few seconds apart; the problem here is the frequency of the design.',
        },
      ],
    },
  ],
  'baselines-confounds': [
    {
      q: 'A feedback screen follows only correct trials and is not modelled. Participants are correct more often in condition A than in B. What happens to the A − B contrast?',
      options: [
        {
          text: "Nothing: feedback comes after the trial, so it cannot affect the trial's estimate.",
          why: 'BOLD responses last many seconds, so the response to the feedback overlaps the trial regressors and is partly absorbed by them.',
        },
        {
          text: "It is biased towards A, because A's regressor absorbs more of the feedback response than B's.",
          correct: true,
          why: 'An unmodelled event tied more to one condition is absorbed into that condition and appears as a difference between conditions.',
        },
        {
          text: 'It only loses power: unmodelled events add noise but cannot create a difference.',
          why: 'That holds only when the event is unrelated to the conditions; here it is tied to A more than to B, so it biases the contrast.',
        },
        {
          text: 'It is unbiased, because unmodelled events only distort estimates relative to baseline.',
          why: 'That is true when the event follows A and B equally often; it is not when the event is tied to one condition.',
        },
      ],
    },
    {
      q: "A memory-encoding task is compared with rest, and the hippocampus shows no activation or even a 'deactivation'. What is a likely explanation?",
      options: [
        {
          text: 'The hippocampus is not involved in this kind of encoding.',
          why: 'A null effect against rest may reflect activity during rest rather than a lack of involvement in the task.',
        },
        {
          text: 'Hemodynamic responses in the hippocampus are negative by nature.',
          why: 'There is no such rule; whether a response looks negative depends on the baseline it is compared with.',
        },
        {
          text: 'The rest blocks were too long, so the signal drifted.',
          why: 'Drift is handled by the high-pass filter, and the same problem occurs with brief null trials in rapid designs.',
        },
        {
          text: 'Medial temporal activity is high during rest, when people remember and plan, which can cancel or reverse the task effect.',
          correct: true,
          why: 'Rest is not a neutral baseline; a low-level active baseline, such as judging the direction of arrows, avoids engaging the process under study.',
        },
      ],
    },
    {
      q: "To 'remove' the reaction-time confound, you orthogonalize the reaction-time regressor with respect to the condition regressor. What happens?",
      options: [
        {
          text: 'The condition regressor gets all the variance it shares with reaction time, so its estimate now includes the reaction-time effect: the confound is relabelled, not removed.',
          correct: true,
          why: "Orthogonalizing B with respect to A assigns their shared variance to A: A's estimate changes and B's does not.",
        },
        {
          text: 'The reaction-time effect is removed from the condition estimate.',
          why: 'Reversed: orthogonalizing reaction time with respect to the condition gives the shared variance to the condition.',
        },
        {
          text: 'The reaction-time estimate becomes zero.',
          why: "The reaction-time regressor's estimate does not change; only the condition estimate does.",
        },
        {
          text: 'Both estimates stay exactly as they were.',
          why: 'The condition estimate changes, because the shared variance is now assigned to it.',
        },
      ],
    },
  ],
  'compare-designs': [
    {
      q: 'The true HRF in your region peaks 2 s later than the canonical HRF, and you analyse with the canonical model. Which design loses the most detection power?',
      options: [
        {
          text: 'The block design, because its long blocks depend most on the exact HRF.',
          why: 'Reversed: a sustained block response looks similar whatever the timing of the HRF.',
        },
        {
          text: 'The event-related designs, because brief responses depend on the HRF shape, while a sustained block response hardly does.',
          correct: true,
          why: 'With a later-peaking HRF the event-related designs lose much more of their t-value than the block design.',
        },
        {
          text: 'All designs lose the same, because they use the same canonical HRF.',
          why: 'The loss depends on how much the predicted response depends on the HRF shape, which differs between designs.',
        },
        {
          text: 'None, because a 2 s shift is absorbed by the high-pass filter.',
          why: 'The high-pass filter removes slow drift; it does nothing about a mismatch in response timing.',
        },
      ],
    },
    {
      q: 'You need responses to individual, intermixed trial types in a patient group whose HRF is uncertain and in whom linear summation of overlapping responses is doubtful. Trial numbers are not limiting. Which design fits best?',
      options: [
        {
          text: 'A block design, for its detection power.',
          why: 'Blocks group trials, so trial types cannot be intermixed or sorted, and responses within a block still rely on linear summation.',
        },
        {
          text: 'A rapid event-related design with jitter, for the best shape estimation.',
          why: 'Rapid designs rely on overlapping responses adding up linearly, which is doubtful here.',
        },
        {
          text: 'A slow event-related design with trials 12 s or more apart.',
          correct: true,
          why: 'Responses barely overlap, so no linear summation is needed and the analysis is simple; its low efficiency matters less when trials are not limiting.',
        },
        {
          text: 'A mixed design, to separate sustained from transient activity.',
          why: 'A mixed design answers a different question, needs more scan time and still relies on summation of closely spaced trials.',
        },
      ],
    },
    {
      q: 'Participants name pictures aloud, which moves the head on each trial. Why is an event-related design better than a block design here?',
      options: [
        {
          text: 'The speech artifact occurs during the movement while the BOLD response arrives seconds later, so in an event-related design the two can be separated in time.',
          correct: true,
          why: 'In a block design, artifact and activation overlap throughout the block and cannot be told apart.',
        },
        {
          text: 'Event-related designs have more detection power, which overcomes the motion noise.',
          why: 'Block designs have more detection power; the advantage here is temporal separation of artifact and response.',
        },
        {
          text: 'Motion correction only works for event-related designs.',
          why: 'Realignment works in both, but it does not remove task-correlated intensity changes, which in a block design coincide with the task regressor.',
        },
        {
          text: 'Block designs cannot include speech tasks.',
          why: 'They can; the problem is that task-correlated motion is confounded with the condition.',
        },
      ],
    },
  ],
  localizers: [
    {
      q: 'You select voxels in which condition X responds more than baseline, then test X − Y in the same data within those voxels. Is the test valid?',
      options: [
        {
          text: 'Yes: the selection and the test use different contrasts, so they are independent.',
          why: 'Both contrasts contain the noise of X, so voxels selected for high X tend to show an inflated X − Y.',
        },
        {
          text: 'Yes, as long as the selection threshold is strict.',
          why: 'A stricter selection makes the bias larger, not smaller: selecting fewer voxels inflates the circular estimate further.',
        },
        {
          text: 'No: both contrasts share the noise in X, so voxels selected for high X also tend to show an inflated X − Y.',
          correct: true,
          why: 'Selection and test must be statistically independent; use separate localizer runs or split the data.',
        },
        {
          text: 'No, but only because the selection must also be corrected for multiple comparisons.',
          why: 'Correction for multiple comparisons does not remove the selection bias; independence does.',
        },
      ],
    },
    {
      q: "A face-selective effect is weak and blurred in a voxelwise group analysis after normalization, but strong when tested in each participant's own fusiform face area, defined with an independent localizer. What is the most likely reason?",
      options: [
        {
          text: 'The region lies in slightly different places in different brains, so the same template coordinates fall on different functional territory; per-participant ROIs compare people by function and involve far fewer tests.',
          correct: true,
          why: 'Anatomical variability blurs voxelwise group effects, and testing a few ROIs instead of thousands of voxels greatly increases power.',
        },
        {
          text: 'The localizer analysis is circular and inflates the effect.',
          why: 'The localizer is independent of the test data, so there is no noise-driven inflation.',
        },
        {
          text: 'Normalization destroys face-selective signals.',
          why: 'Normalization keeps the signals but aligns functional regions only imperfectly across people.',
        },
        {
          text: 'Group analyses always have less power than single-participant analyses.',
          why: 'Not in general; the gain here comes from aligning people by function and from testing fewer units.',
        },
      ],
    },
    {
      q: 'You have no separate localizer runs but want to test X − Y in face-responsive voxels defined from the main experiment. Which approach avoids circularity?',
      options: [
        {
          text: 'Select voxels using all runs with a strict threshold, then test X − Y in them.',
          why: 'Selection and test use the same data, and a strict threshold does not make them independent.',
        },
        {
          text: 'Take the peak voxel of the X − Y contrast and report its value.',
          why: 'Selecting the voxel with the largest test effect is the most circular choice possible; its value is inflated by noise.',
        },
        {
          text: 'Define the region on the group average of the same participants, then test each participant.',
          why: "The group map contains each participant's own noise, so selection and test are still not independent.",
        },
        {
          text: 'Define the region on odd runs and test on even runs, then swap and average.',
          correct: true,
          why: 'Split-half selection keeps the noise of the selection data independent of the noise of the test data.',
        },
      ],
    },
  ],
  'scan-time': [
    {
      q: 'Doubling the number of trials per participant from 60 to 120 barely increases the power of your group test. What is the most likely reason?',
      options: [
        {
          text: 'The extra trials tired participants, making their data noisier.',
          why: 'Fatigue can matter, but power levels off with more trials even without it; the reason is statistical.',
        },
        {
          text: 'True differences between participants now dominate the variance of the group mean; more trials cannot reduce them, but more participants would.',
          correct: true,
          why: 'Each participant estimate has variance from both sources; trials only shrink the within-participant part, so their benefit levels off.',
        },
        {
          text: 'Power depends only on the number of participants, never on trials.',
          why: 'When trial-to-trial noise is large or trials are few, adding trials is almost as effective as adding participants.',
        },
        {
          text: "The noise in each participant's estimate does not decrease with more trials.",
          why: 'It does decrease, roughly with the square root of the number of trials; it just stops mattering once between-participant variance dominates.',
        },
      ],
    },
    {
      q: 'After excluding error trials, patients have about 40 correct trials per condition and controls about 80. Patients show fewer significant voxels. What should you check first?',
      options: [
        {
          text: 'Nothing: fewer significant voxels shows reduced activation in patients.',
          why: 'Activation extent depends on the number of trials and the noise, so the comparison is confounded.',
        },
        {
          text: "Whether the patients' HRFs differ from the controls'.",
          why: 'Possible, but the more immediate confound is the difference in trial numbers.',
        },
        {
          text: "Whether more smoothing of the patients' data would equalize the maps.",
          why: 'Smoothing does not make up for the information missing from fewer trials.',
        },
        {
          text: 'The difference in trial counts: activation extent grows with the number of trials, so equalize, or model and report, trial numbers before interpreting extent.',
          correct: true,
          why: 'With fewer trials, fewer voxels reach significance even if the underlying activation is the same.',
        },
      ],
    },
    {
      q: 'You base a power analysis on the effect size reported by a small published study. What is the likely problem?',
      options: [
        {
          text: 'Effects from small studies are inflated by selection, so the power analysis will be optimistic and the planned sample too small.',
          correct: true,
          why: 'Effects that happened to be large were more likely to reach significance and be reported.',
        },
        {
          text: 'Published effects are usually underestimated because of strict correction for multiple comparisons.',
          why: 'Selection for significance inflates reported effects; it does not shrink them.',
        },
        {
          text: 'There is no problem, provided the published study used the same task.',
          why: 'Using the same task does not remove the selection bias in the reported effect size.',
        },
        {
          text: 'Effect sizes cannot be used for fMRI power analyses at all.',
          why: 'They can, preferably from pilot data or larger studies, with tools that account for the design and temporal autocorrelation.',
        },
      ],
    },
  ],
  'epi-parameters': [
    {
      q: 'At 3 T, going from 3 mm to 2 mm isotropic voxels divides the image signal by about 3.4, yet temporal SNR falls by much less. Why?',
      options: [
        {
          text: 'Smaller voxels contain less white matter, which compensates for the loss of signal.',
          why: 'Partial voluming changes what a voxel contains, but it does not explain why temporal SNR falls less than image SNR.',
        },
        {
          text: 'Thermal noise falls in proportion to voxel volume.',
          why: 'Thermal noise does not depend on the signal; its relative size grows as voxels shrink.',
        },
        {
          text: 'Physiological noise is proportional to the signal and is already a large part of the noise at 3 mm, so it shrinks along with the signal.',
          correct: true,
          why: 'Temporal SNR levels off once physiological noise dominates, so near that ceiling smaller voxels cost less temporal SNR than the loss of signal suggests.',
        },
        {
          text: 'Temporal SNR does not depend on voxel size at all.',
          why: 'It does: it rises with voxel size and then levels off; where thermal noise dominates, smaller voxels cost temporal SNR directly.',
        },
      ],
    },
    {
      q: 'Your study targets the amygdala and orbitofrontal cortex, and you consider lowering TE from 30 ms to 22 ms at 3 T. What is the trade-off?',
      options: [
        {
          text: 'A shorter TE keeps signal where T2* is short, near the sinuses, but lowers BOLD contrast in regions with longer T2*.',
          correct: true,
          why: 'BOLD contrast is largest when TE is close to the local T2*, so no single TE suits every region; TE should match the regions of interest.',
        },
        {
          text: 'A shorter TE increases BOLD contrast everywhere, at no cost.',
          why: 'Where T2* is long, a shorter TE moves away from the optimum and lowers BOLD contrast.',
        },
        {
          text: 'A shorter TE reduces geometric distortion but not dropout.',
          why: 'Reversed: distortion depends on the readout duration, while dropout grows with TE, so a shorter TE reduces dropout.',
        },
        {
          text: 'TE has no effect in short-T2* regions; only voxel size matters there.',
          why: 'TE matters most in short-T2* regions, where a long TE reads the signal after most of it has decayed.',
        },
      ],
    },
    {
      q: 'Without any acceleration, you reduce the voxel size from 3 mm to 2 mm while keeping whole-brain coverage. What happens to the protocol?',
      options: [
        {
          text: 'TR stays the same, but SNR drops.',
          why: 'TR grows too: each slice takes longer to read and more slices are needed to cover the brain.',
        },
        {
          text: 'TR, minimum TE and distortion all increase.',
          correct: true,
          why: 'A larger matrix needs a longer readout, which lengthens the minimum TE, the time per slice and the displacement along phase encoding, and more slices are needed.',
        },
        {
          text: 'Distortion decreases because smaller voxels sample the field more finely.',
          why: 'Distortion follows the readout duration; the longer readout lowers the bandwidth along phase encoding and increases displacement.',
        },
        {
          text: 'Only the number of slices changes; the readout and TE stay the same.',
          why: 'The in-plane matrix also grows, which lengthens the readout and the minimum TE.',
        },
      ],
    },
  ],
  acceleration: [
    {
      q: 'Raising the multiband factor from 1 to 4 shortens TR from 2 s to 0.5 s, giving four times as many volumes. How much more sensitive will a typical task GLM be?',
      options: [
        {
          text: 'Twice as sensitive, because the standard error falls with the square root of the number of volumes.',
          why: 'That assumes independent samples of equal quality; volumes 0.5 s apart share physiological noise, and each has less signal.',
        },
        {
          text: 'Four times as sensitive, one factor for each volume.',
          why: 'Sensitivity never scales linearly with the number of samples, and here the extra samples are partly redundant.',
        },
        {
          text: 'Less sensitive, because multiband carries a square-root-of-4 SNR penalty.',
          why: 'Multiband has no intrinsic square-root penalty because each slice still gets a full readout; its costs are the shorter TR, the g-factor and leakage.',
        },
        {
          text: 'Modestly more at best: each volume has less signal, closely spaced samples share physiological noise, and the g-factor adds noise.',
          correct: true,
          why: 'The gain in sensitivity is smaller than the gain in volumes and depends on the analysis; what a short TR buys reliably is better sampling of the HRF and of physiological noise.',
        },
      ],
    },
    {
      q: 'Why is in-plane acceleration (GRAPPA or SENSE, factor 2) used in almost all 3 T fMRI protocols?',
      options: [
        {
          text: 'To halve the TR.',
          why: 'In-plane acceleration shortens the readout but is mainly used against distortion and dropout, not for speed; multiband is what shortens TR.',
        },
        {
          text: 'To shorten the readout, which reduces distortion, T2* blurring and the minimum TE, at a cost of about the square root of 2 in SNR plus some g-factor noise.',
          correct: true,
          why: 'Skipping every other phase-encoding line halves the readout; at factor 2 the g-factor penalty is small with typical coils.',
        },
        {
          text: 'To increase SNR by acquiring more lines.',
          why: 'It acquires fewer lines, which costs SNR.',
        },
        {
          text: 'To remove the need for a field map.',
          why: 'It reduces distortion but does not remove it; a field map is still needed for correction.',
        },
      ],
    },
    {
      q: 'With multiband factor 6, you see weak activation in a distant slice, always at the same offset in the slice direction from strong visual-cortex activation. What is the most likely cause?',
      options: [
        {
          text: 'Slice leakage between simultaneously excited slices; use a leak-blocking reconstruction or a lower multiband factor.',
          correct: true,
          why: 'A weaker copy at a constant slice offset is the signature of imperfect slice separation, which grows with the acceleration factor.',
        },
        {
          text: 'Genuine long-range connectivity with visual cortex.',
          why: 'Real connectivity would not produce a copy at a fixed offset in the slice direction.',
        },
        {
          text: 'Draining veins carrying the signal downstream.',
          why: 'Draining veins displace signal by millimetres near the active tissue, not to a distant slice.',
        },
        {
          text: 'Head motion during the run.',
          why: 'Motion causes artifacts near edges and across the run, not a copy of an activation at a fixed slice offset.',
        },
      ],
    },
  ],
  'multi-echo': [
    {
      q: 'In multi-echo data (TEs of 13, 30 and 47 ms), an ICA component changes the signal by the same fraction at all three echoes. What kind of signal is it most likely to be?',
      options: [
        {
          text: 'BOLD, because it is present at every echo.',
          why: 'A BOLD change is present at every echo too, but its fractional size grows with TE.',
        },
        {
          text: 'BOLD from a region with very short T2*.',
          why: 'Whatever the T2*, a change in R2* produces a fractional change that grows linearly with TE.',
        },
        {
          text: 'Non-BOLD, such as head motion or inflow: a change in net magnetization scales all echoes equally.',
          correct: true,
          why: 'Changes in S0 have a TE-independent fractional effect, which ME-ICA uses to classify the component as non-BOLD.',
        },
        {
          text: 'Thermal noise, which ME-ICA always keeps.',
          why: 'Thermal noise is random and largely independent across echoes; it does not form a component with the same fractional change at every echo.',
        },
      ],
    },
    {
      q: 'In which study would multi-echo acquisition with optimal combination bring the largest gain over a single echo at TE 30 ms?',
      options: [
        {
          text: 'A study of value signals in ventromedial prefrontal and orbitofrontal cortex.',
          correct: true,
          why: 'T2* is short near the sinuses, so a single TE of 30 ms reads much of the signal after it has decayed; the early echoes keep it.',
        },
        {
          text: 'A study of a region whose T2* is close to 30 ms.',
          why: 'There a single TE of 30 ms is already near optimal, so combining echoes gains the least.',
        },
        {
          text: 'A study limited by TR, where a very short TR is the priority.',
          why: 'Each echo needs its own readout, lengthening the time per slice; when TR is the limit, single echo is usually preferable.',
        },
        {
          text: 'Any study, because the gain is the same everywhere.',
          why: "The gain depends on each voxel's T2*: it is largest where T2* is short and smallest where 30 ms is already close to optimal.",
        },
      ],
    },
    {
      q: 'Why should motion be estimated on one echo and the same transforms applied to all echoes, rather than realigning each echo separately?',
      options: [
        {
          text: 'Because later echoes contain no anatomical information.',
          why: 'Later echoes do contain the same anatomy, with lower signal.',
        },
        {
          text: 'Because realigning several echoes takes too long.',
          why: 'Computation time is not the reason; the problem is consistency between echoes.',
        },
        {
          text: 'Because motion affects only the first echo.',
          why: 'All echoes of a volume are acquired after the same excitation, with the head in the same position.',
        },
        {
          text: 'All echoes come from the same excitation and head position; separate estimates would differ through noise and contrast, misaligning the echoes.',
          correct: true,
          why: 'Misaligned echoes corrupt the voxelwise combination and the TE-dependence that ME-ICA relies on.',
        },
      ],
    },
  ],
  'field-maps': [
    {
      q: 'After the field map was acquired, the operator re-shimmed and moved the table before the BOLD runs. What is the consequence for distortion correction?',
      options: [
        {
          text: "None: the field map describes the head's anatomy, which has not changed.",
          why: 'A field map describes the magnetic field, which depends on the shim and on the position of the head in the scanner.',
        },
        {
          text: 'The map now describes a different field from the one during the BOLD runs, so the correction will be wrong.',
          correct: true,
          why: 'Field maps should be acquired after the final shim and close in time to the BOLD runs, with the participant in the same position.',
        },
        {
          text: 'Only the correction of dropout is affected.',
          why: 'Field maps never correct dropout; they correct displacement, and that is what goes wrong here.',
        },
        {
          text: 'The correction becomes more accurate, because the new shim is better.',
          why: 'A better shim may reduce the distortion itself, but the map no longer matches the field it is meant to correct.',
        },
      ],
    },
    {
      q: 'After distortion correction, the frontal lobe is displaced about twice as far as in the uncorrected images. What is the most likely cause?',
      options: [
        {
          text: 'The field map contains phase wraps.',
          why: 'Unwrapping failures cause local errors of several voxels, not a systematic doubling of the displacement.',
        },
        {
          text: 'Dropout in the frontal region.',
          why: 'Dropout is lost signal, not displacement, and does not depend on the correction.',
        },
        {
          text: 'The participant moved between runs.',
          why: 'Motion changes the field somewhat, but it does not systematically double the displacement.',
        },
        {
          text: 'The phase-encoding direction (for example j instead of j−) is wrong in the metadata, so the correction is applied in the wrong direction.',
          correct: true,
          why: 'Applying the displacement with the wrong sign adds to the distortion instead of removing it; check corrected images against the T1-weighted image.',
        },
      ],
    },
    {
      q: 'In one phase-encoding polarity, a frontal region is compressed into a few voxels; in the other polarity it is stretched out. Why can a reverse phase-encoding pair restore the region better than a single image corrected with a field map?',
      options: [
        {
          text: 'The stretched image keeps the spatial detail that the compressed one lost, so a joint restoration from both images can recover intensity in the compressed region.',
          correct: true,
          why: 'A single corrected image can only redistribute what it measured; the opposite polarity supplies the missing sampling.',
        },
        {
          text: 'Phase-difference field maps cannot measure the field near the sinuses.',
          why: 'They can, after unwrapping; the limit is in the single distorted EPI image, not in the field estimate.',
        },
        {
          text: 'The pair also corrects signal dropout.',
          why: 'Signal lost by dephasing is gone in both polarities; no field map restores it.',
        },
        {
          text: 'The pair is acquired with spin echo, which has no distortion.',
          why: 'Spin-echo EPI is distorted too; spin-echo pairs are preferred because they avoid dropout in the pair, not distortion.',
        },
      ],
    },
  ],
  'high-field': [
    {
      q: 'A 7 T gradient-echo BOLD laminar profile peaks at the cortical surface for a task thought to drive the middle layers. What is the best interpretation?',
      options: [
        {
          text: 'The task mainly drives superficial layers, contrary to the hypothesis.',
          why: 'The gradient-echo profile rises towards the surface whatever layer is active, so its peak cannot identify the active layer.',
        },
        {
          text: 'The voxels are too small to sample the middle layers.',
          why: 'Laminar work needs voxels of about 0.8 mm or smaller; small voxels are not the cause of the surface peak.',
        },
        {
          text: 'Gradient-echo BOLD is biased towards the surface by blood draining from deeper layers and pial veins, so the peak does not identify the active layer.',
          correct: true,
          why: 'Each depth adds blood drained from all deeper layers, and pial veins add a large signal on top; spin echo, VASO or differential designs are more specific.',
        },
        {
          text: 'Registration errors always place activation at the surface.',
          why: 'Misregistration shifts profiles, but not systematically towards the surface; the systematic bias is vascular.',
        },
      ],
    },
    {
      q: 'A pilot at 3 mm isotropic shows only a modest gain in temporal SNR at 7 T over 3 T. What should you conclude?',
      options: [
        {
          text: 'At 3 mm, physiological noise, which grows with the signal, dominates at 7 T; the advantage of the field appears with smaller voxels.',
          correct: true,
          why: 'Where thermal noise still matters (around 1 mm voxels), higher image SNR translates into a real gain in temporal SNR.',
        },
        {
          text: '7 T offers little for fMRI and is not worth using.',
          why: 'Comparing at a single, standard voxel size misses where 7 T pays off: smaller voxels.',
        },
        {
          text: 'The 7 T scanner is faulty: image SNR should translate directly into temporal SNR.',
          why: 'That holds only when thermal noise dominates; at 3 mm and 7 T physiological noise does.',
        },
        {
          text: 'Larger voxels at 7 T would recover the gain.',
          why: 'Larger voxels gain almost nothing, because physiological noise dominates even more.',
        },
      ],
    },
    {
      q: 'You map orientation columns at 7 T with gradient-echo BOLD. Which design reduces the draining-vein contribution?',
      options: [
        {
          text: 'Comparing each orientation against rest, to maximize the signal.',
          why: 'This maximizes the signal but keeps the whole draining contribution, which is common to all orientations.',
        },
        {
          text: 'Contrasting two conditions that both drive the region, such as two orientations.',
          correct: true,
          why: 'The draining contribution is largely common to both conditions, so it partly cancels in their difference.',
        },
        {
          text: 'Smoothing within the cortical sheet to boost SNR.',
          why: 'Smoothing destroys the columnar detail that high resolution was meant to capture and does not remove venous bias.',
        },
        {
          text: 'Using larger voxels so that veins are averaged with tissue.',
          why: 'Averaging does not remove the venous contribution, and larger voxels lose the columns.',
        },
      ],
    },
  ],
  'physio-recording': [
    {
      q: 'With a TR of 2 s, a colleague plans to remove cardiac noise by filtering out frequencies around 1 Hz. Why will this fail?',
      options: [
        {
          text: 'Cardiac noise is at about 0.1 Hz, not 1 Hz.',
          why: 'The heartbeat is around 1 Hz; it appears at a lower frequency only because it is undersampled.',
        },
        {
          text: 'The 1 Hz pulsation is above the Nyquist frequency (0.25 Hz), so it folds back to a low apparent frequency that depends on the exact heart rate.',
          correct: true,
          why: 'The aliased frequency is unpredictable and can land in the task band, so it must be modelled from a cardiac recording, for example with RETROICOR.',
        },
        {
          text: 'Filtering would also remove the task signal, which is near 1 Hz.',
          why: 'Task signals are far slower than 1 Hz; the problem is that the cardiac signal no longer appears at 1 Hz in the data.',
        },
        {
          text: 'Cardiac noise does not affect the BOLD signal at a TR of 2 s.',
          why: 'It does, especially in the brainstem and near large vessels; at a TR of 2 s it is simply aliased.',
        },
      ],
    },
    {
      q: 'A resting-state study without respiration recordings finds strong connectivity between default-mode regions. What is a specific concern?',
      options: [
        {
          text: 'Respiration only causes fast fluctuations, which the band-pass filter removes.',
          why: 'Slow changes in breathing depth, around 0.03 Hz, sit in the same band as resting-state fluctuations.',
        },
        {
          text: 'The heartbeat aliases specifically into the default-mode network.',
          why: 'Cardiac aliasing affects the signal broadly, strongest near vessels; the effect that specifically overlaps default-mode regions is the slow respiratory one.',
        },
        {
          text: 'Without recordings, physiological noise cannot be reduced at all.',
          why: 'Data-driven methods such as ICA-based denoising or CompCor remove some physiological noise, though less precisely.',
        },
        {
          text: 'Slow changes in breathing depth alter blood CO2 and produce BOLD changes below 0.1 Hz in regions overlapping the default-mode network, so regions can look connected because they respond alike to breathing.',
          correct: true,
          why: 'These fluctuations cannot be filtered out, only modelled from a respiration recording, and without a belt that option is lost.',
        },
      ],
    },
    {
      q: 'Your multiband protocol has a TR of 0.8 s. Does this remove the need for physiological recordings?',
      options: [
        {
          text: 'No: the cardiac signal is still aliased (that needs a TR below about 0.4 s), and slow breathing and heart-rate effects do not depend on TR at all.',
          correct: true,
          why: 'A short TR helps with respiration, which is now sampled properly, but cardiac aliasing remains and slow fluctuations still need recordings to model.',
        },
        {
          text: 'Yes: at 0.8 s both cardiac and respiratory signals are sampled properly and can be filtered.',
          why: 'Respiration is below the Nyquist frequency at 0.8 s, but the heartbeat, around 1 Hz, is not.',
        },
        {
          text: 'Yes, because multiband reconstruction removes physiological noise.',
          why: 'Multiband reconstruction separates slices; it does nothing to physiological fluctuations.',
        },
        {
          text: 'No, because short TRs make aliasing worse.',
          why: 'Shorter TRs reduce aliasing; 0.8 s is simply not short enough for the cardiac signal.',
        },
      ],
    },
  ],
  'structural-scans': [
    {
      q: 'You plan to analyse only functional data, in template space. Why do you still need a T1-weighted image of each participant?',
      options: [
        {
          text: 'Pipelines need it for quality control only.',
          why: 'It is central to the analysis itself, not only to quality control.',
        },
        {
          text: 'The T1-weighted image provides the baseline for the BOLD signal.',
          why: 'The BOLD baseline comes from the functional data; the T1-weighted image provides anatomy.',
        },
        {
          text: 'It replaces the field map for distortion correction.',
          why: 'Fieldmap-less correction is a last resort; the T1-weighted image does not measure the field and field maps are still needed.',
        },
        {
          text: 'EPI has weak grey-white contrast and distortion, so registration to the template, tissue segmentation and surfaces all go through the T1-weighted image.',
          correct: true,
          why: 'Functional runs are registered to the T1-weighted image and through it to the template; its segmentation also provides masks and nuisance signals.',
        },
      ],
    },
    {
      q: 'At 7 T, your MPRAGE images show white matter much brighter in some parts of the brain than in others, and segmentation fails. What is the most appropriate fix?',
      options: [
        {
          text: 'Lengthen the inversion time until the contrast improves.',
          why: 'TI sets the T1 contrast between tissues, not the smooth spatial bias from the receive and transmit fields.',
        },
        {
          text: 'Average two MPRAGE acquisitions.',
          why: 'Averaging improves SNR, but both images carry the same bias.',
        },
        {
          text: 'Use MP2RAGE, which combines two images at different inversion times in a ratio in which receive bias, proton density and T2* cancel, and transmit-field inhomogeneity largely does.',
          correct: true,
          why: 'MP2RAGE is the standard structural sequence at 7 T because it removes this intensity bias.',
        },
        {
          text: 'Smooth the image heavily before segmentation.',
          why: 'Smoothing blurs tissue boundaries and leaves the bias in place.',
        },
      ],
    },
    {
      q: "A participant's T1-weighted scan was acquired on a different day from the functional runs. What does this imply?",
      options: [
        {
          text: 'Registration to the T1-weighted image still works, but field maps must come from the functional session.',
          correct: true,
          why: 'Anatomy does not change between days, but the magnetic field depends on head position and shim, so the field map must match the functional runs.',
        },
        {
          text: 'The functional data cannot be registered to this T1-weighted image.',
          why: 'Registration estimates the transformation between the two images, so a different session is not a problem for it.',
        },
        {
          text: 'The field map can come from the T1-weighted session too, since the anatomy is the same.',
          why: 'The field differs between sessions, so a field map from another day describes the wrong field.',
        },
      ],
    },
  ],
  'formats-bids': [
    {
      q: 'The scanner sent a trigger for every volume, and stimulus onsets were logged relative to the first trigger. After conversion you discard the first 4 volumes (TR 2 s) as dummy scans. What must you do with the onsets in the events file?',
      options: [
        {
          text: 'Nothing: BIDS onsets are always relative to the first trigger.',
          why: 'Onsets are relative to the first volume in the file, which is no longer the first triggered volume.',
        },
        {
          text: 'Subtract 8 s (4 volumes of 2 s), because onsets must be relative to the first volume that is kept.',
          correct: true,
          why: 'Discarding volumes after conversion moves time zero; the onsets must move with it.',
        },
        {
          text: 'Add 8 s to account for the discarded time.',
          why: 'Wrong direction: time zero moved later, so onsets become smaller, not larger.',
        },
        {
          text: 'Divide the onsets by the TR, because BIDS uses volumes as units.',
          why: 'BIDS onsets and durations are in seconds.',
        },
      ],
    },
    {
      q: 'fMRIPrep ran without errors on your BIDS dataset, but the outputs show no distortion correction even though field maps were acquired. What is the most likely cause?',
      options: [
        {
          text: 'fMRIPrep does not support distortion correction.',
          why: 'It does, with field maps or reverse phase-encoding pairs, when they are linked to the runs.',
        },
        {
          text: 'The field maps have a lower resolution than the BOLD runs.',
          why: 'Field maps are often coarser than the BOLD runs and are resampled; that would not make the pipeline skip them.',
        },
        {
          text: 'The BOLD runs were not defaced.',
          why: 'Defacing concerns anatomical images shared publicly; it has nothing to do with distortion correction.',
        },
        {
          text: 'The field maps are not linked to the runs (IntendedFor, or B0FieldIdentifier and B0FieldSource), so the pipeline silently skips them.',
          correct: true,
          why: 'Unlinked field maps are ignored without an error; add the links and validate the dataset.',
        },
      ],
    },
    {
      q: 'You receive NIfTI files exported directly by the scanner, with no JSON sidecars. What is the main risk?',
      options: [
        {
          text: 'Parameters needed for preprocessing, such as slice timing, phase-encoding direction and total readout time, are missing; reconvert the original DICOMs with dcm2niix.',
          correct: true,
          why: 'The NIfTI header holds little acquisition detail; dcm2niix extracts these fields from the DICOM headers into the sidecars.',
        },
        {
          text: 'Analysis software cannot open them; they must be converted back to DICOM.',
          why: 'NIfTI is the format analysis software expects; the problem is missing metadata, not the format.',
        },
        {
          text: 'There is no risk: the NIfTI header contains all acquisition parameters.',
          why: 'The header stores dimensions, voxel sizes, TR and the affine transforms, but most acquisition details are not in it.',
        },
        {
          text: 'Only the TR is missing; set it by hand and proceed.',
          why: 'The TR is in the NIfTI header; it is slice timing, phase-encoding polarity and readout time that are missing.',
        },
      ],
    },
  ],
  'compare-protocols': [
    {
      q: 'A resting-state study at 3 T focuses on the amygdala and ventromedial prefrontal cortex. Which protocol fits best?',
      options: [
        {
          text: 'Single-band 3 mm at TE 30 ms, for its highest temporal SNR.',
          why: 'It leads in typical cortex, but thick slices and a TE of 30 ms lose much of the signal where T2* is short.',
        },
        {
          text: 'High-resolution multiband at 2 mm without in-plane acceleration.',
          why: 'It has low temporal SNR per voxel and a long readout with large distortion, and does nothing for short-T2* regions.',
        },
        {
          text: 'Multiband multi-echo EPI, with a short first echo, thinner slices and ME-ICA denoising.',
          correct: true,
          why: 'The early echo and thinner slices keep signal where T2* is short, and separating BOLD from non-BOLD components helps resting-state data.',
        },
        {
          text: '7 T submillimetre EPI over a slab.',
          why: 'Distortion and dropout are larger at 7 T, and slab coverage serves layers and columns, not whole-brain networks.',
        },
      ],
    },
    {
      q: 'Protocol A (3 mm, single-band) has higher temporal SNR per voxel than protocol B (2 mm, multiband). What can you conclude?',
      options: [
        {
          text: "Only that A's larger voxels have more signal each; they also mix tissues and neighbouring regions, so B may suit questions about finer detail.",
          correct: true,
          why: 'Temporal SNR per voxel does not reward spatial detail; the right protocol depends on the spatial scale of the question, and smoothing narrows the difference.',
        },
        {
          text: 'A is the better protocol for every study.',
          why: 'A is coarse and fails in short-T2* regions; no protocol is best for everything.',
        },
        {
          text: 'B is faulty: multiband should not lower temporal SNR.',
          why: 'Smaller voxels and a shorter TR lower temporal SNR per voxel by design.',
        },
        {
          text: 'B will give more significant results because it has more volumes.',
          why: 'Closely spaced volumes share physiological noise and each has less signal; gains for standard task GLMs are modest and inconsistent.',
        },
      ],
    },
    {
      q: 'At 3 T, an unaccelerated 2 mm multiband protocol shows more distortion than a 3 mm single-band protocol. Why?',
      options: [
        {
          text: 'Exciting several slices at once displaces each of them.',
          why: 'Multiband changes how many slices are excited together and so shortens TR; distortion is set by the in-plane readout.',
        },
        {
          text: 'The larger in-plane matrix lengthens the readout and lowers the bandwidth along phase encoding; multiband shortens TR but not the readout.',
          correct: true,
          why: 'Only in-plane acceleration shortens the readout, which is why accelerated protocols such as multi-echo show less distortion.',
        },
        {
          text: 'Shorter TRs increase distortion.',
          why: 'TR does not set distortion; the readout duration does.',
        },
        {
          text: 'Smaller voxels always have more distortion, whatever the readout.',
          why: 'With in-plane acceleration the readout, and so the distortion, can be reduced even at small voxel sizes.',
        },
      ],
    },
  ],
} satisfies SectionQuizzes;
