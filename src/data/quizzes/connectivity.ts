import type { SectionQuizzes } from '../quiz';

export default {
  'beta-series': [
    {
      q: 'Your event-related design has trials every 3 to 5 seconds, so responses overlap. Which single-trial estimator suits a beta-series analysis?',
      options: [
        {
          text: 'LSA, because one model with a regressor per trial gives unbiased estimates.',
          why: 'LSA is adequate only when trials are well separated; with overlapping responses its estimates of neighbouring trials anticorrelate and become very noisy.',
        },
        {
          text: "Either, because both recover each trial's amplitude about equally well.",
          why: 'Similar recovery of single amplitudes does not mean similar power: in fast designs LSS detects coupling changes far more often than LSA.',
        },
        {
          text: 'LSS, because it gives more stable estimates when responses overlap.',
          correct: true,
          why: 'One model per trial, with the other trials as nuisance regressors, is more stable in fast designs, at the cost of smoothing the estimates over neighbouring trials.',
        },
        {
          text: 'Neither: fit one regressor per condition and correlate the residuals.',
          why: 'That is residual correlation, a different method that removes the evoked responses beta series is built on.',
        },
      ],
    },
    {
      q: 'In a block design, gPPI shows that two regions are more coupled during condition A than B, but beta-series correlation over the trials shows no difference. What is the most likely explanation?',
      options: [
        {
          text: 'gPPI produced a false positive, since beta series is more robust to HRF mismatch.',
          why: 'Beta series does depend less on the HRF, but that does not make the gPPI result false; the two methods look at different signals.',
        },
        {
          text: "The regions' HRFs differ, and HRF differences cancel beta-series effects.",
          why: "A region-specific HRF mostly scales that region's betas, which leaves their correlation across trials largely unchanged.",
        },
        {
          text: 'Beta series needs block designs, so trials were the wrong unit of analysis.',
          why: 'It is the reverse: blocks give only a handful of points per condition, so beta series suits event-related designs with many trials.',
        },
        {
          text: 'Beta series only sees evoked responses, not coupling in background activity.',
          correct: true,
          why: 'Spontaneous fluctuations are absorbed by the error term of the single-trial model, so a change in sustained coupling is visible to PPI but not to beta series.',
        },
      ],
    },
    {
      q: 'In one participant, the within-run Fisher z test of the beta-series difference between conditions gives p = 0.001 (LSS, fast design). Why should you not rely on it?',
      options: [
        {
          text: 'Neighbouring trial estimates share errors, so the test overstates the number of independent trials.',
          correct: true,
          why: 'LSS makes neighbouring estimates positively correlated (LSA anticorrelated), so the effective number of trials is smaller and p is too small; base inference on a group test.',
        },
        {
          text: 'Fisher z should not be applied to correlations of beta estimates, only to correlations of time series.',
          why: 'The Fisher transform is appropriate for beta-series correlations; the problem lies in the independence assumption of the test.',
        },
        {
          text: 'The test is too conservative in fast designs, so the true p value is smaller still.',
          why: 'Dependent estimates make the within-run test too liberal, not too conservative.',
        },
      ],
    },
  ],
  'compare-fc-estimators': [
    {
      q: 'You want the direct associations among 100 regions, and each participant has 200 volumes. Which estimator fits best?',
      options: [
        {
          text: 'Pearson correlation, because it detects direct links as well as any estimator.',
          why: 'Pearson detects direct links well but also gives sizeable values to pairs that are only indirectly related, so it does not answer a question about direct associations.',
        },
        {
          text: 'Partial correlation from a Ledoit-Wolf covariance (or the graphical lasso).',
          correct: true,
          why: 'Regularization keeps partial correlation stable with about two volumes per region while still removing most indirect associations; the graphical lasso adds sparsity.',
        },
        {
          text: 'Sample partial correlation, because it removes indirect links with no tuning.',
          why: 'With only two volumes per region the inverted sample covariance is extremely noisy; the sample version needs many more volumes than regions.',
        },
        {
          text: 'Tangent-space embedding, the most consistent estimator across cohorts.',
          why: 'Tangent coordinates describe deviations from a group reference and suit comparisons between people, not the identification of direct links.',
        },
      ],
    },
    {
      q: 'Pearson correlation is the most reproducible estimator between the two halves of a run. Why does that not make it the most accurate measure of connectivity?',
      options: [
        {
          text: 'Pearson needs no tuning parameter, which inflates its split-half reliability.',
          why: 'The absence of a tuning parameter does not inflate reliability; the reason is what the measure includes.',
        },
        {
          text: 'Pearson gives the largest values, and large values are always more reliable.',
          why: 'Larger values are not automatically more reproducible; the point is that shared, stable signals contribute to its edges.',
        },
        {
          text: 'Shared confounds such as residual motion or the film raise it in both halves alike.',
          correct: true,
          why: 'Reliability is not validity: signals shared by many regions are reproducible within a session, so they increase reliability while adding variance that is not direct coupling.',
        },
      ],
    },
    {
      q: 'A colleague wants to know whether region A drives region B at rest and plans to use partial correlation because it removes indirect links. What do you advise?',
      options: [
        {
          text: 'None of these estimators gives direction; that needs an effective connectivity model.',
          correct: true,
          why: 'Correlation, partial correlation and their regularized versions are symmetric; direction requires a model of directed influence and is far harder to estimate than presence.',
        },
        {
          text: 'Use the graphical lasso instead, because the zeros of its precision matrix give direction.',
          why: 'Zeros in the precision matrix mark conditional independence: which pairs are directly associated, not which way influence flows.',
        },
        {
          text: 'Partial correlation is fine: a positive value means that A influences B.',
          why: 'Partial correlation is symmetric, with the same value from A to B as from B to A.',
        },
        {
          text: 'Use the tangent-space embedding, which separates sending from receiving regions.',
          why: "Tangent coordinates express how a person's symmetric covariance deviates from the group's; they carry no directional information.",
        },
      ],
    },
  ],
  'compare-parcellations': [
    {
      q: 'A new functional parcellation with 400 parcels is reported to be more homogeneous than a 116-region anatomical atlas. What is the main problem with this comparison?',
      options: [
        {
          text: 'Smaller parcels are more homogeneous anyway; compare at equal size against a size-matched null.',
          correct: true,
          why: 'Much of the difference between parcellations comes from parcel size; a method adds something only if it beats random parcels of the same size.',
        },
        {
          text: 'Anatomical atlases are always the more homogeneous, so the result must contain an error.',
          why: 'Anatomical atlases are generally less homogeneous than functional ones; the issue is that this comparison confounds method with parcel size.',
        },
        {
          text: 'Homogeneity should be measured on the fitting data, not on held-out data, to be fair.',
          why: 'It is the reverse: homogeneity on the fitting data is inflated, so held-out data give the fairer score.',
        },
      ],
    },
    {
      q: 'Two studies of the same population report small-worldness of about 2 and about 50. What is the most likely explanation?',
      options: [
        {
          text: 'One of the studies has a coding error, since a network property cannot vary that much.',
          why: 'Small-worldness does vary that much between atlases and node counts in the same data, so no error is needed to explain it.',
        },
        {
          text: 'The two samples must differ in brain organization, despite coming from one population.',
          why: 'Possible in principle, but the atlas and number of nodes alone can change graph measures by this much.',
        },
        {
          text: 'Small-worldness depends mainly on scan length, so the longer study gives larger values.',
          why: 'Scan length affects the noise of the edges, but the main driver of such differences is the parcellation, especially the number of nodes.',
        },
        {
          text: 'They used different atlases or numbers of nodes, and graph measures change with both.',
          correct: true,
          why: 'Graph measures are properties of the data and the parcellation together, so they can be compared only at the same scale and with the same atlas.',
        },
      ],
    },
    {
      q: 'Each participant has 10 minutes of rest, and you want to compare connections between patients and controls. Should you use parcels fitted to each person?',
      options: [
        {
          text: 'Yes, because individual parcels are the most homogeneous and so always the best choice.',
          why: 'Homogeneity in one person is only one criterion; for a group comparison the nodes must correspond across people.',
        },
        {
          text: 'No: with little data they are unreliable, and nodes would differ between people.',
          correct: true,
          why: 'Individual parcels need a lot of data per person and make edges incomparable across people; a group atlas keeps nodes the same in everyone.',
        },
        {
          text: 'Yes, provided the parcels are fitted on the same data used for the group comparison.',
          why: 'Fitting and testing on the same data adds circularity; it does not solve the problem of nodes that differ between people.',
        },
      ],
    },
  ],
  'compare-task-connectivity': [
    {
      q: 'Your block design has three conditions and you want to test task-dependent coupling with a seed. Which method fits best?',
      options: [
        {
          text: 'Standard PPI, contrasting each pair of conditions in a separate model.',
          why: 'Standard PPI is built for two conditions and leaves task variance unmodelled; with more conditions gPPI fits better.',
        },
        {
          text: 'Beta-series correlation, treating each block of a condition as one trial.',
          why: 'With only ten or twenty blocks per condition, the correlation is computed over too few points to be useful.',
        },
        {
          text: 'Generalized PPI, with one interaction term and one task regressor per condition.',
          correct: true,
          why: 'gPPI handles any number of conditions and was the most powerful option for block designs.',
        },
        {
          text: 'Correlate the raw time series separately within the blocks of each condition.',
          why: 'Without removing the task responses, shared evoked activity dominates the correlation and confounds coupling with activation.',
        },
      ],
    },
    {
      q: 'Residual correlation by condition gives significant coupling changes in 12 % of simulated runs that contain no change. What is the most likely cause?',
      options: [
        {
          text: 'The task responses were not regressed out before the residuals were correlated.',
          why: 'The method does remove the task responses; the false alarms arise in the test itself.',
        },
        {
          text: 'Autocorrelation lowers the effective df, but the test uses the number of volumes.',
          correct: true,
          why: 'Autocorrelated volumes carry less independent information, so a test treating them as independent exceeds its nominal 5 % false-alarm rate.',
        },
        {
          text: 'Residual correlation cannot see background coupling, so its tests are unstable.',
          why: 'Background coupling is precisely what residual correlation sees; it is evoked coupling that it removes.',
        },
      ],
    },
    {
      q: "You suspect that the target region's HRF peaks about 2 seconds later than the canonical one. Which method is likely to lose the least power?",
      options: [
        {
          text: 'Standard PPI, because deconvolution corrects the seed for whatever HRF it has.',
          why: 'Deconvolution assumes an HRF; if the assumed HRF is wrong for the target, the interaction regressor no longer lines up with its response.',
        },
        {
          text: 'PPI without deconvolution, because its regressor does not depend on any HRF.',
          why: 'It still uses a convolved task regressor and the BOLD seed, and it is the wrong regressor in event-related designs anyway.',
        },
        {
          text: "Beta series, because a delayed HRF mostly rescales that region's trial betas.",
          correct: true,
          why: "Scaling all of a region's betas leaves their correlation across trials largely intact, whereas the PPI family needs its interaction regressor to match the target's response.",
        },
      ],
    },
  ],
  dcm: [
    {
      q: 'Fitted to real data, the winning DCM lets attention modulate two connections; the two effects are large, of opposite sign and have a posterior correlation of −0.96. How should you report them?',
      options: [
        {
          text: 'As two strong attention effects, since the model has the highest evidence.',
          why: 'High evidence for the model does not mean each parameter is well determined: with a correlation near −1, a larger effect on one connection is offset by a smaller one on the other.',
        },
        {
          text: 'As a well-determined combination of two effects that cannot be separated, ideally alongside a family comparison or simpler models.',
          correct: true,
          why: 'The data constrain what the two effects do together, not each one; report the correlation and ask the question at the level the data can answer, such as forward against backward families.',
        },
        {
          text: 'By dropping the model, because opposite-signed modulations are impossible.',
          why: 'Negative modulations are allowed and sometimes plausible; the problem is that these two parameters trade off, not their signs.',
        },
      ],
    },
    {
      q: 'In one participant, the model in which attention modulates V1 → V5 has a log evidence 4 higher than the model in which it modulates SPC → V5. What does this tell you?',
      options: [
        {
          text: 'Attention acts on the V1 → V5 connection in this brain, with about 98 % certainty.',
          why: 'The probability is conditional on the models compared: a model outside the set, or one that contains both effects, could explain the data as well or better.',
        },
        {
          text: 'Among the models compared, the data favour the forward model strongly, with a Bayes factor of about 55.',
          correct: true,
          why: 'A log Bayes factor of 4 means the data are about e⁴ ≈ 55 times more probable under one model than the other; it ranks the hypotheses you wrote down, nothing more.',
        },
        {
          text: 'Nothing, because the difference is below the threshold of 10 needed for strong evidence.',
          why: 'By the usual convention a log Bayes factor above 3 (a ratio of about 20) is already called strong evidence.',
        },
      ],
    },
    {
      q: 'Fifteen participants weakly favour model A (log Bayes factors of 1 to 2) and one participant favours model B with a log Bayes factor of 60. Which group analysis should you trust?',
      options: [
        {
          text: 'Fixed effects, because summing log evidences uses all the information in the data.',
          why: 'Summing assumes every participant uses the same model, so a single participant with a very large Bayes factor decides the result for the whole group.',
        },
        {
          text: 'Random-effects BMS, because it estimates how frequent each model is in the population.',
          correct: true,
          why: 'Treating the model as a random effect counts each participant once; it is robust to outliers and reports expected frequencies and exceedance probabilities.',
        },
        {
          text: 'Neither: average the parameter estimates of model B across participants instead.',
          why: 'Averaging parameters of a model most participants do not support skips the question the comparison was meant to answer.',
        },
      ],
    },
    {
      q: 'You want to know whether attention changes the forward input to V5 at all, whatever else it does. You have eight models that differ in several respects. What is the most direct analysis?',
      options: [
        {
          text: 'Pick the single best model and check whether it contains a modulated V1 → V5 connection.',
          why: 'The best model can win by a small margin over many close competitors; its other features are confounded with the question.',
        },
        {
          text: 'Compare families: models with and without attentional modulation of V1 → V5, pooling the evidence within each family.',
          correct: true,
          why: 'Family-level inference removes uncertainty about the other aspects of model structure and answers the question about the feature of interest.',
        },
        {
          text: 'Fit the largest model only, since it contains every possible effect.',
          why: 'The full model is usually not the most probable one, and its parameters are less precise; the evidence for a feature comes from comparing models with and without it.',
        },
      ],
    },
  ],
  'dynamic-fc': [
    {
      q: 'With 30-volume windows, the correlation between two regions ranges from about 0 to 0.6 across a resting run. What can you conclude?',
      options: [
        {
          text: 'Coupling changes over time, because a range of 0.6 is too large to be noise.',
          why: 'A correlation from 30 volumes has a standard error of roughly 0.18 before autocorrelation, so fluctuations of this size occur even when coupling is constant.',
        },
        {
          text: 'The regions are not connected, since a real connection would give a stable r.',
          why: 'A constant underlying coupling still produces fluctuating windowed estimates; the variability says nothing about whether the regions are connected.',
        },
        {
          text: 'Nothing until you lengthen the windows, which removes noise but keeps real dynamics.',
          why: 'Longer windows reduce noise but also blur real changes, and the remaining variation still needs a null model.',
        },
        {
          text: 'Nothing yet: the fluctuations must be compared with stationary surrogate data.',
          correct: true,
          why: 'Windowed correlations always fluctuate; the question is whether they vary more than surrogates with the same spectra and static correlations.',
        },
      ],
    },
    {
      q: 'Why do multivariate phase-randomized surrogates add the same random phase to every region at each frequency?',
      options: [
        {
          text: 'To keep every spectrum and the static correlations but destroy time-varying coupling.',
          correct: true,
          why: 'Shared phases preserve each spectrum and every cross-spectrum, so the surrogates are stationary with the same static structure; excess variability in the data then argues against stationarity.',
        },
        {
          text: "To remove each region's power spectrum, so autocorrelation cannot cause fluctuations.",
          why: 'The amplitudes are left unchanged, so spectra and autocorrelation are preserved; that is what makes the null fair.',
        },
        {
          text: 'To make the surrogates uncorrelated, so that any correlation in the data counts as dynamic.',
          why: 'Independent phases per region would destroy the static correlations, and a null without them would be beaten too easily.',
        },
      ],
    },
    {
      q: 'K-means on windowed connectivity yields four states, and high-motion participants spend more time in one of them. What is the most important caveat?',
      options: [
        {
          text: 'Four states is too few; asking for more would separate motion states from neural ones.',
          why: 'More clusters still come out of noise, and the number of states does not remove the influence of motion on the windows.',
        },
        {
          text: 'Clustering finds states even in stationary data, and motion alters windowed correlations.',
          correct: true,
          why: 'States must be checked against surrogates and against windowed motion; much apparent dynamics at rest reflects sampling variability, head motion and arousal.',
        },
        {
          text: 'None: states found by k-means show that connectivity is dynamic, whatever their cause.',
          why: 'Clustering stationary data still yields states, so states are not evidence of dynamics on their own.',
        },
        {
          text: 'A hidden Markov model would avoid the problem, because it does not use windows.',
          why: 'HMMs also always return states and need the same null comparisons and motion checks.',
        },
      ],
    },
  ],
  'effective-connectivity': [
    {
      q: 'Granger causality on BOLD consistently points from region B to region A across most participants. What is the most cautious interpretation?',
      options: [
        {
          text: 'B drives A, because the asymmetry is reproducible across most participants.',
          why: 'Reproducible is not causal: a consistent regional difference in haemodynamic delay would produce the same reproducible asymmetry.',
        },
        {
          text: 'B drives A, provided that the data were acquired with a short TR.',
          why: 'Faster sampling does not remove regional differences in HRF timing, which still produce an apparent lead.',
        },
        {
          text: 'B may simply have an earlier HRF than A, so neural direction is not established.',
          correct: true,
          why: 'Neural lags are tens of milliseconds while HRF timing differs by a second or more between regions, so the haemodynamic lead can dominate or reverse the inferred direction.',
        },
        {
          text: 'A drives B, since Granger causality on BOLD reports the reverse of the true direction.',
          why: 'There is no systematic reversal; the reported direction depends on the relative haemodynamic and neural delays.',
        },
      ],
    },
    {
      q: 'A DCM analysis that assumes the canonical HRF in both regions gives strong evidence for the model in which B drives A. What should you check first?',
      options: [
        {
          text: 'Whether the log Bayes factor exceeds 3, since strong evidence rules out modelling artefacts.',
          why: "Model evidence is conditional on the model's assumptions; a wrong HRF can make the wrong architecture win decisively.",
        },
        {
          text: "Whether the result survives when each region's haemodynamics are estimated.",
          correct: true,
          why: 'With a fixed HRF, a region whose response is earlier looks like the driver; estimating regional haemodynamics removes that bias, though the remaining evidence is often much weaker.',
        },
        {
          text: 'Whether Granger causality on the same time series points in the same direction.',
          why: 'Granger causality on BOLD is confounded by the same haemodynamic delays, so agreement adds no independent evidence.',
        },
      ],
    },
    {
      q: 'Your DCM includes regions A and B, but an unmodelled region C sends input to both. What will this do to the results?',
      options: [
        {
          text: 'The shared input from C can show up as a connection between A and B.',
          correct: true,
          why: 'An unmodelled common driver makes A and B covary, and the model can only explain that through its own connections or inputs.',
        },
        {
          text: 'Nothing, because DCM estimates influences only among the regions included.',
          why: 'Conclusions apply only to the included regions, but the shared input still shapes their signals and must be explained by something in the model.',
        },
        {
          text: "DCM will detect C's influence automatically and add C to the winning model.",
          why: 'DCM chooses among the models it is given; it tests hypotheses about regions already identified and is not a search.',
        },
      ],
    },
  ],
  'fc-estimators': [
    {
      q: 'In a chain A to B to C, regions A and C correlate at r = 0.4. A colleague hopes that a much longer scan will shrink this Pearson correlation towards zero. What do you tell them?',
      options: [
        {
          text: 'Yes: indirect correlations are estimation noise, which averages out with more volumes.',
          why: 'The A-C correlation is a real shared fluctuation relayed through B; more data estimates it more precisely rather than removing it.',
        },
        {
          text: 'Yes, but only once the correlations have been Fisher z-transformed.',
          why: 'The Fisher transform only makes correlations approximately normal; it does not remove indirect associations.',
        },
        {
          text: 'No, because longer scans add head motion, which raises all correlations.',
          why: 'Motion can raise correlations, but the main reason is that correlation includes relayed associations by definition.',
        },
        {
          text: 'No: the relayed correlation is real; only partial correlation given B approaches zero.',
          correct: true,
          why: 'More data does not make a correlation direct; conditioning on the other regions, as partial correlation does, removes the indirect association.',
        },
      ],
    },
    {
      q: 'You use a 400-region atlas with 300 volumes per participant and want partial correlations. What happens with the sample covariance, and what should you do?',
      options: [
        {
          text: 'It cannot be inverted with fewer volumes than regions; use Ledoit-Wolf or the graphical lasso.',
          correct: true,
          why: 'The sample covariance has rank at most T - 1; regularized estimators can always be inverted and keep partial correlations stable.',
        },
        {
          text: 'It works, but partial correlations are smaller than full ones, so lower the threshold.',
          why: 'Partial correlations are indeed smaller, but here the sample covariance cannot be inverted at all, so there is nothing to threshold.',
        },
        {
          text: 'It works if the series are band-pass filtered first, which reduces their noise enough.',
          why: 'Filtering does not add independent samples; it increases autocorrelation and leaves the matrix rank-deficient.',
        },
      ],
    },
    {
      q: "In a prediction study, a researcher plots one participant's tangent-space matrix and describes its strongest edges as that person's strongest connections. What is wrong?",
      options: [
        {
          text: "Nothing: tangent coordinates are the most accurate estimate of each person's connectivity.",
          why: "Tangent coordinates were designed to make linear statistics valid across people, not to describe one person's network.",
        },
        {
          text: 'Tangent edges are deviations from the group reference, not the coupling itself.',
          correct: true,
          why: 'Each covariance is whitened by a group reference before the matrix logarithm, so an edge expresses relative coupling, which suits comparisons and prediction.',
        },
        {
          text: 'Tangent values must first be Fisher z-transformed before they can be interpreted.',
          why: 'The Fisher transform applies to correlations; tangent coordinates come from a matrix logarithm and do not need it.',
        },
        {
          text: 'Tangent matrices are sparse, so the strongest edges are only those the penalty kept.',
          why: 'That describes the graphical lasso; the tangent embedding has no sparsity penalty.',
        },
      ],
    },
  ],
  gradients: [
    {
      q: "You compute gradients separately in young children and in adults, align the children's gradients to the adult template with a Procrustes rotation, and find almost no difference. What should you check before concluding that the gradients are the same?",
      options: [
        {
          text: 'Whether more gradients should be aligned, since alignment only fails with too few axes.',
          why: 'Adding axes does not address the problem: alignment by construction maximizes agreement with the template.',
        },
        {
          text: 'Nothing: alignment is required for comparison, so the aligned result is the right one.',
          why: 'Alignment is needed to compare values, but it is a strong assumption; it should follow, not replace, inspection of the unaligned gradients.',
        },
        {
          text: 'The unaligned gradients and their eigenvalues, since alignment can hide a reordering.',
          correct: true,
          why: "Procrustes can permute and flip axes to match the template; if the children's first two gradients are swapped, alignment turns that into a small difference in aligned values.",
        },
      ],
    },
    {
      q: "With only 40 regions, you keep the top 10 % of each row's connections, a common default. The first eigenvalue takes all the structure and gradient 1 simply separates two groups of regions. What happened?",
      options: [
        {
          text: 'The affinity graph broke into disconnected pieces, and gradient 1 just labels them.',
          correct: true,
          why: 'High sparsity with few regions can disconnect the graph; the first eigenvector then marks the pieces and says nothing about organization. Use finer resolution or keep more connections.',
        },
        {
          text: 'The brain has two independent systems, which appear once the noise is removed.',
          why: 'The split is a property of the over-sparsified graph, not a discovery about the brain.',
        },
        {
          text: 'The diffusion map failed, and PCA on the same affinity would give the true gradient.',
          why: 'Changing the embedding does not repair a disconnected affinity matrix; the sparsity and resolution are the problem.',
        },
        {
          text: 'Negative correlations were kept at high sparsity and formed two opposing clusters.',
          why: 'Sparsification keeps only the strongest connections in each row, so negative values are set to zero.',
        },
      ],
    },
    {
      q: 'Two regions lie at almost the same position on the principal gradient, but their correlation with each other is weak. Is this contradictory?',
      options: [
        {
          text: 'Yes: regions that are close on a gradient must be strongly connected to each other.',
          why: 'Gradient position reflects similarity of whole connectivity profiles, a second-order measure, not the correlation between two regions.',
        },
        {
          text: 'No: gradients group regions by similar connectivity profiles, not by direct coupling.',
          correct: true,
          why: 'The affinity compares pairs of sparsified profiles, so two regions that connect to the same set of regions end up close even if they are weakly coupled to each other.',
        },
        {
          text: 'Yes, which shows that the sparsity threshold is too high and should be lowered.',
          why: 'The situation is expected whatever the threshold; it does not by itself indicate a wrong parameter.',
        },
      ],
    },
  ],
  'graph-theory': [
    {
      q: 'With an absolute threshold of r > 0.3, patients have lower clustering and global efficiency than controls. What explanation should you rule out first?',
      options: [
        {
          text: 'Patients have a less small-world brain, which is the expected disease effect.',
          why: 'That is the interpretation to test, not an alternative explanation; it does not address the density confound.',
        },
        {
          text: 'Lower mean connectivity leaves patients fewer edges, and the measures follow density.',
          correct: true,
          why: 'Under an absolute threshold density varies with mean connectivity, and most graph measures depend on density, so the difference may only restate mean connectivity.',
        },
        {
          text: 'The threshold is too low; raising it to r > 0.5 would make the groups comparable.',
          why: 'Any fixed r threshold lets density differ with mean connectivity; a higher one only makes the graphs sparser and more fragmented.',
        },
        {
          text: 'Weighted measures would show the same, so the choice of threshold is irrelevant.',
          why: 'Weighted measures are a useful check, but assuming they agree does not remove the density effect from the binary result.',
        },
      ],
    },
    {
      q: 'Using a proportional threshold, you find lower modularity in children than in adults. Why is this not yet evidence of a developmental change in network organization?',
      options: [
        {
          text: 'Children move more, and motion lowers modularity even at a fixed density.',
          correct: true,
          why: 'Fixing density removes the mean-connectivity problem but not motion; groups should be matched on motion, with mean FD checked as a covariate.',
        },
        {
          text: "Proportional thresholds always lower modularity in children's smaller brains.",
          why: 'Proportional thresholds equalize the number of edges; they do not depend on brain size.',
        },
        {
          text: 'Modularity cannot be compared between people, whatever thresholding is used.',
          why: 'It can be compared when density, atlas and confounds are handled; the issue here is a specific confound.',
        },
      ],
    },
    {
      q: 'Your thresholded connectome has a small-world index of 3. What does this tell you?',
      options: [
        {
          text: 'The network is optimally organized for both segregation and integration.',
          why: 'Almost any spatially organized, clustered network exceeds random graphs; an index above 1 is not evidence of optimal organization.',
        },
        {
          text: 'Paths between regions are three times shorter than in matched random graphs.',
          why: 'The index is normalized clustering divided by normalized path length; a high value mostly reflects clustering, while paths are usually somewhat longer than random.',
        },
        {
          text: 'The network is three times more modular than expected from its degrees.',
          why: 'Modularity is a separate measure of community structure; the small-world index combines clustering and path length.',
        },
        {
          text: 'Little: correlation graphs are clustered by construction, and the index varies with density.',
          correct: true,
          why: 'Correlations are transitive, so correlation graphs are highly clustered compared with random graphs, and the index falls steadily as density rises.',
        },
      ],
    },
  ],
  'ica-networks': [
    {
      q: 'A group ICA component is symmetric across hemispheres, but its map is a rim along the edge of the brain and its time course correlates with framewise displacement. What is it most likely to be?',
      options: [
        {
          text: 'A bilateral network, because artifacts are rarely symmetric across hemispheres.',
          why: 'A pair of edge components can look bilateral and still follow motion; symmetry is not evidence of a neural source.',
        },
        {
          text: 'A subnetwork of the default-mode network, split off by a high model order.',
          why: 'A higher model order splits networks into subnetworks; it does not create edge-of-brain maps that follow motion.',
        },
        {
          text: 'A motion artifact, to be recognized from its map, time course and spectrum.',
          correct: true,
          why: 'A rim at the brain edge and a time course that tracks displacement are typical motion features; weaker cleaning before ICA produces more such components.',
        },
      ],
    },
    {
      q: 'You rerun FastICA with a different random start, and the component you planned to analyse now matches its previous version with |r| of only about 0.6. What should you do?',
      options: [
        {
          text: 'Keep the first run, because it was the analysis specified in advance.',
          why: 'Choosing a run does not make an unstable component reliable; another start would give a different answer.',
        },
        {
          text: 'Average the two maps, which gives a more stable estimate of the component.',
          why: 'Averaging two different solutions does not show which structure is reproducible; unstable components can split or merge across starts.',
        },
        {
          text: 'Lower the model order until the unstable component disappears.',
          why: 'Changing the model order changes the question being asked; it is not a way to assess stability.',
        },
        {
          text: 'Repeat from several starts and interpret only components that reproduce.',
          correct: true,
          why: 'FastICA has several local optima; tools such as ICASSO or repeated runs show which components are stable, and their reproducibility should be reported.',
        },
      ],
    },
    {
      q: 'One study reports a group difference in "the default-mode component" at model order 10, another finds none at order 70. What is the most important reason the two may not conflict?',
      options: [
        {
          text: 'Higher model orders always have less power, so the second study is underpowered.',
          why: 'Higher orders explain more variance, though each component is less reproducible; the main point is that the units differ.',
        },
        {
          text: 'At order 70 the default-mode network is split into several components.',
          correct: true,
          why: 'Model order sets how finely networks are split, so the studies measure different units; comparisons need the same order or mapping onto a common template.',
        },
        {
          text: 'Dual regression only works at low model orders, so the second result is invalid.',
          why: 'Dual regression works with any set of group maps; it does not limit the model order.',
        },
      ],
    },
  ],
  'local-measures': [
    {
      q: 'Patients show higher ALFF than controls in midline voxels near the ventricles, but no difference in fALFF there. What is the most likely explanation?',
      options: [
        {
          text: 'Broadband CSF and vascular fluctuations (or motion) raise ALFF but cancel in fALFF.',
          correct: true,
          why: 'Vessels and CSF fluctuate strongly at all frequencies, raising ALFF but not the low-frequency fraction; motion also inflates ALFF more than fALFF.',
        },
        {
          text: 'Patients have more neural activity in midline regions, which fALFF misses as a ratio.',
          why: 'High ALFF is not necessarily neural; an effect that disappears in fALFF near the ventricles points to non-specific fluctuations.',
        },
        {
          text: 'fALFF is less reliable than ALFF, so its null result there can be ignored.',
          why: 'Reliability differences do not explain why the effect appears only where CSF and vascular signal dominate.',
        },
      ],
    },
    {
      q: 'You want to compute fALFF and ReHo from the same preprocessed data. Which processing choice is correct?',
      options: [
        {
          text: 'Band-pass filter to 0.01-0.08 Hz first, so that fALFF focuses on resting frequencies.',
          why: 'Filtering removes the high frequencies in the denominator of fALFF, so the ratio no longer means anything.',
        },
        {
          text: 'fALFF on unfiltered data; ReHo on unsmoothed data, smoothing the map afterwards.',
          correct: true,
          why: 'fALFF needs the whole spectrum for its denominator (detrended and denoised, not filtered), and ReHo measures very local synchrony that prior smoothing would inflate.',
        },
        {
          text: 'Smooth at 6 mm before both measures, to improve signal-to-noise and overlap.',
          why: 'Smoothing before ReHo makes neighbouring voxels artificially similar and inflates it.',
        },
        {
          text: "Z-score each voxel's time series first, so that amplitudes are comparable.",
          why: "Z-scoring sets every voxel's variance to 1 and removes the amplitude ALFF is meant to measure; standardization is applied to the maps afterwards.",
        },
      ],
    },
    {
      q: 'Patients moved more than controls. After regressing 24 motion parameters and WM/CSF signals, a group difference in ReHo remains. Is motion now ruled out?',
      options: [
        {
          text: 'Yes: regressing 24 motion parameters removes motion effects on local measures.',
          why: 'Residual relations between motion and voxel-wise resting measures remained after every correction approach tested.',
        },
        {
          text: 'Yes, because ReHo uses rank correlations, which motion does not affect.',
          why: 'Motion affects neighbouring voxels together, which raises their concordance; ReHo is among the measures motion inflates.',
        },
        {
          text: 'No: residual effects survive, so add mean FD, standardize maps and check matched subsets.',
          correct: true,
          why: 'Motion effects persist after regression; a mean FD covariate, per-participant standardization and motion-matched comparisons reduce and test them.',
        },
      ],
    },
  ],
  'motion-connectivity': [
    {
      q: 'Children show stronger short-range and weaker long-range connectivity than adults. What should you check before interpreting this as development?',
      options: [
        {
          text: 'QC-FC, its distance dependence, and whether the effect holds in motion-matched subsets.',
          correct: true,
          why: 'This pattern is also the signature of head motion, which is strongly related to age; these checks show whether the age effect survives once motion is accounted for.',
        },
        {
          text: 'Nothing: this pattern is the known signature of developmental segregation.',
          why: 'Motion inflates short-range relative to long-range correlations, so the pattern cannot be read as development without checks.',
        },
        {
          text: 'Whether realignment was applied, since realignment removes motion effects.',
          why: 'Motion changes the signal itself in ways that survive realignment and regression of the motion estimates.',
        },
        {
          text: 'Whether mean FD differs; if so, drop the children with the highest FD afterwards.',
          why: 'Exclusion rules chosen after seeing the data can bias the sample; criteria should be fixed in advance and the effect tested with diagnostics.',
        },
      ],
    },
    {
      q: 'After adding global signal regression, the correlation between connectivity and mean FD across participants (QC-FC) is close to zero. Is the motion artifact gone?',
      options: [
        {
          text: 'Yes: QC-FC near zero is the definitive test that the motion artifact is gone.',
          why: 'QC-FC is one of several diagnostics; it should be used together with distance dependence and motion-matched comparisons.',
        },
        {
          text: 'Not necessarily: GSR can leave or worsen the dependence of the artifact on distance.',
          correct: true,
          why: 'Benchmarks found that GSR minimizes the overall relation between connectivity and motion but leaves or exacerbates its distance dependence, so check both.',
        },
        {
          text: 'No, because global signal regression adds motion back into every connection.',
          why: 'GSR does not add motion; its limitations are a residual distance dependence and a change in what correlations mean.',
        },
      ],
    },
    {
      q: 'Across participants, functional connectivity correlates with a reading score, and poorer readers moved more in the scanner. What is the best next step?',
      options: [
        {
          text: 'Add mean FD as a covariate; if the effect survives, motion is fully controlled.',
          why: 'A covariate removes only linear effects of mean FD and nothing of the artifact within each scan; it can also remove real effects when motion correlates with the trait.',
        },
        {
          text: 'Report it as it is, since motion only adds random noise that weakens correlations.',
          why: 'Motion is not just noise: it produces systematic, spatially structured correlations that can create brain-behaviour relationships.',
        },
        {
          text: 'Test whether reading relates to motion, and whether the effect survives stricter cleaning.',
          correct: true,
          why: 'Motion behaves like a trait that many behavioural measures correlate with, and data cleaning has changed previously reported connectivity-behaviour relationships.',
        },
        {
          text: 'Choose the pipeline with the highest test-retest reliability, which motion cannot drive.',
          why: 'Motion artifact is itself reliable, so more reliable connectivity can mean more artifact, not less.',
        },
      ],
    },
  ],
  parcellations: [
    {
      q: 'You fit a k-means parcellation on a run and report that its parcels are more homogeneous on that run than those of spatially constrained Ward. What is the main flaw?',
      options: [
        {
          text: 'k-means can never give more homogeneous parcels than Ward, so there must be an error.',
          why: "k-means can be as homogeneous as Ward in a person's own data; its weaknesses are scattered parcels and poor reproducibility.",
        },
        {
          text: 'Homogeneity was measured on the fitting data; it should be scored on held-out data.',
          correct: true,
          why: 'Clustering also fits the noise of the fitting data, so fit-data homogeneity overstates quality; only held-out scores against a size-matched null are fair.',
        },
        {
          text: 'Homogeneity should be computed after averaging the voxels within each parcel.',
          why: 'Homogeneity is the correlation among voxels within a parcel; averaging first would leave nothing to measure.',
        },
      ],
    },
    {
      q: 'A large anatomical region contains two functionally distinct subareas with different connections. What happens to the connectivity estimated for that region?',
      options: [
        {
          text: "Its connections become a blend of both subareas', blurring every edge that involves it.",
          correct: true,
          why: 'Averaging assumes one shared signal; inaccurate node definitions damage network estimates, in simulations more than most choices of estimator.',
        },
        {
          text: 'Nothing important: averaging more voxels only improves the signal-to-noise ratio.',
          why: 'Averaging helps only when the voxels share one signal; here it mixes two.',
        },
        {
          text: 'Its connections become sparser, because the two opposing signals cancel out.',
          why: 'The mixture keeps parts of both connection patterns rather than cancelling them; the result is blurred, not sparse.',
        },
        {
          text: "Partial correlation will separate the two subareas' contributions automatically.",
          why: 'No estimator can recover signals that were averaged together before estimation; the parcellation itself must change.',
        },
      ],
    },
    {
      q: 'You need a data-driven parcellation that you will refit on a second session, and the parcels from both sessions should agree. Which method fits best?',
      options: [
        {
          text: "k-means on the voxel time series, because it fits each person's data most closely.",
          why: 'k-means parcels need not be contiguous; they are scattered and reproduce poorly across halves or sessions.',
        },
        {
          text: 'Any method, fitted on both sessions together so that the parcels agree by construction.',
          why: 'Fitting on both removes any test of reproducibility and makes later tests on those data circular.',
        },
        {
          text: 'Spatially constrained Ward clustering, which gives contiguous parcels.',
          correct: true,
          why: 'Ward merges neighbouring clusters step by step, and its contiguous parcels reproduce well; it is the recommended compromise between accuracy and reproducibility.',
        },
      ],
    },
  ],
  ppi: [
    {
      q: 'A PPI model includes the seed time series and the interaction term but not the task regressor. Voxels that simply respond more in condition A show a significant interaction. Why?',
      options: [
        {
          text: 'The interaction absorbs the task response, because the seed is also more active in A.',
          correct: true,
          why: 'The interaction is interpretable only once the seed and task regressors have taken the variance they explain; otherwise activation is reported as coupling.',
        },
        {
          text: 'These voxels really are more coupled to the seed during condition A than B.',
          why: 'Without the task regressor, a task main effect cannot be separated from a change in coupling.',
        },
        {
          text: 'The seed was not deconvolved, which creates spurious interactions in any design.',
          why: 'Skipping deconvolution mainly costs power in event-related designs; the false positives here come from the missing task regressor.',
        },
      ],
    },
    {
      q: 'In a fast event-related design, a PPI interaction is formed by multiplying the seed BOLD signal by the convolved task regressor. What should be done instead?',
      options: [
        {
          text: 'Nothing: in event-related designs this equals forming the product at the neural level.',
          why: 'The two are similar only in block designs; when conditions alternate quickly the BOLD product is a poor copy of the neural product.',
        },
        {
          text: 'Form the product with the raw seed signal, before any nuisance regression.',
          why: 'Nuisance regression of the seed is recommended; the problem is the level at which the product is formed.',
        },
        {
          text: 'Leave the task regressor unconvolved before multiplying it with the seed.',
          why: 'That mixes a neural-level task with a haemodynamic seed signal; both factors should be at the neural level.',
        },
        {
          text: 'Deconvolve the seed, multiply at the neural level, then convolve the product again.',
          correct: true,
          why: 'Interactions happen before the haemodynamic blur, and multiplying two BOLD signals is not the same as convolving the neural product; this matters most in fast designs.',
        },
      ],
    },
    {
      q: 'Your gPPI analysis finds a significant negative interaction for the contrast A minus B between a seed and a target. Which interpretation is justified?',
      options: [
        {
          text: 'The seed inhibits the target during condition A relative to condition B.',
          why: 'A PPI is a change in correlation; it does not show inhibition or direction of influence.',
        },
        {
          text: 'Coupling is weaker in A than in B, without implying direct or directed influence.',
          correct: true,
          why: "A negative interaction means less coupling in A or more in B; a third region or a change in the seed's signal-to-noise ratio could also change the slope.",
        },
        {
          text: 'The target drives the seed during condition B, reversing the usual direction.',
          why: 'PPI gives no direction; directional hypotheses need effective connectivity models.',
        },
      ],
    },
  ],
  'predictive-modelling': [
    {
      q: 'A study selects the 50 edges most correlated with a trait across all participants, then trains and tests a model on those edges with 10-fold cross-validation. What is wrong?',
      options: [
        {
          text: 'The selection saw the test participants, so even a shuffled target would look predictable.',
          correct: true,
          why: 'Every step that learns from data, including feature selection, must be fitted inside the folds; selection on the whole sample produces accuracy from pure noise.',
        },
        {
          text: 'Nothing, as long as the model itself is trained only on the training folds.',
          why: 'Edge selection is also a fitted step; doing it on everyone lets the test participants shape the features.',
        },
        {
          text: '50 edges are too few; using all the edges would solve the problem.',
          why: 'All edges with regularization avoids this leak, but the error is selecting on the full sample, not the number of edges.',
        },
        {
          text: 'Ten folds are too many; leave-one-out cross-validation would be unbiased.',
          why: 'Changing the scheme does not help while selection stays outside the folds, and leave-one-out has high variance.',
        },
      ],
    },
    {
      q: 'Connectomes predict age well in a sample of children and adults, and they predict mean framewise displacement equally well. What does the age prediction show?',
      options: [
        {
          text: 'That connectivity matures with age, since the model was trained on age labels.',
          why: 'The model uses whatever in the features relates to age, and motion is one such thing; accuracy alone cannot say which.',
        },
        {
          text: 'Nothing, because a model that also predicts motion is invalid for any purpose.',
          why: 'The model may still capture age-related signal; the point is to test how much of it depends on motion.',
        },
        {
          text: 'Not what it uses: check motion alone, and age with motion removed inside folds.',
          correct: true,
          why: 'Predicting age from mean FD alone, and removing FD from the edges within each training fold, separate prediction of age from prediction of motion.',
        },
      ],
    },
    {
      q: 'With 90 participants, pipeline A predicts a cognitive score at r = 0.30 and pipeline B at r = 0.24. What is the most defensible conclusion?',
      options: [
        {
          text: 'The difference is within the uncertainty of small samples; report error bars.',
          correct: true,
          why: 'Scores from about a hundred people vary across splits as much as this difference; report error bars and a permutation test, and treat the result as preliminary.',
        },
        {
          text: 'Pipeline A is better and should become the default for this kind of data.',
          why: 'With a sample this size the spread of r across random splits is as large as the difference, so it cannot establish that A is better.',
        },
        {
          text: 'They explain about 9 % and 6 % of the variance, so both are useful.',
          why: 'Squaring a cross-validated r is not variance explained; R2 must be computed from the held-out predictions and can even be negative.',
        },
      ],
    },
  ],
  'resting-state': [
    {
      q: 'With 5-minute resting scans, your group-average connectivity matrix is very stable between halves of the data. Can you use the same scans for brain-behaviour correlations?',
      options: [
        {
          text: 'Yes: a stable group matrix shows the data are reliable enough for any analysis.',
          why: "Group averages are stable because they average over many people; each person's matrix from a few minutes is still noisy.",
        },
        {
          text: 'Yes, as long as the correlations are Fisher z-transformed before analysis.',
          why: 'The Fisher transform helps averaging and testing but does not reduce the sampling noise of short scans.',
        },
        {
          text: 'With caution: individual connectomes need much longer scans than group averages.',
          correct: true,
          why: 'Reliability keeps improving up to about 9 to 13 minutes and beyond, single-connection reliability is poor, and individual differences need more data per person.',
        },
      ],
    },
    {
      q: 'Adding stricter denoising lowers the test-retest reliability of resting connectivity. How should you read this?',
      options: [
        {
          text: 'Artifacts are reliable too, so removing them can lower reliability yet improve validity.',
          correct: true,
          why: 'Test-retest studies found higher reliability without artifact correction, partly because motion and physiological artifacts are themselves reproducible.',
        },
        {
          text: 'The denoising is removing neural signal, so it should be dropped from the pipeline.',
          why: 'A drop in reliability does not show that the removed variance was neural.',
        },
        {
          text: 'Test-retest reliability measures validity, so the denoised data are simply worse.',
          why: 'Reliability is not validity: a measure can be reproducible because it contains reproducible artifact.',
        },
      ],
    },
    {
      q: 'You will scan 4-year-olds and want connectivity measures with as little head motion as possible. What is the best plan?',
      options: [
        {
          text: 'Use eyes-closed rest, which removes visual input and keeps children calmer.',
          why: 'Eyes closed changes some networks, and fixation gives the most reliable connectivity; drowsiness varies between participants and groups.',
        },
        {
          text: 'Use a narrative cartoon, which keeps children still and matches rest connectivity.',
          why: 'Narrative movies gave connectivity less similar to rest than an abstract, non-narrative one, and any movie drives shared stimulus-related signals.',
        },
        {
          text: 'Scan rest for longer and rely on denoising to remove the extra motion.',
          why: 'Denoising attenuates but does not remove motion artifact; preventing motion is better than relying on correction.',
        },
        {
          text: 'Use a low-demand movie such as Inscapes, and analyse it as a movie, not as rest.',
          correct: true,
          why: 'Movies lower motion in young children, but a movie is still a task whose stimulus drives shared signals, so it should not be mixed with rest data.',
        },
      ],
    },
  ],
  'seed-based': [
    {
      q: 'After global signal regression, a posterior cingulate seed shows negative correlations with lateral frontal and parietal regions. How should you report this?',
      options: [
        {
          text: 'As anticorrelated networks, since negative values directly show competing systems.',
          why: "GSR forces a seed's correlations with the other voxels to sum to a negative value, so negative values can be introduced by the preprocessing.",
        },
        {
          text: 'With and without GSR, noting that GSR centres the map and can create negative values.',
          correct: true,
          why: 'Global signal removal shifts all correlations; reporting both versions shows which features do not depend on it.',
        },
        {
          text: 'As an artifact to discard, because GSR creates every negative correlation.',
          why: 'Whether these anticorrelations are entirely caused by GSR is debated; some of their properties are present before it.',
        },
      ],
    },
    {
      q: "You pick a seed at the peak of a patient-versus-control difference in an activation map, then test whether the seed's connectivity differs between the same groups. What is the problem?",
      options: [
        {
          text: 'The seed is too small to give a reliable time series for a group comparison.',
          why: 'Seed size affects reliability, but the main problem is how the seed was selected.',
        },
        {
          text: 'Activation peaks often lie in white matter, which contaminates the seed signal.',
          why: 'Restricting a seed to grey matter is good practice, but the issue here is circular selection.',
        },
        {
          text: "It is circular: the seed was chosen from the same groups' data and contrast.",
          correct: true,
          why: 'A seed selected for a group difference makes a later group difference in its connectivity partly expected; define seeds independently (atlas, localizer, literature).',
        },
        {
          text: 'Seed-based correlation cannot be used for comparisons between groups.',
          why: 'Fisher-transformed seed maps enter standard group models; the problem is the selection, not the method.',
        },
      ],
    },
    {
      q: 'Before any confound regression, a medial prefrontal seed in a high-motion child correlates positively with almost half of the brain slice. What explains this most?',
      options: [
        {
          text: 'Motion, physiological signals and drift shared by all voxels make the map broadly positive.',
          correct: true,
          why: 'Shared variance raises every correlation before cleaning; regressing motion and tissue signals removes much of it and makes the map more specific.',
        },
        {
          text: 'The medial prefrontal cortex is a hub connected to most of the rest of the brain.',
          why: 'Hubs exist, but a broadly positive uncleaned map mainly reflects signals shared by every voxel.',
        },
        {
          text: 'The seed was too small, so its time series is dominated by noise.',
          why: 'Noise in a small seed would lower its correlations with other voxels, not raise them across the brain.',
        },
      ],
    },
  ],
} satisfies SectionQuizzes;
