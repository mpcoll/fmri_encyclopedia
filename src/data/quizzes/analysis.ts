import type { SectionQuizzes } from '../quiz';

export default {
  'glm-intro': [
    {
      q: 'A voxel has a large beta for faces but a small t statistic. What is the most likely reason?',
      options: [
        {
          text: 'The residual noise is large or the regressor is correlated with others, so the beta is estimated imprecisely.',
          correct: true,
          why: 't is the estimate divided by its standard error; noise and collinearity inflate the standard error, not the beta.',
        },
        {
          text: 'The HRF was modelled, so t is always smaller than beta.',
          why: 't and beta are on different scales; convolution with the HRF does not make one systematically smaller.',
        },
        {
          text: 'The effect must be negative.',
          why: 'A large positive beta gives a positive t; its size depends on the standard error, not on the sign.',
        },
      ],
    },
    {
      q: 'Why does a first-level model include cosine regressors (or a high-pass filter)?',
      options: [
        {
          text: 'To model slow drift, so it does not inflate the residuals or bias the task betas.',
          correct: true,
          why: 'Scanner drift and slow physiological changes add low-frequency variance; modelling it lowers the residual variance and protects slow task regressors.',
        },
        {
          text: 'To remove the hemodynamic delay from the data.',
          why: 'The delay is handled by convolving the events with an HRF, not by drift terms.',
        },
        {
          text: 'To make the residuals independent, so prewhitening is no longer needed.',
          why: 'Drift terms remove the slowest trends only; residual autocorrelation remains and still needs a noise model such as AR(1).',
        },
      ],
    },
  ],
  adaptation: [
    {
      q: 'In an adaptation study, the response to S2 is half recovered when S2 differs from S1 by 50 degrees. A colleague concludes that the neurons have tuning curves about 50 degrees wide. What is the main problem with this conclusion?',
      options: [
        {
          text: 'The response at half recovery is too small and noisy to be measured reliably with fMRI.',
          why: 'Measurement noise is a practical concern, but even a perfectly measured recovery curve would not reveal the tuning width.',
        },
        {
          text: 'Release width depends on how neurons adapt as well as on their tuning, which is unknown.',
          correct: true,
          why: 'Under fatigue the release curve is broader than single-neuron tuning; under stimulus-specific adaptation it can be narrower, so the same neurons can give very different release widths.',
        },
        {
          text: 'Release curves are always narrower than neuronal tuning, so the true tuning must be wider than 50 degrees.',
          why: 'Under response-proportional fatigue, release is broader than tuning (by about the square root of 2), so no fixed direction of bias can be assumed.',
        },
        {
          text: 'Half recovery means half the neurons are invariant, so tuning width cannot be defined.',
          why: 'Partial recovery can come from adaptation dynamics or from partly invariant neurons; it does not by itself identify an invariant subpopulation.',
        },
      ],
    },
    {
      q: 'A blocked adaptation design (repeat blocks versus different-stimulus blocks) shows much stronger suppression than an event-related design in which repetitions occur on half the trials. Which explanation does the page point to?',
      options: [
        {
          text: 'Blocked designs have more power and less noise, so they reveal the true size of neural adaptation.',
          why: 'Blocks do give larger effects, but the extra suppression is not purely neural adaptation; it is confounded with other factors.',
        },
        {
          text: 'The HRF saturates during repeat blocks, and this nonlinearity mimics suppression.',
          why: 'Nonlinear summation can matter, but the confound the page emphasizes is that repetitions in blocks are predictable and less attended.',
        },
        {
          text: 'Repetitions in repeat blocks are expected and less attended, which itself reduces the response.',
          correct: true,
          why: 'Suppression was smaller when repetitions were improbable, so blocks confound local adaptation with expectation and attention; keeping repetition probability constant controls this.',
        },
      ],
    },
    {
      q: 'An ROI shows recovery from adaptation when a face changes viewpoint. Which conclusion is best supported?',
      options: [
        {
          text: 'Information about the viewpoint change reaches the region, possibly inherited from earlier areas.',
          correct: true,
          why: 'Adaptation can arise upstream and be passed on, so it shows where the change is represented, not necessarily where it is computed or how neurons are tuned.',
        },
        {
          text: 'The neurons in this region compute viewpoint, and each is tuned to a particular viewpoint.',
          why: 'Adaptation can be more stimulus-specific than neuronal responses and can be inherited, so it does not establish local computation or single-neuron tuning.',
        },
        {
          text: 'The region is viewpoint invariant, because any recovery shows that the same neurons responded again.',
          why: 'Recovery is read as sensitivity to the change; invariance would be inferred from the response staying adapted.',
        },
      ],
    },
  ],
  autocorrelation: [
    {
      q: 'You analyse a pure-noise run with a 40 s block regressor using ordinary least squares, and about 15 % of runs come out significant at p < 0.05. What is the most likely reason?',
      options: [
        {
          text: 'Autocorrelation biases the OLS betas towards the task regressor, which creates spurious effects.',
          why: 'OLS betas remain unbiased under autocorrelated noise; what goes wrong is the estimate of their variance.',
        },
        {
          text: 'The high-pass filter removed part of the block regressor and distorted its shape.',
          why: 'A 40 s cycle is well above a typical 128 s cut-off; and losing task signal would reduce, not inflate, false positives.',
        },
        {
          text: 'The residual degrees of freedom are too low with only 200 scans in the run.',
          why: 'The problem is the opposite: OLS treats correlated scans as independent, so it overstates the information in the data.',
        },
        {
          text: 'OLS assumes independent errors, so it underestimates the standard error of slow regressors.',
          correct: true,
          why: 'Positively autocorrelated noise has most power at low frequencies, where block regressors live, so the true variance of the beta is larger than OLS assumes.',
        },
      ],
    },
    {
      q: 'With a multiband acquisition (TR 0.7 s) and an AR(1) noise model, a map of residual autocorrelation shows clear structure at lags 1 to 5. What should you do?',
      options: [
        {
          text: 'Switch to OLS, since prewhitening is evidently not removing the structure.',
          why: 'OLS ignores the autocorrelation altogether and would make the inflation of t values worse.',
        },
        {
          text: 'Use a richer noise model, such as a higher-order AR, ARMA(1,1) or FAST.',
          correct: true,
          why: 'Short TRs sample the slow noise densely so it has structure at many lags; AR(1) is usually too simple, and residuals should be close to white after prewhitening.',
        },
        {
          text: 'Smooth the data more spatially to average out the temporal structure.',
          why: 'Spatial smoothing does not remove temporal autocorrelation in each voxel; the time series stay correlated.',
        },
      ],
    },
    {
      q: 'You band-pass filter the BOLD data before fitting the GLM but leave the design matrix unfiltered. What is the problem?',
      options: [
        {
          text: 'Nothing, as long as the filter passes the frequencies where the task regressor has its power.',
          why: 'Even if the task band is kept, the filter changes the shape of the data but not of the regressors, so they no longer match.',
        },
        {
          text: 'The filter also shifts the hemodynamic delay, so the HRF must be shifted to match.',
          why: 'A temporal filter does not remove the hemodynamic delay; the issue is the mismatch between filtered data and unfiltered model.',
        },
        {
          text: 'Data and regressors no longer match, so the betas and degrees of freedom are wrong.',
          correct: true,
          why: 'Any temporal filter, including prewhitening, must be applied to both data and design; otherwise estimates and degrees of freedom are wrong.',
        },
      ],
    },
  ],
  'compare-classifiers': [
    {
      q: 'You decode two conditions presented in blocks, using k-fold cross-validation over trials pooled across runs. A participant with no real effect reaches 75 % accuracy. What is the most likely explanation?',
      options: [
        {
          text: 'The classifier was nonlinear and overfit the training data, which inflates accuracy.',
          why: 'Overfitting lowers test accuracy; with this leaky scheme every classifier, linear or not, decodes pure noise.',
        },
        {
          text: 'Trials of the same run share slow drifts, so the classifier decodes time, not condition.',
          correct: true,
          why: 'Trials within a run are not independent; when conditions are grouped in time, splitting a run between folds leaks information. Leave-one-run-out avoids this.',
        },
        {
          text: 'With two classes in small samples chance is not 50 %, so 75 % can occur by chance.',
          why: 'Small samples widen the spread around 50 %, but a systematic 75 % across null participants points to leakage, not sampling variability.',
        },
        {
          text: 'Too few voxels were included, which biases cross-validated accuracy upwards.',
          why: 'Fewer voxels do not bias accuracy upwards; the inflation comes from dependence between training and test trials.',
        },
      ],
    },
    {
      q: 'In an ROI, shrinkage LDA decodes two conditions well but the correlation classifier is at chance. What is the most likely reason?',
      options: [
        {
          text: 'The correlation classifier needs its hyperparameters tuned with nested cross-validation.',
          why: 'The correlation classifier has no hyperparameters.',
        },
        {
          text: 'The noise is correlated across voxels, which the correlation classifier cannot handle.',
          why: 'The correlation classifier partly removes shared noise by subtracting the pattern mean, and it performs well with correlated noise in the comparison.',
        },
        {
          text: 'The conditions differ mainly by a uniform shift in level, which correlation removes.',
          correct: true,
          why: 'Correlation ignores the mean of a pattern, so a uniform difference between conditions is invisible to it; LDA uses it.',
        },
      ],
    },
    {
      q: 'Your patterns have strong noise correlations between voxels. Which classifier is most likely to suffer?',
      options: [
        {
          text: 'Gaussian naive Bayes, because it treats voxels as independent.',
          correct: true,
          why: 'Naive Bayes ignores noise covariance, while LDA models it and the correlation classifier partly removes it; in the arena naive Bayes falls as the others rise.',
        },
        {
          text: 'Shrinkage LDA, because the noise covariance becomes hard to estimate with correlated voxels.',
          why: 'Shrinkage makes the covariance estimate stable, and LDA exploits correlated noise to improve accuracy.',
        },
        {
          text: 'The linear SVM, because correlated voxels make its margin poorly defined.',
          why: 'The linear SVM handles correlated features implicitly and performs well with correlated noise.',
        },
      ],
    },
  ],
  'compare-hrf': [
    {
      q: 'You fit an FIR model, take the largest bin of each participant as the response amplitude, and find a significant group effect in a control region that should not respond. What is the most likely explanation?',
      options: [
        {
          text: "FIR's many columns absorb slow drift, which shows up as a spurious response.",
          why: 'Drift can affect FIR bins, but it would not make the largest bin positive in every participant; the bias comes from picking the maximum.',
        },
        {
          text: 'The largest of several noisy bins is positive on average, even with no response.',
          correct: true,
          why: 'Picking the largest of many noisy estimates selects positive noise in every participant, so a group test on it is significant without any response. Pre-specify a window instead.',
        },
        {
          text: 'The region really responds, because FIR estimates are unbiased in every bin.',
          why: 'Each bin is unbiased in expectation, but choosing the largest bin after seeing the data is not, so the significance reflects selection bias.',
        },
      ],
    },
    {
      q: 'Patients have responses that peak about 2 s later than controls. With a canonical HRF model, patients show lower amplitudes. How should you interpret this?',
      options: [
        {
          text: 'Patients have weaker neural responses, because the canonical model is the most powerful one.',
          why: 'Power for detection does not protect against bias: a fixed shape underestimates the amplitude of shifted responses.',
        },
        {
          text: 'The difference cannot be real, because a 2 s shift has no effect on canonical betas.',
          why: 'A 2 s shift reduced the canonical estimate to about 70 % of the true amplitude in the arena, so it can create a group difference.',
        },
        {
          text: 'Part of the difference may be latency turned into amplitude; use a flexible model.',
          correct: true,
          why: 'A fixed shape fits a delayed response poorly and underestimates its amplitude. When groups may differ in haemodynamics, use derivatives with a combined amplitude, FIR, or participant-specific HRFs, and report latency.',
        },
      ],
    },
    {
      q: 'You add a temporal derivative to absorb latency shifts, but take only the canonical beta to the group level. What is the consequence?',
      options: [
        {
          text: 'The canonical beta becomes unbiased, because the derivative removes the latency error.',
          why: "The canonical beta inherits the canonical model's bias; only a summary that combines both columns recovers the amplitude.",
        },
        {
          text: 'Power drops to that of an FIR model, because the model now has more columns.',
          why: 'Adding one derivative costs a little power, far less than FIR with 10 to 15 columns per condition.',
        },
        {
          text: 'The group test becomes invalid, because derivative betas must always be included.',
          why: 'Testing the canonical beta alone is a valid test; it simply carries the bias of the fixed shape.',
        },
        {
          text: 'The canonical beta stays biased, so the derivative adds little for the amplitude.',
          correct: true,
          why: 'The derivative absorbs the shift in its own column; to use it, take a combined amplitude of both betas or an F test to the group level.',
        },
      ],
    },
  ],
  'compare-single-trial': [
    {
      q: 'You want to decode two conditions from single-trial patterns in a rapid design (SOA about 3 s), and true trial-to-trial variability is probably small relative to noise. Which estimator is the best default?',
      options: [
        {
          text: 'LSA, because it is unbiased and uses one regressor per trial.',
          why: "In rapid designs LSA's overlapping regressors make its estimates very noisy; lack of bias helps only when true variability is large.",
        },
        {
          text: 'LSS (or LSS by condition), because it gives low-variance estimates.',
          correct: true,
          why: "When true variability is small relative to noise, LSS's shrinkage toward the other trials reduces variance and gives the best patterns for classification.",
        },
        {
          text: 'Any of them, because single-trial estimators all give similar estimates.',
          why: 'Estimators agree in slow designs; at short SOAs they differ markedly in accuracy and decoding.',
        },
      ],
    },
    {
      q: 'For a beta-series connectivity analysis with strong effects and high SNR, where real trial-to-trial differences are expected to be large, which estimator fits best?',
      options: [
        {
          text: 'LSS, because it gives the lowest-variance estimates in most designs.',
          why: 'LSS pulls each estimate toward the mean of the other trials, which shrinks the real trial-to-trial differences this analysis needs.',
        },
        {
          text: 'A condition-level GLM, because single-trial estimates are too noisy for connectivity.',
          why: 'A condition-level GLM has no trial-by-trial values, so it cannot provide a beta series.',
        },
        {
          text: 'LSS by condition, because it decodes the conditions most accurately.',
          why: 'Decoding accuracy and tracking true trial differences are different goals; variability unrelated to condition is noise for a classifier but signal here.',
        },
        {
          text: 'LSA, checked against LSS, because it is unbiased when true variability is large.',
          correct: true,
          why: "When the ratio of true variability to noise is high, LSA's lack of bias outweighs its higher variance.",
        },
      ],
    },
    {
      q: 'You compute pattern similarity between single-trial estimates of neighbouring trials within the same run. Why is this risky?',
      options: [
        {
          text: 'Same-run estimates are dependent, which biases their similarity; pair patterns across runs.',
          correct: true,
          why: 'Overlapping regressors and autocorrelated noise make estimates from the same run correlated, which inflates false positives in similarity and classification.',
        },
        {
          text: 'It is safe as long as LSS is used, because LSS removes dependence between trials.',
          why: 'LSS makes neighbouring estimates positively correlated, which inflates similarity between them.',
        },
        {
          text: 'It is safe if ridge regularization is used, because ridge makes the estimates independent.',
          why: 'Ridge reduces the anticorrelation of LSA but does not remove dependence between neighbouring estimates.',
        },
      ],
    },
  ],
  contrasts: [
    {
      q: 'The contrast faces > houses is significant in a region. A colleague writes that the region responds to faces but not to houses. What is wrong with this?',
      options: [
        {
          text: 'Nothing: a positive difference means houses gave little or no response.',
          why: 'A difference can arise with both conditions above baseline, or both below; the difference contrast says nothing about either versus baseline.',
        },
        {
          text: 'Both conditions could be above (or below) baseline; check each versus baseline.',
          correct: true,
          why: 'Weights that sum to zero cancel the baseline, so faces > houses answers only which is larger, not whether either responds.',
        },
        {
          text: 'A t contrast cannot show selectivity; an F contrast is needed for that claim.',
          why: 'A t contrast is the right test for a directional difference; F would add no information about baseline responses.',
        },
      ],
    },
    {
      q: 'Condition A is significant versus baseline in a region and condition B is not. Can you conclude that the region responds more to A than to B?',
      options: [
        {
          text: 'Yes, because the same significance threshold was applied to both conditions.',
          why: 'Equal thresholds do not make the difference significant: A could be just above threshold and B just below.',
        },
        {
          text: 'Yes, provided the F test for any response is also significant.',
          why: 'The F test for any response shows that something responds, not that A exceeds B.',
        },
        {
          text: 'Only if the estimate for B is negative, which would make the difference clear.',
          why: 'Even a negative B estimate does not replace a formal test of A minus B, which accounts for the uncertainty of both.',
        },
        {
          text: 'No: a significant and a non-significant effect may not differ; test A minus B.',
          correct: true,
          why: 'Only a contrast on the difference tests whether A exceeds B, with the correct standard error.',
        },
      ],
    },
    {
      q: 'To show that two tasks share a region, you threshold the minimum of their t statistics against the global null, which allows a lower threshold. What does a surviving voxel show?',
      options: [
        {
          text: 'That at least one of the two effects is present, not that both are.',
          correct: true,
          why: 'Rejecting the global null (neither effect present) is compatible with only one effect; claiming both requires each to be significant on its own, the conjunction-null test.',
        },
        {
          text: 'That both effects are present, with a valid but more sensitive test.',
          why: 'This was the common misinterpretation: the global-null test labels many voxels with only one effect as conjunctions.',
        },
        {
          text: 'Nothing, because conjunctions cannot be tested when the two statistics are dependent.',
          why: 'The conjunction-null test, requiring each effect to be significant, is valid whatever the dependence between the statistics.',
        },
      ],
    },
  ],
  'cross-validation': [
    {
      q: 'You select the 100 voxels that best discriminate the conditions using all the data, then decode with leave-one-run-out cross-validation and get 74 % on data that turn out to be pure noise. What went wrong?',
      options: [
        {
          text: 'Leave-one-run-out uses too few folds; repeated random splits would have avoided this.',
          why: 'The number of folds is not the problem: any scheme gives inflated accuracy once the test runs have influenced voxel selection.',
        },
        {
          text: 'Feature selection reduced overfitting, so the 74 % is a valid estimate for these voxels.',
          why: 'Selecting voxels inside each training fold returns accuracy to chance on the same noise, which shows that the 74 % is an artefact.',
        },
        {
          text: 'The test runs helped choose the voxels, so the selection was circular.',
          correct: true,
          why: 'Selecting on all data is double dipping: the chosen voxels happen to separate the test trials by chance, so accuracy is inflated even without any effect.',
        },
      ],
    },
    {
      q: 'You try five voxel counts and report the best leave-one-run-out accuracy. Why is this a problem, and what is the fix?',
      options: [
        {
          text: 'The best of several noisy accuracies is biased upwards; tune with nested cross-validation.',
          correct: true,
          why: 'Even when all settings are equally good, the best of several noisy estimates exceeds their mean; nested cross-validation chooses the setting using training runs only.',
        },
        {
          text: 'It is fine, because each of the five accuracies was itself properly cross-validated.',
          why: 'Each accuracy is unbiased on its own, but choosing among them by test performance lets the test data influence the model.',
        },
        {
          text: 'It is a problem only if the five voxel counts give very different accuracies from each other.',
          why: 'The bias is largest when the settings are equally good, because then the choice is driven purely by noise.',
        },
      ],
    },
    {
      q: 'Conditions are blocked within runs, you correctly leave one run out, and you test accuracy against chance with a binomial test. Why may the false-positive rate still be too high?',
      options: [
        {
          text: 'Leave-one-run-out is biased upwards when conditions are blocked within runs.',
          why: 'Leaving whole runs out keeps the mean null accuracy at chance even with blocked order; the problem lies in the significance test.',
        },
        {
          text: 'Trials in the test run are correlated, but the binomial test assumes independence.',
          correct: true,
          why: 'Correlated trials make the spread of null accuracies wider than the binomial distribution assumes, so too many null data sets pass; use a permutation test that shuffles labels within runs.',
        },
        {
          text: 'The binomial test assumes chance is exactly 50 %, which is never true for two classes.',
          why: 'With balanced classes chance is 50 % in expectation; the issue is that the binomial variance is too small for dependent trials.',
        },
        {
          text: "The classifier's hyperparameters were not tuned with nested cross-validation.",
          why: 'Untuned defaults do not inflate false positives; the inflation comes from assuming independent trials in the test.',
        },
      ],
    },
  ],
  decoding: [
    {
      q: 'In a region, the mean response does not differ between faces and houses, yet a linear classifier decodes them at 80 % with leave-one-run-out cross-validation. What is the most plausible interpretation?',
      options: [
        {
          text: 'The result must be leakage, because a region without a mean difference carries no information.',
          why: 'Information can be carried by the pattern across voxels even when the mean does not differ; with correct leave-one-run-out folds, leakage is not the default explanation.',
        },
        {
          text: 'The region responds more strongly to faces, and the classifier is simply more sensitive than the mean.',
          why: 'Decoding does not imply a larger overall response; here the mean shows no difference at all.',
        },
        {
          text: 'Some voxels prefer faces and others houses; the classifier combines them.',
          correct: true,
          why: 'Averaging cancels differences in opposite directions, while a linear classifier uses them, and correlated noise makes such differences between voxels especially informative.',
        },
      ],
    },
    {
      q: 'You decode two tasks well above chance, but reaction times are much longer in one task. What should you check before interpreting the result as a difference in represented content?',
      options: [
        {
          text: 'Whether reaction time or difficulty alone can predict the condition labels.',
          correct: true,
          why: 'Decoding shows that patterns differ, not why; differences in reaction time, difficulty, attention or eye movements can be decoded instead of the content.',
        },
        {
          text: 'Whether a nonlinear classifier gives even higher accuracy on the same data.',
          why: 'Higher accuracy with another classifier does not separate content from confounds; nonlinear classifiers rarely help on fMRI data.',
        },
        {
          text: 'Whether accuracy exceeds chance in a permutation test shuffling labels within runs.',
          why: 'A valid permutation test establishes that information is present, but says nothing about whether it is the content or a confound.',
        },
      ],
    },
    {
      q: 'The largest weights of your linear classifier lie on voxels that show no difference between conditions. What is the best explanation?',
      options: [
        {
          text: 'The classifier overfit the training data, so the decoding result is invalid.',
          why: 'Cross-validated accuracy shows generalization; large weights on uninformative voxels are expected when they help cancel noise.',
        },
        {
          text: 'These voxels carry the information, which the univariate test failed to detect.',
          why: 'A voxel with no difference between conditions can still receive a large weight because it tracks noise shared with informative voxels.',
        },
        {
          text: 'Weights must be thresholded at zero before they can be interpreted as activations.',
          why: 'Thresholding does not change the problem: weights reflect noise structure as well as signal.',
        },
        {
          text: 'These voxels can help by cancelling noise they share with informative voxels.',
          correct: true,
          why: 'The classifier subtracts correlated noise using voxels that measure it, so weight maps cannot be read as activation maps.',
        },
      ],
    },
  ],
  'design-matrix': [
    {
      q: 'Each trial has a cue followed by a target 1 s later, and the cue and target betas are unstable and strongly anticorrelated across participants. What is the best fix?',
      options: [
        {
          text: 'Orthogonalize the target regressor with respect to the cue regressor.',
          why: "Orthogonalization leaves the target beta unchanged and gives the shared response to the cue, so it changes the cue beta's meaning without resolving the ambiguity.",
        },
        {
          text: 'In future data, jitter the cue-target interval and add cue-only trials.',
          correct: true,
          why: 'Collinearity comes from the design: varying the interval and adding partial trials decorrelate the regressors so each effect can be estimated.',
        },
        {
          text: 'Drop the cue regressor, since the target regressor captures its response.',
          why: 'The cue response would then be absorbed into the target beta, which would no longer measure the target alone.',
        },
        {
          text: 'Smooth the data more, to reduce the variance of the betas in each voxel.',
          why: 'Smoothing reduces voxel noise but not the correlation between regressors, which is what inflates the variance here.',
        },
      ],
    },
    {
      q: 'You orthogonalize regressor B with respect to regressor A. What changes in the model?',
      options: [
        {
          text: "B's beta becomes more precise and loses the shared variance, while A's beta is unchanged.",
          why: "It is the other way round: B's beta is unchanged, and A's beta changes because it now absorbs the shared variance.",
        },
        {
          text: 'Both betas now reflect only the unique effect of their own regressor.',
          why: "After orthogonalization A's beta includes everything A and B share, so it no longer reflects A's unique effect.",
        },
        {
          text: "B's beta is unchanged; A's beta now absorbs the variance A and B share.",
          correct: true,
          why: 'The fit is identical; orthogonalization only decides which regressor receives the shared variance, so it changes interpretation rather than removing collinearity.',
        },
      ],
    },
    {
      q: 'Instruction screens that drive strong visual responses are left unmodelled in a task. What happens to the condition effects measured against baseline?',
      options: [
        {
          text: 'They become part of the implicit baseline, which can shrink or invert effects.',
          correct: true,
          why: 'Every unmodelled period is baseline; strong responses during it raise the baseline and contaminate comparisons with it. Instructions, errors and button presses need their own columns.',
        },
        {
          text: 'Nothing, because the residuals absorb any events that are not modelled.',
          why: 'Unmodelled responses are not neatly absorbed: they raise the residual variance and bias any contrast with the baseline.',
        },
        {
          text: 'The condition effects grow, because the instruction screens add visual signal to the run.',
          why: 'Raising the baseline makes conditions look smaller relative to it, not larger.',
        },
      ],
    },
  ],
  'encoding-models': [
    {
      q: 'You fit a ridge encoding model, try ten values of the penalty, and report the test-set accuracy of the best one. What is wrong?',
      options: [
        {
          text: 'Nothing, because ridge regularization already protects against overfitting.',
          why: 'Ridge controls overfitting of the weights, but choosing the penalty by test accuracy lets the test data shape the model.',
        },
        {
          text: 'The penalty was chosen on the test data; choose it within the training set.',
          correct: true,
          why: 'Every choice, including the penalty, must be made within the training data; the test set is then used once, which is how cross-validation within training came close to the best test accuracy.',
        },
        {
          text: 'Ridge should be replaced by ordinary least squares, which needs no penalty at all.',
          why: 'With many correlated features OLS fits the training data almost perfectly but predicts new data poorly.',
        },
      ],
    },
    {
      q: "Features from a deep network predict a region's responses to natural images better than a hand-built semantic feature space. What is the most cautious conclusion?",
      options: [
        {
          text: 'The region represents what the deep network computes, since its features predict best.',
          why: 'Better prediction does not identify the represented content: the features may predict through correlated low-level properties.',
        },
        {
          text: 'The semantic model is wrong and should be discarded for this region.',
          why: 'A lower prediction accuracy shows the semantic description is a poorer predictor here, not that it carries no information about the region.',
        },
        {
          text: 'The features predict better here, perhaps via correlated low-level properties.',
          correct: true,
          why: 'Prediction is not explanation; including control feature spaces and partitioning variance tests whether a feature space adds unique predictive power.',
        },
      ],
    },
    {
      q: 'Held-out prediction accuracy is r = 0.3 in region A and r = 0.6 in region B. Can you conclude that the model describes region B better?',
      options: [
        {
          text: 'Yes, because both values come from the same model and the same held-out data.',
          why: 'Raw accuracy mixes model quality with data quality: noisier responses limit accuracy even for a perfect model.',
        },
        {
          text: 'Not without a noise ceiling: region A may simply have noisier responses.',
          correct: true,
          why: 'The noise ceiling, estimated from repeated test stimuli, gives the best accuracy possible in each region; comparing accuracy relative to it separates model quality from measurement noise.',
        },
        {
          text: 'Yes, as long as the same ridge penalty was used in both regions.',
          why: 'Using the same penalty does not equate the measurement noise in the two regions.',
        },
        {
          text: 'No, because correlation values can never be compared between regions.',
          why: "They can be compared, but only relative to each region's noise ceiling.",
        },
      ],
    },
  ],
  'functional-alignment': [
    {
      q: 'A classifier decodes object categories well within each participant, but after anatomical normalization, training on other participants gives near-chance accuracy. What is the most likely explanation?',
      options: [
        {
          text: "The fine-grained patterns are laid out differently in each person's cortex.",
          correct: true,
          why: 'Anatomical alignment registers areas and folds, not the idiosyncratic fine-scale topography; functional alignment maps each person into a common response space.',
        },
        {
          text: 'The participants represent the categories differently, so no shared code exists.',
          why: 'Hyperalignment shows that the information is shared; it is its spatial layout, not the distinctions, that differ between people.',
        },
        {
          text: 'Normalization was imprecise, and a better anatomical template would fix it.',
          why: 'Even perfect anatomical registration does not align fine-scale functional topographies, which vary independently of folds.',
        },
      ],
    },
    {
      q: 'You estimate hyperalignment on a category localizer and then evaluate between-subject classification on the same localizer data. Why is this a problem?',
      options: [
        {
          text: 'Hyperalignment can only be estimated from resting-state data, not task data.',
          why: 'It is usually estimated from a shared movie; connectivity hyperalignment is the variant that uses resting-state data.',
        },
        {
          text: "The rotation changes each participant's representational geometry, distorting the test.",
          why: "A Procrustes rotation is orthogonal and preserves the distances between each participant's patterns; the problem is that alignment and test share data.",
        },
        {
          text: 'The alignment was fitted to the test data, so it overstates the benefit.',
          correct: true,
          why: 'Transformations must be estimated on data independent of the test, such as a movie, like any other step fitted to data.',
        },
      ],
    },
    {
      q: 'After hyperalignment, between-subject classification slightly exceeds within-subject classification. How should you interpret this?',
      options: [
        {
          text: 'The common space contains more information than any individual brain does.',
          why: "The orthogonal rotation preserves each person's representational geometry; it does not add information.",
        },
        {
          text: 'The between-subject classifier had more training data than the within-subject one.',
          correct: true,
          why: 'Comparisons with within-subject accuracy should note the difference in training set size.',
        },
        {
          text: 'Individual differences in representation have been eliminated by the alignment.',
          why: 'Alignment does not remove all individual differences; idiosyncratic information is real and can be of interest.',
        },
        {
          text: 'The within-subject decoding analysis must have been done incorrectly.',
          why: 'This pattern is expected even with correct within-subject analyses, because of the larger training set between subjects.',
        },
      ],
    },
  ],
  'hrf-modeling': [
    {
      q: 'With a canonical HRF model, a region whose true response peaks about 2 s late still shows significant activation. Where is the mismatch most likely to cause trouble?',
      options: [
        {
          text: 'Nowhere: if the activation is detected, the model was adequate for it.',
          why: 'Detection can survive a mismatch while the amplitude is underestimated and the unfitted signal inflates the residuals.',
        },
        {
          text: 'In the amplitude estimates passed to the group analysis, biased downwards.',
          correct: true,
          why: 'Moderate HRF mismatches cause biased betas more than missed activations within a participant, and biased betas are what the group analysis compares.',
        },
        {
          text: 'In the false-positive rate, which rises sharply when the shape is wrong.',
          why: 'A mismatched shape reduces the fitted signal and adds to the residuals; it biases amplitudes rather than creating false positives.',
        },
      ],
    },
    {
      q: 'The response peaks 1 s earlier in region A than in region B. A colleague concludes that A is activated before B. What is the main problem?',
      options: [
        {
          text: 'A 1 s difference is smaller than a typical TR, so no HRF model can estimate it.',
          why: 'Latency differences of this size can be estimated, for example with derivatives or FIR; the issue is how to interpret them.',
        },
        {
          text: 'Latency should be compared using the canonical betas of the two regions instead.',
          why: 'The canonical beta is an amplitude, not a latency, and it is itself biased by latency differences.',
        },
        {
          text: 'HRF latency differs across regions for vascular reasons, not only neural timing.',
          correct: true,
          why: 'Differences in haemodynamics between regions can exceed neural timing differences; within a region, the vasculature is shared, so condition differences are more interpretable.',
        },
      ],
    },
    {
      q: 'You plan an FIR analysis of a design in which a target always follows a cue at a fixed interval and events are evenly spaced. What is the main problem?',
      options: [
        {
          text: 'FIR assumes the canonical shape, which a cue-target design violates.',
          why: 'FIR assumes no shape at all; that is its point.',
        },
        {
          text: 'There is no problem, because FIR is valid even for overlapping events.',
          why: 'FIR is valid for overlapping events only when timing varies enough for the bins to be separable.',
        },
        {
          text: 'FIR needs a long TR, otherwise there are too many bins to estimate.',
          why: 'Bins are typically one TR wide, and shorter TRs are fine; what matters is variation in event timing.',
        },
        {
          text: 'Without jitter, the FIR bins are confounded and their estimates unstable.',
          correct: true,
          why: 'FIR estimates the response bin by bin; with fixed intervals the bin columns are nearly collinear, so it needs enough events and jitter.',
        },
      ],
    },
  ],
  'model-based': [
    {
      q: 'A reward prediction-error regressor is strongly significant in the ventral striatum. What additional test best supports the claim that the region encodes prediction errors rather than reward?',
      options: [
        {
          text: 'Showing that the prediction-error regressor fits better than a reward-only regressor at the best learning rate.',
          why: 'Prediction errors and rewards are highly correlated, so the two regressors fit similarly; a small difference in fit does not settle the question.',
        },
        {
          text: 'Showing a positive reward effect and a negative expected-value effect.',
          correct: true,
          why: 'A prediction error is reward minus expectation; a reward-only region shows only the reward effect, while a prediction-error region shows both with opposite signs.',
        },
        {
          text: 'Showing that the effect survives whole-brain correction for multiple comparisons.',
          why: 'A stronger statistic does not distinguish the computation from correlated quantities; a reward-only voxel also gives a highly significant prediction-error effect.',
        },
        {
          text: 'Orthogonalizing the prediction-error regressor with respect to reward.',
          why: 'Orthogonalization only assigns the shared variance to reward; it does not test whether the region tracks expectation.',
        },
      ],
    },
    {
      q: 'You search for the learning rate that maximizes the striatal t value of the prediction-error regressor, and t barely changes between 0.1 and 0.8. What does this tell you?',
      options: [
        {
          text: 'The region is insensitive to learning, so the learning model does not apply to it.',
          why: 'A flat fit is expected even when the region does encode prediction errors; it reflects the regressors, not the region.',
        },
        {
          text: 'Any learning rate can be used, because the choice does not affect interpretation.',
          why: 'At small learning rates the prediction error approaches the reward itself, so the parameter changes what the regressor means even if the fit barely changes.',
        },
        {
          text: 'The fMRI data barely constrain the learning rate; fit it to behaviour instead.',
          correct: true,
          why: 'Regressors for different learning rates are highly correlated, so the neural fit is flat, and choosing the parameter on the same fMRI data is circular; behaviour, with checked parameter recovery, is the usual source.',
        },
      ],
    },
    {
      q: "In simulations with known parameter values, your model's individual learning rates cannot be recovered from behaviour. What is the most sensible response?",
      options: [
        {
          text: 'Estimate the learning rates from the fMRI data instead of behaviour.',
          why: 'The fMRI fit is usually even flatter across parameter values, and fitting on the same data is circular.',
        },
        {
          text: 'Proceed, since regressors are almost identical across learning rates anyway.',
          why: 'Unrecoverable parameters mean the model variables are poorly constrained; a model variable is only as meaningful as the model behind it.',
        },
        {
          text: 'Use hierarchical group-level parameters, or revise the model or task.',
          correct: true,
          why: 'When individual estimates are unreliable, group-level or hierarchical parameters are more stable; parameter recovery is part of validating the model before the fMRI analysis.',
        },
      ],
    },
  ],
  naturalistic: [
    {
      q: 'During a movie, a region responds strongly in every participant, yet its inter-subject correlation (ISC) is low. What is the most likely explanation?',
      options: [
        {
          text: 'It responds differently in each person; ISC measures consistency, not strength.',
          correct: true,
          why: 'ISC captures stimulus-driven activity shared across people; a strong but idiosyncratic response gives low ISC.',
        },
        {
          text: 'The region does not respond to the movie, and its strong signal is noise.',
          why: 'Low ISC does not mean no response; reading it that way is a listed pitfall.',
        },
        {
          text: 'ISC is underestimated, because leave-one-out rather than pairwise ISC was used.',
          why: 'Leave-one-out ISC is higher than pairwise ISC, not lower.',
        },
      ],
    },
    {
      q: 'You compute ISC for every pair of 20 participants and test the 190 pairwise values against zero with a one-sample t-test. What is wrong?',
      options: [
        {
          text: 'Nothing, because Fisher-transformed correlations are approximately normal.',
          why: 'Normality is not the issue; the pairwise values are not independent observations.',
        },
        {
          text: 'Pairs share participants and time series are autocorrelated, inflating significance.',
          correct: true,
          why: 'Each participant enters many pairs, and correlations between smooth time series are often large by chance; nulls that preserve autocorrelation and participant-level resampling address both.',
        },
        {
          text: 'The pairwise values should be Spearman rather than Pearson correlations.',
          why: 'The choice of correlation coefficient addresses neither the dependence between pairs nor the autocorrelation of the time series.',
        },
        {
          text: 'The t-test has too few degrees of freedom with only 20 participants.',
          why: 'Using 190 pairs gives too many degrees of freedom, not too few, because the pairs are not independent.',
        },
      ],
    },
    {
      q: 'Study A reports leave-one-out ISC of 0.5 with 40 participants; study B reports pairwise ISC of 0.3 with 15 participants for the same region. Can you conclude that the region was more synchronized in study A?',
      options: [
        {
          text: 'Yes, because a difference of 0.2 in correlation is large for ISC.',
          why: 'Part or all of the difference can come from the ISC variant alone, so its size is not informative here.',
        },
        {
          text: 'Yes, because study A had more participants and so a more accurate estimate.',
          why: 'More participants change leave-one-out values systematically, not only their precision.',
        },
        {
          text: 'No: leave-one-out ISC exceeds pairwise ISC and grows with group size.',
          correct: true,
          why: 'The average of the others is less noisy than any single person, so leave-one-out values exceed pairwise values and depend on group size.',
        },
      ],
    },
  ],
  'parametric-modulation': [
    {
      q: 'In Nilearn, you add a difficulty modulator with raw values 1 to 5. The main-effect beta is much smaller than expected. Why?',
      options: [
        {
          text: 'The modulated regressor captured the trial-by-trial variance, which reduces the main effect.',
          why: 'Trial-by-trial variation is not the issue: centring restores the main effect without changing the modulation beta.',
        },
        {
          text: 'Difficulty genuinely reduces the response, and the main effect reflects this.',
          why: 'The main effect shrinks even without any such effect, because of how the uncentred modulator overlaps the main regressor.',
        },
        {
          text: 'Uncentred, the main beta becomes the response at difficulty zero; centre it.',
          correct: true,
          why: 'An uncentred modulator nearly copies the main regressor; with centring, the main beta is the response at the average difficulty and the modulation beta is unchanged. Nilearn and FSL do not centre for you.',
        },
      ],
    },
    {
      q: 'A difficulty modulator is significant in prefrontal cortex. Reaction time increases with difficulty and was not modelled. What should you do before concluding that the region tracks difficulty?',
      options: [
        {
          text: 'Enter difficulty and reaction time jointly in the same model.',
          correct: true,
          why: 'Entered jointly, each beta reflects its unique effect; a model with one modulator credits it with any shared effect, and longer trials also mean more time on task.',
        },
        {
          text: 'Orthogonalize reaction time with respect to difficulty before entering it.',
          why: 'This gives difficulty all the shared variance again, exactly as if RT were left out.',
        },
        {
          text: 'Nothing, since reaction time is a behavioural measure, not a neural one.',
          why: 'Longer trials produce more neural activity simply from time on task, so RT can drive a spurious difficulty effect.',
        },
      ],
    },
    {
      q: 'In SPM, with modulators entered as difficulty then RT, difficulty is significant and RT is not. Reversing the order reverses the result. Which conclusion is justified?',
      options: [
        {
          text: 'Difficulty is the true effect, because it was entered first in the original analysis.',
          why: 'Entry order is an analysis choice; under serial orthogonalization the first modulator receives the shared variance whatever its true role.',
        },
        {
          text: 'The shared variance goes to whichever comes first; fit both jointly instead.',
          correct: true,
          why: 'Serial orthogonalization makes order decisive. Entered jointly, each beta reflects its unique effect, and the shared part is assigned to neither.',
        },
        {
          text: 'Both modulators are significant, because each was significant in one of the orders.',
          why: 'Each was significant only when it received the shared variance; the data cannot attribute that variance to either.',
        },
        {
          text: 'The analysis is invalid, because correlated modulators cannot be used in one model.',
          why: 'Correlated modulators can be entered together; their betas are unique effects with larger variance.',
        },
      ],
    },
  ],
  'roi-analysis': [
    {
      q: 'You select the 20 voxels with the highest t for faces > houses in your data, then report the mean faces > houses effect in them, which is large and significant. Why is this result untrustworthy?',
      options: [
        {
          text: 'Twenty voxels is too small an ROI, so the mean is dominated by a few noisy voxels.',
          why: 'Larger functional ROIs reduce the circular bias but do not remove it; size is not the core problem.',
        },
        {
          text: 'Selection favoured voxels with positive noise, inflating the effect.',
          correct: true,
          why: 'Selecting and testing with the same data and contrast is circular, and can give significant effects with no true effect; use an independent localizer, split data or an orthogonal contrast.',
        },
        {
          text: "The mean beta should have been replaced by the peak voxel's beta.",
          why: 'The peak voxel is noisier and even more inflated by selection on the same data.',
        },
      ],
    },
    {
      q: 'To avoid circularity, you define an ROI with faces > baseline and then test faces > houses within it. Is the selection independent of the test?',
      options: [
        {
          text: 'Yes, because selection and test use different contrasts with different weights.',
          why: 'Different contrasts can still be correlated; what matters is whether they are orthogonal for the design.',
        },
        {
          text: 'Yes, as long as the selection threshold is strict, such as p < 0.001 uncorrected.',
          why: 'A stricter threshold increases selection bias for any correlated test; it does not create independence.',
        },
        {
          text: 'Not necessarily: both contain the faces beta, so they are correlated.',
          correct: true,
          why: 'The noise in the two contrast estimates is correlated because both include the faces beta: voxels selected for high faces responses also tend to have positive noise in faces > houses. Use an independent localizer run or check that the contrasts are orthogonal.',
        },
      ],
    },
    {
      q: 'Two studies report percent signal change computed as beta divided by baseline times 100, one with 1 s events and one with 20 s blocks. Why can the values not be compared?',
      options: [
        {
          text: 'Blocked designs always produce larger percent signal changes, which must be halved.',
          why: 'There is no fixed correction factor; the conversion depends on how the regressor was scaled and on the event duration and spacing.',
        },
        {
          text: 'Percent signal change is only defined for blocked designs, not for events.',
          why: 'It can be computed for events too, by scaling the beta by the height of the regressor for one isolated event.',
        },
        {
          text: 'Baseline values differ between scanners, so percent values are never comparable.',
          why: "Dividing by the baseline removes scanner scaling; the problem is that the beta is in the regressor's units.",
        },
        {
          text: "The beta is in its regressor's units, which depend on duration and spacing.",
          correct: true,
          why: "The regressor's height depends on event duration, spacing and HRF scaling; scaling the beta by the peak of the regressor for one isolated event gives a value that means the same in any design.",
        },
      ],
    },
  ],
  rsa: [
    {
      q: 'Using Euclidean distances between condition patterns, every pair of conditions looks clearly distinct, even in a control region with no stimulus information. Why?',
      options: [
        {
          text: 'Noise adds to every Euclidean distance, so they are biased upwards.',
          correct: true,
          why: 'Without a meaningful zero, noise makes patterns look different. Cross-validated distances multiply pattern differences from independent runs, so noise cancels and pure noise gives distances near zero.',
        },
        {
          text: 'The control region carries information after all, since Euclidean distance is unbiased.',
          why: 'Euclidean distance is positively biased: its expectation includes twice the noise variance.',
        },
        {
          text: 'Euclidean distance ignores the mean of each pattern; correlation distance would fix this.',
          why: 'It is correlation distance that ignores the mean, and it is also distorted by noise.',
        },
      ],
    },
    {
      q: 'Your best model RDM correlates with the data at 0.25, while the lower bound of the noise ceiling is 0.40. What does this mean?',
      options: [
        {
          text: 'The model is as good as these data allow, so no better model can be found.',
          why: 'That would be the case if the model reached the ceiling; here it falls well below the lower bound.',
        },
        {
          text: 'The data are too noisy to tell any model apart from the truth.',
          why: 'A lower bound of 0.40 shows that participants share substantial structure that a model could capture.',
        },
        {
          text: 'The model misses structure that is shared across participants.',
          correct: true,
          why: 'The ceiling estimates the best fit possible given between-participant variability; a model below its lower bound misses shared, explainable structure.',
        },
      ],
    },
    {
      q: 'Model A fits the data RDM with p < 0.001 and model B with p = 0.03, each tested against zero. Can you conclude that model A is better?',
      options: [
        {
          text: "Yes, because its p-value is much smaller than model B's.",
          why: 'Comparing p-values of separate tests is not a comparison; the difference between the fits may not be significant.',
        },
        {
          text: "Yes, provided both fits used Kendall's tau-A, which handles ties.",
          why: 'The comparison statistic matters, but the conclusion still needs a direct test of the difference between models.',
        },
        {
          text: 'No; only a model that reaches the noise ceiling can be called better.',
          why: 'The noise ceiling shows how much is left to explain, but a direct comparison is what tests which model fits better.',
        },
        {
          text: 'No: the two models must be compared with a direct test of their difference.',
          correct: true,
          why: 'Pairwise tests between models, across participants and ideally stimuli, are needed to claim that one is better; the noise ceiling shows how far either is from the best possible fit.',
        },
      ],
    },
  ],
  searchlight: [
    {
      q: 'A searchlight map with a radius of 3 voxels shows a significant cluster about the size of one sphere. What can you conclude about where the information is?',
      options: [
        {
          text: 'Every voxel in the cluster carries information, which gives the cluster its size.',
          why: 'The value at each voxel describes its sphere, so a single informative voxel makes every sphere containing it significant.',
        },
        {
          text: 'Information lies somewhere in these spheres, possibly in a single voxel.',
          correct: true,
          why: 'Searchlight maps dilate effects to the size and shape of the sphere, so cluster size reflects the sphere; follow-up ROI analyses on independent data are needed to localize the information.',
        },
        {
          text: 'The information is a broad, weak pattern, because small effects would not be detected.',
          why: 'A strong effect in a single voxel produces a sphere-sized cluster just as well, so the cluster does not reveal the spatial extent of the information.',
        },
      ],
    },
    {
      q: 'A searchlight decodes two conditions in a region. A colleague concludes that the region codes them in a fine-grained pattern. What should you check?',
      options: [
        {
          text: 'Whether a nonlinear classifier decodes even better in the same spheres.',
          why: 'Better decoding with another classifier would not distinguish a fine-grained pattern from a uniform difference.',
        },
        {
          text: 'Whether the radius was large enough, at least 3 voxels, to capture a pattern.',
          why: 'Radius affects sensitivity and dilation, but no radius tells a pattern from a uniform activation.',
        },
        {
          text: 'Nothing: decoding is by definition evidence of a multivoxel pattern.',
          why: 'A classifier uses any difference available, including a uniform mean shift; decoding alone does not show a fine-grained code.',
        },
        {
          text: 'Whether a univariate activation difference in the region could explain it.',
          correct: true,
          why: 'A sphere overlapping a uniform activation difference decodes as well as one containing a fine-grained pattern; checking the univariate effect tells them apart.',
        },
      ],
    },
    {
      q: 'A one-sample t-test of searchlight accuracy minus chance across participants is significant in a region. What does this show?',
      options: [
        {
          text: 'Information in at least some participants, not necessarily in most.',
          correct: true,
          why: 'Accuracy cannot fall meaningfully below chance, so a positive mean can be driven by a subset of participants; permutation-based inference is preferred.',
        },
        {
          text: 'That most participants carry information about the conditions in this region.',
          why: 'This is a listed pitfall: a significant mean above chance does not show that the effect is typical.',
        },
        {
          text: 'Nothing, because accuracies are not normally distributed, so the test is invalid.',
          why: 'The issue is interpretive: the test is not wrong, but it answers whether some participants have information, not whether most do.',
        },
      ],
    },
  ],
  'single-trial': [
    {
      q: 'In a design with trials 2.5 s apart, LSA trial estimates alternate between too high and too low from one trial to the next. What is the explanation?',
      options: [
        {
          text: 'The HRF is mis-specified, so every second trial is fitted at the wrong latency.',
          why: 'An HRF mismatch adds error, but the alternating pattern arises even with the correct HRF, from overlapping regressors.',
        },
        {
          text: 'Overlapping regressors make neighbouring estimation errors anticorrelated.',
          correct: true,
          why: "Correlated neighbouring regressors leave the GLM unable to split the shared signal reliably: when one estimate is too high its neighbour's tends to be too low. LSS, ridge or longer SOAs reduce this.",
        },
        {
          text: 'True responses alternate from trial to trial because of repetition suppression.',
          why: 'Real adaptation could alter responses, but the alternation described here is an estimation artefact of overlapping regressors.',
        },
      ],
    },
    {
      q: 'Every participant saw the same fixed trial order, and patterns of trials within a run are more similar for the same condition than for different conditions. What is the main concern?',
      options: [
        {
          text: 'None, since the effect replicates consistently across all participants.',
          why: 'Consistency is expected if the artefact comes from a trial order shared by everyone, so it does not support a real effect.',
        },
        {
          text: 'The patterns should have been smoothed before computing their similarity.',
          why: 'Smoothing changes the geometry and does nothing about dependence between trials.',
        },
        {
          text: 'Same-run estimates are dependent, and a shared order makes this systematic.',
          correct: true,
          why: 'Collinearity and autocorrelation make same-run estimates dependent for every estimator; a shared order turns this into a systematic group effect. Randomize order per participant and pair patterns across runs.',
        },
      ],
    },
    {
      q: 'You estimate single-trial betas with GLMsingle using its default settings. What happens to the amplitudes after the ridge step?',
      options: [
        {
          text: 'They stay shrunk toward zero, so magnitudes are understated.',
          why: 'By default GLMsingle applies a post-hoc scale and offset per voxel that restores the range of the unregularized betas.',
        },
        {
          text: 'They are converted to t-values.',
          why: 'GLMsingle returns betas in percent signal change by default, not t-values.',
        },
        {
          text: 'They are inflated by the data-driven noise regressors.',
          why: 'Noise regressors remove variance unrelated to the task; they do not systematically inflate the betas.',
        },
        {
          text: 'Each voxel is rescaled to match its unregularized betas, keeping percent-signal-change units.',
          correct: true,
          why: 'Magnitudes stay interpretable, but shrinkage still changes the relative trial-to-trial values, especially in low-SNR voxels.',
        },
      ],
    },
  ],
} satisfies SectionQuizzes;
