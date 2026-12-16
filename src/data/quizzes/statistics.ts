import type { SectionQuizzes } from '../quiz';

export default {
  'multiple-comparisons': [
    {
      q: 'A student thresholds a whole-brain group map at p < .001 uncorrected and finds three compact blobs. They argue that noise would give scattered single voxels, so the blobs must be real. What is wrong with this reasoning?',
      options: [
        {
          text: 'Nothing: contiguous suprathreshold voxels are very unlikely under the null, so blobs are good evidence of an effect.',
          why: 'Smooth data make neighbouring tests err together, so false positives in null maps also come as blobs; contiguity alone is not evidence.',
        },
        {
          text: 'The data are smooth, so false positives come in blobs too, and p < .001 uncorrected controls no error rate over the whole map.',
          correct: true,
          why: 'The family-wise error of an uncorrected threshold depends on the number of tests and the smoothness and is often high; random splits of real participants show blob-like false positives.',
        },
        {
          text: 'The threshold is too strict, so the blobs are the few voxels with the largest effects and the rest of the effect was missed.',
          why: 'Strictness is not the issue here: p < .001 is stricter than p < .05 but still gives no known control of false positives over tens of thousands of tests.',
        },
        {
          text: 'Uncorrected thresholds are fine for blobs; correction is only needed when single voxels are reported.',
          why: 'Any claim about where an effect is in the map involves all the tests; cluster-level claims need their own corrected inference, not an uncorrected voxel threshold.',
        },
      ],
    },
    {
      q: 'You expect a contrast to activate many regions and are willing to accept that a small share of your detections are false, in exchange for sensitivity. Which error rate fits this goal?',
      options: [
        {
          text: 'The per-test error rate at p < .05, since it treats every voxel the same.',
          why: 'An uncorrected threshold controls only the rate at each location; with tens of thousands of tests it gives many false positives and no bound on their share.',
        },
        {
          text: 'The family-wise error rate, because it is the only rate that is valid in smooth data.',
          why: 'FWE is valid but asks for no false positive anywhere, which is stricter than the stated goal and costs sensitivity when many true effects exist.',
        },
        {
          text: 'The false discovery rate, the expected share of false positives among the locations declared active.',
          correct: true,
          why: 'FDR tolerates some false positives as long as they are a small share of detections, and is more sensitive than FWE when there are many true effects.',
        },
      ],
    },
    {
      q: 'After FWE correction, nothing survives in the amygdala, and the authors write that the amygdala is not involved in the task. How should this be read?',
      options: [
        {
          text: 'As stated: a corrected test with no survivors shows the effect there is absent.',
          why: 'A correction trades sensitivity for error control; a non-significant result is absence of evidence, not evidence of absence.',
        },
        {
          text: 'The claim would be supported if they repeated the test at p < .001 uncorrected and still found nothing there.',
          why: 'A lenient threshold that still finds nothing is suggestive, but it still cannot establish absence, and it says nothing about how large an effect the study could detect.',
        },
        {
          text: 'The claim is unsupported: correction lowers sensitivity, so a missing effect may be real but undetected; evidence for no effect needs, for example, a Bayesian analysis or an equivalence test.',
          correct: true,
          why: 'Failing to reject the null does not support it; quantifying evidence for the null needs methods built for it, and unthresholded maps let readers judge effects just below threshold.',
        },
      ],
    },
  ],
  'voxelwise-fwe': [
    {
      q: 'Why is a Bonferroni correction over 50 000 voxels much stricter than needed for a map smoothed with an 8 mm kernel?',
      options: [
        {
          text: 'Smoothing makes neighbouring voxels nearly copies of each other, so the map holds far fewer effective independent tests than voxels.',
          correct: true,
          why: 'Bonferroni assumes nothing about dependence; with positively correlated tests the maximum of the map is lower than for independent tests, so the Bonferroni threshold is conservative.',
        },
        {
          text: 'Smoothing lowers the variance of the noise, so the t values become smaller and a lower threshold is enough.',
          why: 'The threshold is about the null distribution of the maximum statistic, not the scale of the data; t values are already standardized.',
        },
        {
          text: 'Bonferroni is only valid for independent tests, so on smooth maps it does not control the family-wise error.',
          why: 'Bonferroni controls the FWE under any dependence; the problem is that it is too strict, not that it is invalid.',
        },
      ],
    },
    {
      q: 'You analyse data with almost no smoothing (FWHM about one voxel) and find that the random field theory threshold is higher than the Bonferroni threshold. What is the best response?',
      options: [
        {
          text: 'Report the RFT threshold anyway; a higher threshold is always the safer choice.',
          why: 'It is valid but needlessly insensitive; when a better valid method exists there is no reason to throw away power.',
        },
        {
          text: 'Smooth the data more until RFT gives a lower threshold, since smoothing should be chosen to satisfy RFT.',
          why: 'Smoothing should match the expected size of the effect; smoothing only to meet RFT assumptions blurs small effects.',
        },
        {
          text: 'This signals a bug: RFT always gives a lower threshold than Bonferroni because it accounts for correlation.',
          why: 'RFT approximates a continuous field and is accurate only when the data are smooth relative to the voxel size; for rough data it is known to be stricter than Bonferroni.',
        },
        {
          text: 'Use a permutation maximum statistic (or Bonferroni), because RFT needs the map to be smooth relative to the voxel size and is conservative for rough data.',
          correct: true,
          why: 'RFT assumes an FWHM of at least about three voxels; permutation adapts to whatever smoothness the data have, with fewer assumptions.',
        },
      ],
    },
    {
      q: 'For an RFT correction, a colleague enters the 6 mm kernel they applied as the smoothness of the map. What is the consequence?',
      options: [
        {
          text: 'None: the applied kernel defines the smoothness of the map exactly.',
          why: 'The data have intrinsic smoothness before filtering, so the residuals are smoother than the applied kernel alone.',
        },
        {
          text: 'The smoothness is underestimated, the resel count is overestimated, and the threshold is conservative; RFT needs the smoothness estimated from the residuals.',
          correct: true,
          why: 'Fewer FWHM per voxel means more resels and a higher threshold; RFT should use the smoothness of the standardized residuals, which is larger than the kernel.',
        },
        {
          text: 'The smoothness is overestimated, so the threshold is too low and false positives are inflated.',
          why: 'The residual smoothness is larger than the kernel, not smaller, so using the kernel errs in the conservative direction.',
        },
      ],
    },
  ],
  'cluster-inference': [
    {
      q: "A paper reports a significant cluster (FWE p = .01, CDT p < .001) of 3,700 mm² spanning nine atlas regions, and describes its peak in lateral occipital cortex as 'the significant locus of the effect'. What can the cluster test actually support?",
      options: [
        {
          text: 'That every vertex in the cluster shows the effect, because the whole cluster passed the test.',
          why: 'Cluster-level FWE says the cluster is unlikely under the null as a whole; it does not make each of its vertices significant.',
        },
        {
          text: "That the peak vertex is significant, since the peak drives the cluster's size.",
          why: 'Size, not height, is tested; the peak is just the largest value inside a region whose significance belongs to the cluster.',
        },
        {
          text: 'That there is signal somewhere in the cluster; no particular vertex, including the peak, is shown to be significant.',
          correct: true,
          why: 'This is the low spatial specificity of cluster-extent inference: a large cluster spanning several regions only says that at least one of its vertices differs.',
        },
      ],
    },
    {
      q: 'Why did parametric cluster thresholds (random field theory or Gaussian-noise simulations) give inflated false-positive rates in real null data, especially with a cluster-forming threshold of p < .01?',
      options: [
        {
          text: 'The real noise had heavier long-range spatial correlation than the assumed Gaussian shape, which makes large chance clusters more common, and large clusters dominate at liberal thresholds.',
          correct: true,
          why: 'Eklund and colleagues traced the invalid cluster inferences mainly to non-Gaussian autocorrelation functions; liberal thresholds form large clusters where that tail matters most.',
        },
        {
          text: 'The smoothness was estimated too high, so the extent thresholds were set too large.',
          why: 'An overestimated smoothness would make the parametric threshold more conservative, not more lenient; the problem was the assumed shape of the correlation.',
        },
        {
          text: 'The participants were not exchangeable, which breaks every cluster method including permutation.',
          why: 'The permutation test gave nominal false-positive rates for two-sample tests on the same data (one-sample tests were close to nominal); the failure was specific to the parametric assumptions.',
        },
        {
          text: 'Voxel-wise and cluster-wise inference both failed, because random field theory is invalid in fMRI.',
          why: 'Parametric voxel-wise inference was conservative in that study, not invalid; it was the cluster-level parametric thresholds that failed.',
        },
      ],
    },
    {
      q: 'You ran cluster inference at CDTs of p < .01, .001 and .0001 and plan to report the one with the most significant clusters. Why is this a problem?',
      options: [
        {
          text: 'Each CDT is a different test; choosing among them after seeing the results inflates false positives, so the CDT must be fixed in advance (or use TFCE, which needs no CDT).',
          correct: true,
          why: 'The CDT is an analysis decision to declare and justify beforehand; TFCE avoids the choice by integrating over all thresholds.',
        },
        {
          text: 'It is not a problem, because each CDT controls the family-wise error rate on its own.',
          why: 'Each CDT is valid alone, but picking the best of several tests after seeing them inflates the error rate across the choices.',
        },
        {
          text: 'Only the strictest CDT gives valid results, so the others should be discarded rather than compared.',
          why: 'With a permutation null all CDTs are valid; they detect different kinds of effects (broad and weak against small and strong), which is why the choice must be made beforehand.',
        },
      ],
    },
  ],
  tfce: [
    {
      q: 'What is the main advantage of TFCE over cluster-extent inference?',
      options: [
        {
          text: 'Its scores follow a known distribution, so no permutation is needed.',
          why: 'TFCE scores have no known null distribution; inference is by permutation of the maximum TFCE value.',
        },
        {
          text: 'It removes the need to choose a cluster-forming threshold, and gives a corrected result at every vertex.',
          correct: true,
          why: 'TFCE integrates cluster extent and height over all thresholds, so there is no CDT, and each vertex gets its own FWE-corrected p value.',
        },
        {
          text: 'It has no free parameters, so it removes every arbitrary choice from the analysis.',
          why: 'The extent and height exponents E and H set the balance between broad and sharp effects; the choice moves into them and they should be fixed in advance.',
        },
        {
          text: 'It localizes effects more precisely than vertex-wise max-t correction.',
          why: 'Vertex-wise max-t gives the strongest localization claim; TFCE borrows support from neighbours, so it is more sensitive to extended effects but less specific.',
        },
      ],
    },
    {
      q: 'A vertex with a modest t value is significant after TFCE with FWE correction. How should this be interpreted?',
      options: [
        {
          text: 'It is a strong local effect, since TFCE corrects each vertex for the whole brain.',
          why: 'TFCE controls the family-wise error, but the score at a vertex includes the extent of the surrounding suprathreshold region, so the significance is not purely local.',
        },
        {
          text: 'It is probably a false positive, because a vertex with a small t cannot be significant under FWE control.',
          why: 'FWE is controlled on the TFCE map, not the t map; within a broad effect a vertex with a small t can legitimately exceed the permutation threshold.',
        },
        {
          text: 'It may owe its score largely to its neighbours: it lies within a broad, moderate effect that accumulated spatial support.',
          correct: true,
          why: 'TFCE rewards extended effects, so a significant vertex supports a claim about the region it belongs to more than about that vertex itself.',
        },
      ],
    },
    {
      q: 'You raise the extent exponent E from 1 to 2 for a surface analysis. What do you expect?',
      options: [
        {
          text: 'Broad, extended effects get more weight relative to sharp, narrow peaks.',
          correct: true,
          why: 'E weights the extent of the island at each level, so a larger E favours broad plateaus; a larger H would instead favour high peaks.',
        },
        {
          text: 'Sharp, narrow peaks get more weight relative to broad effects.',
          why: 'That is what a larger H (or a smaller E) does; raising E increases the influence of extent.',
        },
        {
          text: 'Nothing changes in which vertices are significant, because permutation makes TFCE invariant to its parameters.',
          why: 'Permutation makes decisions invariant to monotone rescaling of the TFCE scale, but E and H change the transform itself and hence what is found.',
        },
      ],
    },
  ],
  permutation: [
    {
      q: 'You compare patients with controls by shuffling group labels, but the patients moved much more in the scanner and their maps are more variable. What is the concern?',
      options: [
        {
          text: 'None: permutation tests make no assumptions, so any difference between the groups is handled automatically.',
          why: 'Permutation has weak assumptions, not none; it needs the rearranged data sets to be equally likely under the null.',
        },
        {
          text: 'The test only loses power, because extra variance makes the observed t smaller.',
          why: 'The problem is validity, not just power: with unequal variance or a confound, shuffled data no longer reproduce the null distribution of the real data.',
        },
        {
          text: 'Shuffling assumes the groups are exchangeable under the null; a difference in variance or in a confound such as motion breaks this, so the test is no longer exact.',
          correct: true,
          why: 'Exchangeability is the key assumption of relabelling; check variances, consider variance groups or a Welch-type statistic, and model confounds properly.',
        },
        {
          text: 'Shuffling labels is wrong for two groups; sign flipping should be used instead.',
          why: 'Sign flipping is for one-sample or paired tests; relabelling is the right scheme for two groups, provided they are exchangeable.',
        },
      ],
    },
    {
      q: "You ran 1000 permutations and the peak's FWE-corrected p value is 0.001. A co-author wants to write p < .0001. What should you tell them?",
      options: [
        {
          text: '0.001 is the smallest p value 1000 permutations can give, so the true p may be smaller, but claiming a smaller value requires many more permutations.',
          correct: true,
          why: 'With N permutations the smallest attainable p is 1/(N + 1), because the observed arrangement is counted; resolution below that needs more rearrangements.',
        },
        {
          text: 'Permutation p values are exact, so 0.001 is the true p value and cannot be revised.',
          why: 'The p value is bounded below by 1/(N + 1) and carries Monte Carlo error; it is a floor set by the number of permutations, not the true value.',
        },
        {
          text: 'They can write p < .0001, because no permutation exceeded the observed statistic.',
          why: 'Not exceeding the observed value in 1000 permutations only supports p of about 1/1001; smaller claims are not resolved by this run.',
        },
      ],
    },
    {
      q: 'Why does a permutation test record the maximum statistic over the brain in each rearrangement?',
      options: [
        {
          text: 'To speed up computation by storing one number instead of a whole map.',
          why: 'Storing one number is a side benefit; the reason is that the distribution of the maximum is what family-wise error control requires.',
        },
        {
          text: 'To control the false discovery rate, since the maximum identifies the most likely true positive.',
          why: 'The maximum statistic gives family-wise error control, not FDR; FDR uses the whole sorted list of p values.',
        },
        {
          text: 'Because the maximum is less affected by outlying participants than the voxel-wise statistic.',
          why: 'The maximum is if anything sensitive to extremes; it is used because it bounds the chance of any false positive in the map.',
        },
        {
          text: 'Because a threshold that the null maximum exceeds in only 5 % of rearrangements controls the family-wise error, and it adapts to the smoothness and dependence of the data.',
          correct: true,
          why: 'Controlling the FWE is the same as knowing the null distribution of the largest statistic; permutation estimates it directly, without assumptions about smoothness.',
        },
      ],
    },
  ],
  fdr: [
    {
      q: 'A map is thresholded with Benjamini-Hochberg at q = 0.05. Which statement is correct?',
      options: [
        {
          text: 'Each significant voxel has a 5 % chance of being a false positive.',
          why: 'FDR is an average share of false detections over repeated experiments, not a probability attached to each voxel.',
        },
        {
          text: 'There is at most a 5 % chance that the map contains any false positive.',
          why: 'That is family-wise error control; with real effects present, an FDR map usually contains some false positives.',
        },
        {
          text: 'In this particular map, at most 5 % of the significant voxels are false.',
          why: 'FDR is an expectation: in any one map the share of false detections can be above or below q.',
        },
        {
          text: 'On average over experiments, about 5 % or fewer of the voxels declared active are false positives.',
          correct: true,
          why: 'BH controls the expected share of false positives among detections at q (more precisely at q times the share of true nulls).',
        },
      ],
    },
    {
      q: 'Two studies both use Benjamini-Hochberg at q = 0.05. Study A has strong, widespread effects; study B has weak, sparse ones. Study A ends up with a much more lenient p threshold. Why?',
      options: [
        {
          text: 'BH adapts to the data: the more small p values there are, the later the sorted p values cross the rising line, so the threshold becomes more lenient.',
          correct: true,
          why: 'BH compares the k-th smallest p value with qk/m; many true effects push the crossing to a higher rank, while with nothing to find it reduces to Bonferroni-like strictness.',
        },
        {
          text: 'Study A must have used fewer voxels, since the BH threshold depends only on the number of tests.',
          why: 'The number of tests enters the threshold, but so do all the p values; that is why the same q gives different thresholds in different studies.',
        },
        {
          text: 'Study A must have made an error, because the same q should give the same threshold in every study.',
          why: 'A data-dependent threshold is how BH works, not an error; this is why FDR thresholds cannot be compared across studies.',
        },
      ],
    },
    {
      q: 'A voxel-wise FDR map at q = 0.05 shows a large activation and a small isolated blob elsewhere. Can the small blob be reported as a discovery in its own right?',
      options: [
        {
          text: 'Yes: every voxel in it passed FDR, so the blob is controlled like any other detection.',
          why: 'Voxel-wise FDR counts voxels, not blobs; a whole false blob can survive as long as it is small compared with the true detections.',
        },
        {
          text: 'No: voxel-wise FDR does not control the rate of false clusters, so a small false blob can survive alongside large true ones; cluster-level or topological FDR addresses this.',
          correct: true,
          why: 'Because the signal is spatially continuous, FDR over voxels is not FDR over activations; Chumbley and Friston proposed controlling the FDR of clusters instead.',
        },
        {
          text: 'Only if the large activation is removed and BH rerun, which gives the blob a fair test.',
          why: 'Removing regions after seeing the results changes the search space based on the data; the mask should be fixed in advance.',
        },
      ],
    },
  ],
  'compare-corrections': [
    {
      q: 'On the same data, cluster inference at a cluster-forming threshold of p < .01 finds most of a known group difference, while permutation max-t finds under a fifth of it. Both keep false positives near 5 %. What is the right conclusion?',
      options: [
        {
          text: 'Cluster inference is simply the better method and should replace max-t.',
          why: 'The methods answer different questions; higher sensitivity here comes with a weaker claim, not for free.',
        },
        {
          text: 'Max-t must be miscalibrated, since a valid method should find as much as any other valid method.',
          why: 'Valid only means false positives are controlled; valid methods can differ several-fold in sensitivity depending on what they claim.',
        },
        {
          text: 'Cluster inference must be inflating false positives, since it finds so much more.',
          why: 'With a permutation null its family-wise error stayed near nominal; the difference lies in what a significant result means, not in error control.',
        },
        {
          text: 'The cluster method gains sensitivity by claiming less: a significant cluster only says that something inside it is active, while max-t says which vertices are.',
          correct: true,
          why: 'Sensitivity comes from what you give up; the right method follows from the claim you need, chosen before seeing the data.',
        },
      ],
    },
    {
      q: 'You need to report coordinates of locations that are themselves active, and you expect a focal, strong effect. Which whole-brain approach fits best?',
      options: [
        {
          text: 'Permutation max-t (vertex- or voxel-wise FWE).',
          correct: true,
          why: 'It gives exact FWE control with the strongest spatial claim: each significant location is itself active, and focal strong effects are what it detects well.',
        },
        {
          text: 'Cluster-extent inference with a cluster-forming threshold of p < .01.',
          why: 'A significant cluster only says that some location inside it is active, so it cannot support claims about specific coordinates.',
        },
        {
          text: 'FDR at q = 0.05, because it is the most sensitive correction.',
          why: 'FDR suits lists of candidates when many effects are expected; it accepts a share of false locations and does not control the chance of any false positive.',
        },
        {
          text: 'p < .001 uncorrected, since focal strong effects pass it easily.',
          why: 'It controls no error rate over the map; on random relabellings of real data it gave at least one false positive in 23 to 37 % of runs.',
        },
      ],
    },
    {
      q: 'A whole-brain analysis with a valid correction finds little. Which next step is most likely to increase sensitivity without compromising validity?',
      options: [
        {
          text: 'Collect more participants, or test a region that was fixed before seeing the data.',
          correct: true,
          why: "Sample size raised every method's sensitivity most, and restricting the search to a prior region helps more than switching between correction methods.",
        },
        {
          text: 'Try several corrections and report the one that finds the most.',
          why: 'Choosing the method after seeing the results inflates false positives; the correction must be chosen in advance for the claim you want to make.',
        },
        {
          text: 'Switch to p < .001 uncorrected, which is still strict.',
          why: 'A strict-looking uncorrected threshold controls no error rate over the map, so the results would not be valid whole-brain findings.',
        },
      ],
    },
  ],
  'small-volume': [
    {
      q: 'After a whole-brain analysis shows no corrected effects, a student draws a 12-mm sphere around the highest peak of the same map and applies small-volume correction there. The peak survives. What is wrong?',
      options: [
        {
          text: 'Nothing, as long as the sphere is small; small-volume correction is designed exactly for this.',
          why: 'SVC assumes the region was chosen independently of the data; a sphere placed at the peak of the same map violates that.',
        },
        {
          text: 'The analysis is circular: the region was chosen where the noise happened to be largest, so false positives become far more likely than nominal.',
          correct: true,
          why: "On null data, a correction within a region centred on the same map's peak declared an effect in over 40 % of relabellings instead of 5 %; the region must come from independent information.",
        },
        {
          text: 'The sphere should have been larger, to include more of the effect.',
          why: 'Size is not the problem; any region placed using the same data uses the noise twice, and enlarging it until the effect fits is itself a pitfall.',
        },
        {
          text: 'The correction is too conservative; with a predefined peak no correction is needed.',
          why: 'The peak is not predefined; it was found in these data, so the problem is inflated false positives, not conservatism.',
        },
      ],
    },
    {
      q: "You test a large a priori network by averaging each participant's map over it, and the group test is near zero. Several vertices inside the network are significant with small-volume correction. What is the most likely explanation?",
      options: [
        {
          text: 'The small-volume result is a false positive, since the average shows that nothing is there.',
          why: 'The average answers a different question (does the region as a whole differ); it can miss a real effect that covers only part of the region.',
        },
        {
          text: 'The average test is always less powerful than small-volume correction, so it should not be used.',
          why: 'The average is more powerful when the effect covers much of the region; it loses when the effect is focal or of mixed sign.',
        },
        {
          text: 'The effect is focal or has opposite signs in different parts of the network, so averaging dilutes or cancels it.',
          correct: true,
          why: 'If the effect covers a small fraction of the region, or increases and decreases coexist, the region mean is close to zero even when parts of it differ.',
        },
      ],
    },
    {
      q: 'A study defines eight regions from the literature before the analysis and applies small-volume correction at α = .05 in each, with no further correction. What is the concern?',
      options: [
        {
          text: 'None: regions chosen in advance need no correction beyond the small-volume one.',
          why: 'Prior definition protects against circularity, but each region is another family of tests, so the chance of a false positive somewhere grows with the number of regions.',
        },
        {
          text: 'Regions from the literature are always circular, so they must be redefined from the current data.',
          why: 'Regions from earlier studies are independent of the current data; defining them from the current data would be the circular choice.',
        },
        {
          text: "Testing many 'a priori' regions reintroduces the multiple-comparison problem; correct across regions as well, for example with Bonferroni or one combined small volume.",
          correct: true,
          why: 'With eight independent families each at 5 %, the chance of at least one false positive is far above 5 % unless the regions are also corrected for.',
        },
      ],
    },
  ],
  circularity: [
    {
      q: 'A study of 20 participants searches the whole brain for voxels whose activity correlates with anxiety scores, then reports r = 0.8 averaged over the voxels that passed p < .001. What is the main problem?',
      options: [
        {
          text: 'The sample is too small for the correlation to be significant at all.',
          why: 'Significance is guaranteed by the selection; the problem is that the reported size is inflated, whatever the true effect.',
        },
        {
          text: "The correlation should have been computed with Spearman's rank coefficient instead of Pearson's.",
          why: 'Switching the coefficient does not remove the bias; any statistic measured on the same data used for selection is inflated.',
        },
        {
          text: 'The voxels were selected because they correlated strongly in these data, so the reported r includes favourable noise and can be large even with no true effect.',
          correct: true,
          why: 'With n = 20, passing p < .001 requires |r| above about 0.68, so every selected correlation is large by construction; an honest estimate needs independent participants.',
        },
        {
          text: 'Averaging over voxels underestimates the correlation, because the strongest voxel is the best estimate.',
          why: 'The strongest voxel is the most inflated estimate of all; selection biases estimates upwards, not downwards.',
        },
      ],
    },
    {
      q: 'A decoding study selects the 500 most informative voxels using all the data, then reports 10-fold cross-validated accuracy on those voxels. What should they have done?',
      options: [
        {
          text: 'Nothing: cross-validation already keeps training and test data separate.',
          why: 'The test folds were used to choose the voxels, so information about their labels leaked into training before cross-validation began.',
        },
        {
          text: 'Repeat the feature selection inside each training fold, so the left-out fold plays no part in choosing voxels.',
          correct: true,
          why: 'Every data-dependent step, including feature selection, scaling and hyperparameter choice, must sit inside the cross-validation loop; otherwise accuracy is inflated even with random labels.',
        },
        {
          text: 'Use more folds, so each test fold is smaller and the leakage becomes negligible.',
          why: 'More folds do not change the fact that all the data, test folds included, were used to select features; the bias remains.',
        },
      ],
    },
    {
      q: 'You want to test the contrast faces > houses in a fusiform region. Which way of defining the region keeps the test independent of the selection?',
      options: [
        {
          text: 'The cluster that survived faces > houses in the same data.',
          why: 'Testing a region defined by the same contrast measures the noise that made it pass; the result is inflated and the test invalid.',
        },
        {
          text: 'The cluster from faces > baseline in the same data, since it is a different contrast.',
          why: 'Faces > baseline shares the noise of the faces estimate with faces > houses, so selection and measurement are not independent.',
        },
        {
          text: 'A sphere around the peak of the group faces > houses map from the same participants.',
          why: 'Centring the region on the peak of the tested effect selects where the noise favoured it; this is the classic circular region.',
        },
        {
          text: 'A region from a separate localizer run, an atlas, or coordinates from earlier studies.',
          correct: true,
          why: "Selection with different data (or prior information) leaves the measurement's null distribution unaffected by which voxels were chosen.",
        },
      ],
    },
  ],
  'group-glm': [
    {
      q: 'An effect is present in only 3 of 15 participants, yet a fixed-effects analysis of their concatenated time series is highly significant. What does this result support?',
      options: [
        {
          text: 'Only that the effect is present in these particular participants; population inference needs a random-effects test against between-participant variability.',
          correct: true,
          why: 'A random-effects analysis compares the average effect with its spread across participants; in the summary-statistics approach this is the second-stage error term.',
        },
        {
          text: 'That the effect exists in the population, since the p value is very small.',
          why: 'Fixed effects test against scan-to-scan noise, with degrees of freedom from the number of scans; they ignore how much the effect varies between people.',
        },
        {
          text: 'Nothing, because fixed-effects analyses are statistically invalid.',
          why: 'Fixed effects are valid for a narrower question, whether the effect is present in the people scanned, but they do not generalize beyond them.',
        },
      ],
    },
    {
      q: 'A study reports that an effect is significant in patients but not in controls and concludes that the groups differ. What is wrong?',
      options: [
        {
          text: 'Nothing, provided both groups were corrected for multiple comparisons.',
          why: 'Correction does not help: a difference in significance is not a significant difference, whatever the threshold.',
        },
        {
          text: 'The groups should have been analysed in one model, but separate tests give the same answer.',
          why: 'Separate tests do not test the difference at all; one can pass and the other miss the threshold with nearly identical effects.',
        },
        {
          text: 'Controls should be tested with a more lenient threshold to make the comparison fair.',
          why: 'Adjusting thresholds per group does not create a test of the difference; only the direct contrast does.',
        },
        {
          text: 'Only a direct test of the patients - controls contrast tests a group difference; one effect passing a threshold and the other not does not.',
          correct: true,
          why: 'A two-sample test (an intercept and a group indicator) estimates the difference and its uncertainty; separate one-sample tests do not.',
        },
      ],
    },
    {
      q: "With 155 participants, almost every vertex passes p < .001 for a connectivity map tested against zero. With a random 20 of them, fewer vertices pass, but Cohen's d at each vertex is about the same. What does this show?",
      options: [
        {
          text: 't grows with the square root of the sample size while d does not, so effect sizes must be reported alongside t maps.',
          correct: true,
          why: 'With many participants any non-zero effect passes any threshold; a standardized effect size such as d is what can be compared across studies.',
        },
        {
          text: 'The smaller sample gives more accurate effect sizes, because large samples overestimate them.',
          why: 'Large samples estimate d more precisely; it is small samples combined with selection by significance that inflate effect sizes.',
        },
        {
          text: 'The large-sample result must contain many false positives, since true effects are rarely so widespread.',
          why: 'With large samples even small true effects become significant; a widespread significant map does not by itself indicate errors.',
        },
      ],
    },
  ],
  'mixed-effects': [
    {
      q: "A group analysis weights each participant's estimate by the inverse of its first-level variance and uses only that variance as the error, then reports the result as a population effect. What is the main risk?",
      options: [
        {
          text: 'Low power, because noisy participants are down-weighted.',
          why: 'Down-weighting noisy estimates is not the issue; leaving out between-participant variance makes the standard error too small, which inflates false positives.',
        },
        {
          text: 'This is a fixed-effects analysis: it ignores how much true effects differ between people, so false positives are frequent whenever they do.',
          correct: true,
          why: 'Fixed effects only answers whether there is an effect in the participants scanned; in simulations it found effects in about a quarter of studies with no population effect.',
        },
        {
          text: 'None: weighting by precision is the optimal mixed-effects estimator.',
          why: 'Mixed effects weights by first-level variance plus the estimated between-participant variance; using first-level variance alone is fixed effects.',
        },
      ],
    },
    {
      q: "A reviewer objects that your OLS second-level model ignores each participant's first-level variance and is therefore invalid. What is the best reply?",
      options: [
        {
          text: 'The reviewer is right; only a weighted mixed-effects model gives valid group inference.',
          why: 'Mumford and Nichols showed that OLS summary statistics are valid under the null, only slightly conservative, and nearly optimal in power in typical settings.',
        },
        {
          text: 'OLS is valid because the first-level variances are always equal across participants.',
          why: 'First-level variances often differ; OLS remains valid without assuming they are equal, because its error term already contains them.',
        },
        {
          text: 'First-level variances do not matter at the group level, because only between-participant variance affects the test.',
          why: 'Estimation noise adds to the spread of the estimates; it matters, and OLS accounts for it implicitly through that spread.',
        },
        {
          text: 'The observed spread of the estimates already contains both within- and between-participant variance, so OLS is valid, if slightly conservative; weighting mainly adds a little power.',
          correct: true,
          why: "Each estimate's variance is first-level variance plus between-participant variance, and the OLS standard error uses their observed spread; the choice is usually about modest power, not validity.",
        },
      ],
    },
    {
      q: 'In which study is a weighted mixed-effects model most likely to gain clearly over OLS?',
      options: [
        {
          text: 'One where participants differ greatly in data quality (for example heavy censoring in some) and true effects vary little between people.',
          correct: true,
          why: 'Weighting pays off when first-level noise varies a lot and between-participant variance is small, so noisy participants can be down-weighted.',
        },
        {
          text: 'One where all participants have runs of the same length and similar noise, as with most standard designs.',
          why: 'With similar first-level variances the mixed-effects weights are nearly equal and the estimator approaches OLS.',
        },
        {
          text: 'One with a few outlying participants whose estimates are extreme.',
          why: 'Neither OLS nor standard mixed effects is robust to outliers, and an outlier with a small first-level variance can even get a large weight; use a robust method or permutation.',
        },
      ],
    },
  ],
  covariates: [
    {
      q: 'You compare adults and children with mean head motion as a covariate, centring motion within each group. The adjusted group difference is identical to the unadjusted one. Why?',
      options: [
        {
          text: 'Motion has no relation to the outcome, so adjusting for it changes nothing.',
          why: 'Even if motion relates strongly to the outcome, within-group centring makes the group coefficient equal to the raw difference.',
        },
        {
          text: 'Centring never changes any coefficient except the intercept, so the group difference could not change.',
          why: 'Whole-sample centring changes only the intercept, but within-group centring alters what the group coefficient means: it removes the adjustment.',
        },
        {
          text: 'Within-group centring makes the covariate orthogonal to group, so the group coefficient compares each group at its own mean motion, which is the unadjusted difference.',
          correct: true,
          why: "Centring within groups removes the adjustment for the groups' difference in motion; it only soaks up within-group variance. To adjust, centre on the whole sample.",
        },
      ],
    },
    {
      q: 'In a study of children (3 to 12 years) against adults (18 to 39 years), adding age as a covariate removes the group difference. How should this be interpreted?',
      options: [
        {
          text: 'The group difference was entirely due to age, so there is no developmental effect.',
          why: 'Age is what development means here; the adjustment asks for a comparison of adults and children of the same age, which the data cannot provide.',
        },
        {
          text: 'Age should always be included, so the adjusted result is the correct one to report.',
          why: 'A covariate that defines the groups should not be controlled for; doing so cannot make non-equivalent groups equivalent.',
        },
        {
          text: 'Age nearly duplicates group membership (high collinearity), so the model extrapolates to adults and children of equal age, who do not exist; age should not be adjusted for here.',
          correct: true,
          why: 'When a covariate separates the groups completely, the coefficients are unstable and the adjusted comparison has no data behind it; match the groups or change the question.',
        },
        {
          text: 'Including age has reduced the residual variance, so the result is more precise and the difference was a false positive.',
          why: 'A collinear covariate inflates the variance of the group coefficient rather than making it more precise; the effect was absorbed, not exposed as false.',
        },
      ],
    },
    {
      q: 'In children, connectivity in a parietal region correlates with a theory-of-mind score. After age is added to the model, the slope for the score is no longer significant. What is the most reasonable reading?',
      options: [
        {
          text: 'The brain-behaviour relation may be carried by age, since the score rises strongly with age; the evidence for a specific link with theory of mind is weak.',
          correct: true,
          why: 'Most abilities rise with age in children, so a brain-behaviour correlation needs age in the model; on the page the same pattern appeared even in a visual region with no particular link to theory of mind.',
        },
        {
          text: 'Age should not be in the model, because it is correlated with the score of interest.',
          why: 'Here age is a plausible confound of the score, not what defines the question; leaving it out risks reporting an age effect as a theory-of-mind effect.',
        },
        {
          text: 'The original correlation is now proven to be zero.',
          why: 'A non-significant adjusted slope, with inflated variance from collinearity, does not show the effect is zero; it shows the data cannot separate the two.',
        },
      ],
    },
  ],
  'power-sample-size': [
    {
      q: "A pilot study of 15 participants finds a peak effect of d = 1.2 for a whole-brain contrast. You plan the main study's sample size from this value. What is the main problem?",
      options: [
        {
          text: 'None: a pilot from the same paradigm gives the most relevant effect size.',
          why: 'The pilot is relevant, but its peak estimate was selected for being large in a small, noisy sample, so it overstates the true effect.',
        },
        {
          text: 'd = 1.2 is too small an effect to detect in fMRI, so no sample size will suffice.',
          why: "A true d of 1.2 would be large and easy to detect; the problem is that the true value is probably much smaller than the pilot's peak.",
        },
        {
          text: "The peak of a small study is inflated by the winner's curse, so the plan will be underpowered; use effect sizes from large independent studies, shrunk towards zero.",
          correct: true,
          why: 'Effects that pass a threshold at low power are those that noise pushed up; pilots are for feasibility, not for estimating the effect size.',
        },
      ],
    },
    {
      q: 'Task-contrast studies in your field typically detect group-average activations with about 30 participants. You plan a study of the correlation between connectivity and a symptom score. Is 30 participants a sensible target?',
      options: [
        {
          text: 'Yes: the same scanner, sequence and preprocessing give the same power for any analysis.',
          why: 'Power depends on the effect size of the specific test; a correlation across people is a different and usually much smaller effect than a within-person contrast.',
        },
        {
          text: 'No: brain-behaviour correlations across individuals are usually small (the largest that replicated in about 50,000 people was r = 0.16), so they typically need hundreds to thousands of participants.',
          correct: true,
          why: 'Large consortium studies found brain-wide associations much smaller than earlier small studies suggested; detecting r = 0.3 at α = 0.05 alone needs about 85 people, and r = 0.1 about 780.',
        },
        {
          text: 'Yes, as long as the result is corrected for multiple comparisons.',
          why: 'Correction controls false positives but lowers power further; it does not make a small sample adequate for a small effect.',
        },
        {
          text: 'No, but 40 to 50 participants would be enough, since correlations need only slightly more participants than mean effects.',
          why: 'Halving the effect size needs four times the participants; typical brain-behaviour correlations are far smaller than strong within-person effects, so the gap is much larger.',
        },
      ],
    },
    {
      q: 'A study of 20 participants reports a brain-behaviour correlation that survived whole-brain FWE correction. Why should you still be cautious?',
      options: [
        {
          text: 'Because FWE correction is invalid in samples smaller than 30.',
          why: 'Permutation-based FWE correction is valid at small sample sizes; the concern is about power, not about the validity of the correction.',
        },
        {
          text: 'Because surviving correction shows the effect is real, but its size may be slightly underestimated.',
          why: 'At low power, significant effects are overestimated, not underestimated, and a smaller share of significant results are true.',
        },
        {
          text: 'Because a significant result in a small study means the effect must be large, so it should replicate easily.',
          why: 'Significance at low power selects estimates inflated by noise; independent samples of the same size often fail to find them again.',
        },
        {
          text: 'Because correction controls false positives, not inflation: at low power the reported effect is likely overestimated, a smaller share of significant results are true, and replication is poor.',
          correct: true,
          why: 'Button and colleagues showed that low power reduces the probability that a significant result reflects a true effect and leads to overestimated effects and low reproducibility.',
        },
      ],
    },
  ],
  reliability: [
    {
      q: 'A task produces one of the most replicable group activations in the literature, yet its test-retest ICC for individual differences is poor. How can both be true?',
      options: [
        {
          text: 'Robust group effects arise partly because people differ little; with small true between-person differences relative to noise, individual rankings are unstable.',
          correct: true,
          why: 'This is the reliability paradox: averaging over participants cancels noise for the group map, while the ICC depends on true between-person variance relative to measurement noise.',
        },
        {
          text: 'They cannot both be true; the ICC must have been computed incorrectly.',
          why: 'Group reproducibility and individual reliability answer different questions, so they can legitimately disagree.',
        },
        {
          text: 'Group maps are smoothed and individual maps are not, so only the group maps are reliable.',
          why: 'Smoothing is not the explanation; even with identical processing, group means and individual rankings depend on different variance components.',
        },
      ],
    },
    {
      q: 'A brain measure has an ICC of 0.4 and a questionnaire has a reliability of 0.8. A study finds only a weak correlation between them. What does reliability imply here?',
      options: [
        {
          text: 'The weak correlation shows the true relation is weak, because reliability affects only the precision of the estimate, not its size.',
          why: 'Measurement error attenuates correlations systematically; the expected observed correlation shrinks, not just its precision.',
        },
        {
          text: 'Unreliability inflates correlations, so the true relation is even weaker than observed.',
          why: 'Independent measurement errors pull correlations towards zero, not away from it.',
        },
        {
          text: 'The observed correlation is at most about 0.57 times the true one, so a true r of 0.3 would appear as about 0.17 and need roughly three times the participants to detect.',
          correct: true,
          why: 'The observed correlation is the true correlation times the square root of the product of the reliabilities (here the square root of 0.32, about 0.57).',
        },
      ],
    },
    {
      q: 'Comparing pipelines, you find that connectivity is more reliable across sessions without artifact correction than with it. Should you choose the uncorrected pipeline?',
      options: [
        {
          text: 'Not on that basis: artifacts such as motion are themselves stable traits, so higher reliability may reflect reliable noise rather than a more valid measure.',
          correct: true,
          why: 'Reliability is necessary but not sufficient; prefer the more reliable measure only if it is equally valid.',
        },
        {
          text: 'Yes: the most reliable measure is always the best one for individual differences.',
          why: 'A measure can reliably capture the wrong thing; motion and physiological noise make an invalid measure look reliable.',
        },
        {
          text: 'Yes, but only if the reliability was measured with split halves of a single session.',
          why: 'Within-session split halves share head position, arousal and motion and overestimate reliability; they make the comparison less trustworthy, not more.',
        },
      ],
    },
  ],
  bayesian: [
    {
      q: 'Two regions both give p > .05 for a group effect. Region A has BF10 = 0.1; region B has BF10 = 0.9. How should they be described?',
      options: [
        {
          text: 'Both show evidence that there is no effect, since both Bayes factors are below 1.',
          why: 'Values between 1/3 and 3 are inconclusive; 0.9 means the data barely distinguish the hypotheses.',
        },
        {
          text: 'Neither says anything, because Bayes factors cannot support the null hypothesis.',
          why: 'Supporting the null is exactly what Bayes factors can do, unlike p values; values below 1/3 favour no effect.',
        },
        {
          text: 'Region B shows stronger evidence for an effect than region A, so it is a trend worth reporting.',
          why: 'A Bayes factor of 0.9 is evidence for neither hypothesis; it does not amount to a trend towards an effect.',
        },
        {
          text: 'Region A shows evidence for no effect (the null predicts the data 10 times better); region B is inconclusive.',
          correct: true,
          why: 'A Bayes factor separates a precise estimate near zero from a noisy one, which p > .05 lumps together.',
        },
      ],
    },
    {
      q: 'After seeing the data, an analyst widens the JZS prior scale from 0.707 to 1.414 and finds stronger evidence for no effect. Why did this happen, and what is the problem?',
      options: [
        {
          text: 'A wider prior predicts large effects, so a small observed effect fits the alternative poorly and the null wins more easily; the prior must be fixed in advance and checked for robustness.',
          correct: true,
          why: 'The prior scale states what the hypothesis claims; choosing it after seeing the data is a form of flexibility, and results should be reported with the scale and a robustness check.',
        },
        {
          text: 'A wider prior is less informative, so it gives the more objective answer and should be preferred.',
          why: 'A wide prior is not neutral: it claims that large effects are plausible, which makes small effects count as evidence for the null.',
        },
        {
          text: 'The prior has little influence on a Bayes factor, so the change must reflect a computational error.',
          why: 'The Bayes factor depends directly on the prior on effect size; on the page, widening the scale more than tripled the share of vertices with evidence for no effect.',
        },
      ],
    },
    {
      q: 'A study computes a Bayes factor at every cortical vertex and reports all vertices with BF10 > 10 as effects, arguing that Bayesian inference needs no multiple-comparison correction. What is wrong?',
      options: [
        {
          text: 'Nothing: Bayes factors are not p values, so multiplicity does not apply.',
          why: 'With fixed prior odds at each of thousands of vertices, some large Bayes factors still arise by chance.',
        },
        {
          text: 'Vertex-wise Bayes factors are not corrected; Bayesian answers to multiplicity come from lower prior odds per vertex or hierarchical shrinkage.',
          correct: true,
          why: 'Multiplicity is handled through the prior, for example by estimating the proportion of vertices with an effect in a hierarchical model.',
        },
        {
          text: 'The threshold should be BF10 > 3, because 10 is too strict for whole-brain maps.',
          why: 'Lowering the threshold makes the multiplicity problem worse, not better; the issue is the lack of any adjustment for many tests.',
        },
      ],
    },
  ],
  multiverse: [
    {
      q: 'In a specification curve of 144 analyses, nearly all positive estimates come from one region and nearly all null or negative estimates from another. What does this suggest?',
      options: [
        {
          text: 'The result is not robust, so the study has no conclusion to report.',
          why: 'The curve is informative: it identifies which decision drives the result, which is itself a finding to discuss.',
        },
        {
          text: 'The specification with the strongest result should be reported, since it shows the effect exists.',
          why: 'Selecting the best path from many is exactly the selection that inflates false positives; using a multiverse to search for what works is a pitfall.',
        },
        {
          text: 'The two regions cancel out, so the median estimate across all analyses is the correct answer.',
          why: 'A median across specifications that answer different questions hides the structure that matters; options that ask different questions should not be pooled as if they were noise.',
        },
        {
          text: 'The region choice is effectively the scientific question: it needs a justification, or separate analyses reported for each region.',
          correct: true,
          why: 'When a single choice separates positive from negative results, that choice determines the answer and must be argued for rather than hidden.',
        },
      ],
    },
    {
      q: 'In a multiverse, 60 % of the specifications give p < .05 for the effect. Can this share be read as evidence for the effect?',
      options: [
        {
          text: 'Yes: if more than half of reasonable analyses are significant, the effect is established.',
          why: 'Treating the multiverse as a vote ignores that specifications share data and are strongly dependent; the share is descriptive.',
        },
        {
          text: 'Yes, if the share is converted to a p value with a binomial test.',
          why: 'A binomial test assumes independent specifications, which they are not; it would greatly overstate the evidence.',
        },
        {
          text: 'Not by itself: the specifications are dependent, so the share is descriptive; a joint test compares the observed curve with curves recomputed under a permutation null.',
          correct: true,
          why: 'Joint inference recomputes the whole curve on null data (for example with permuted labels) and asks how often a curve this extreme arises.',
        },
      ],
    },
    {
      q: 'A researcher argues that because their analysis was pre-registered, a multiverse analysis would add nothing. Is that right?',
      options: [
        {
          text: 'Yes: pre-registration removes all analytic flexibility, so robustness is guaranteed.',
          why: 'Pre-registration prevents choosing the path after seeing the data, but the chosen path is still one of many defensible ones that may give different results.',
        },
        {
          text: 'No: pre-registration fixes the path before seeing the data, while a multiverse shows how much the path matters; they answer different questions and work well together.',
          correct: true,
          why: 'A common recommendation is to pre-register both the primary path and a multiverse of the most debated choices as a robustness check.',
        },
        {
          text: 'No: a multiverse replaces pre-registration, so the pre-registration was unnecessary.',
          why: 'A multiverse chosen after seeing results is itself flexible; it complements pre-registration rather than replacing it.',
        },
      ],
    },
  ],
} satisfies SectionQuizzes;
