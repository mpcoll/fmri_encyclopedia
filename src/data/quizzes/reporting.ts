import type { SectionQuizzes } from '../quiz';

export default {
  'reporting-guidelines': [
    {
      q: "A methods section says: 'Data were preprocessed with standard procedures and results are reported at p < .05, corrected.' Why is this insufficient?",
      options: [
        {
          text: 'It is sufficient if the software is named, since each package has a single standard pipeline.',
          why: 'Packages offer many options and change between versions; naming the software without steps, order, parameters and version does not describe the pipeline.',
        },
        {
          text: "There is no standard preprocessing, and 'corrected' without the method and cluster-forming threshold hides choices; readers cannot judge the analysis's flexibility or rerun it.",
          correct: true,
          why: 'Pipelines are nearly as numerous as studies; each step, its order, parameters and software version, plus the exact correction method, are needed to evaluate and replicate the result.',
        },
        {
          text: 'The only problem is the threshold: p < .05 is too lenient for fMRI and should be p < .001.',
          why: 'A corrected p < .05 can be appropriate; the problem is that the correction method is not stated, so the reader cannot tell what was controlled.',
        },
      ],
    },
    {
      q: 'You tested six contrasts, two of which gave significant results. Space is limited. What should the paper report?',
      options: [
        {
          text: 'Only the two significant contrasts, since null results are uninformative.',
          why: 'Leaving out tests hides how many were run, which makes the reported ones look stronger than they are.',
        },
        {
          text: 'The two significant contrasts in the main text, and the other four only if a reviewer asks.',
          why: 'Information supplied only on request is invisible to most readers and to meta-analysts; every test that was run should be reported.',
        },
        {
          text: 'Only the contrast with the largest effect, to keep the message clear.',
          why: 'Selecting the best result from several makes the multiplicity of the analysis invisible and inflates its apparent strength.',
        },
        {
          text: 'All six contrasts, with the details in supplementary material if needed.',
          correct: true,
          why: 'Listing every contrast lets readers account for the number of tests; long details belong in supplementary material, not nowhere.',
        },
      ],
    },
    {
      q: 'While writing the methods, you realize nobody recorded the flip angle used for a dataset. What is the best practice?',
      options: [
        {
          text: 'State explicitly that it was not recorded.',
          correct: true,
          why: 'An omission is invisible while a stated gap is not; readers can then judge how much it matters for evaluation or replication.',
        },
        {
          text: 'Leave it out; readers will assume a typical value.',
          why: 'A silent omission hides the gap, and readers cannot tell whether the detail was considered at all.',
        },
        {
          text: "Insert the scanner's typical default value, since it was probably used.",
          why: 'Reporting a guessed value as if it were recorded misleads readers who try to replicate or pool the study.',
        },
      ],
    },
  ],
  'open-science': [
    {
      q: 'What does a registered report achieve that a pre-registration alone does not?',
      options: [
        {
          text: 'It allows exploratory analyses, which pre-registration forbids.',
          why: 'Pre-registration does not forbid exploration; it labels it, separating tests of predictions from exploratory findings.',
        },
        {
          text: 'It guarantees that the analysis plan is correct, because reviewers check the results.',
          why: 'Reviewers assess the plan before the data exist; they do not check results at that stage, and the plan can still be imperfect.',
        },
        {
          text: 'The decision to publish is made before results exist, which removes the incentive to find a significant result.',
          correct: true,
          why: 'In a registered report the protocol is peer-reviewed before data collection, and a study accepted at that stage is published whatever the results, if the protocol is followed.',
        },
        {
          text: 'It makes deviations from the plan unnecessary to report, since the plan was already reviewed.',
          why: 'Deviations happen and must be reported in either format; hiding them is the problem, not having them.',
        },
      ],
    },
    {
      q: 'Your pre-registered analysis finds the predicted effect, and you also notice an unexpected, striking effect in another region. How should you report the second effect?',
      options: [
        {
          text: 'Leave it out, because only pre-registered analyses may be reported.',
          why: 'Pre-registration does not forbid exploration; unexpected findings can be valuable as long as they are labelled.',
        },
        {
          text: 'Add it to the hypotheses, since the pre-registration can be updated once results are known.',
          why: 'Presenting a pattern found in the data as if it had been predicted is exactly the mistake pre-registration is meant to prevent.',
        },
        {
          text: 'Report it, clearly labelled as exploratory, separately from the confirmatory test of the prediction.',
          correct: true,
          why: 'Pre-registration lets readers tell which analyses tested predictions and which were exploratory; exploratory findings need confirmation in new data.',
        },
      ],
    },
    {
      q: 'You shared your raw data in BIDS on OpenNeuro, with preprocessed derivatives. Another group wants to reproduce the exact numbers in your paper. What are they still missing?',
      options: [
        {
          text: 'Nothing: raw data in a standard format are enough to reproduce any analysis.',
          why: "Raw data allow new analyses, but the paper's exact numbers depend on every choice in the pipeline, which text describes only partly.",
        },
        {
          text: 'The thresholded figures, which define the reported results.',
          why: 'Thresholded figures are less informative than the data already shared; they do not specify how the numbers were computed.',
        },
        {
          text: 'A pre-registration, since without one an analysis cannot be reproduced.',
          why: 'A pre-registration documents the plan in advance but is not needed to rerun an analysis; the code that was actually run is.',
        },
        {
          text: 'The analysis code with its software versions or a container, the only complete description of the analysis.',
          correct: true,
          why: 'Code lets others rerun the analysis exactly, find errors and reuse the pipeline; a reanalyst without it can write new code but cannot recover the original analysis.',
        },
      ],
    },
  ],
  'coordinates-labels': [
    {
      q: 'A meta-analysis pools peak coordinates from older studies reported in Talairach space with newer ones in MNI space, without converting them. What is the consequence?',
      options: [
        {
          text: 'Little: MNI and Talairach are two names for nearly the same coordinate system.',
          why: 'The MNI templates are larger and differently oriented than the single Talairach brain; the same anatomical point has different coordinates in each.',
        },
        {
          text: 'A systematic, location-dependent mismatch of up to more than a centimetre; coordinates should be converted with a transform validated for the template and software.',
          correct: true,
          why: 'Lancaster and colleagues found the bias ranged from near zero deep in the left hemisphere to over 1 cm anteriorly, and their best-fit transforms reduced it to 1 to 2 mm.',
        },
        {
          text: 'Only random scatter that averages out across many studies.',
          why: 'The difference is a bias in scaling and orientation, not random noise, so it shifts pooled results instead of averaging out.',
        },
        {
          text: 'None, provided all coordinates are converted with the original mni2tal approximation.',
          why: 'mni2tal improved inferior areas but made anterior, posterior and superior areas worse; a validated transform for the template and software is needed.',
        },
      ],
    },
    {
      q: "A significant cluster of 36 cm² is reported as 'left lateral occipital cortex', the atlas label at its peak. Most of the cluster lies in other regions. What should the table report instead?",
      options: [
        {
          text: 'Nothing more: the peak label is the conventional name for a cluster.',
          why: 'Convention does not make it accurate; one label describes a point, and here it covers less than half of the cluster.',
        },
        {
          text: "The label at the cluster's centre of mass, which is more representative than the peak.",
          why: "A single label at any point still hides the cluster's extent; the centre of mass may even fall outside the cluster or in an unlabelled area.",
        },
        {
          text: 'The regions and networks the cluster covers with their shares, plus local maxima, alongside the peak label.',
          correct: true,
          why: 'A peak is a point and a cluster is a territory; with cluster-level inference only the cluster as a whole is significant, so naming it by its peak overstates specificity.',
        },
      ],
    },
    {
      q: "In a cortical atlas lookup, a medial peak gets the label 'corpus callosum'. What is the best response?",
      options: [
        {
          text: 'Check the location against the anatomy and report the atlas used, since labels at boundaries are unreliable lookups, not anatomy.',
          correct: true,
          why: 'Devlin and Poldrack argued that automated labels are no substitute for checking results against the anatomy; medial and ventral peaks often fall outside cortical labels.',
        },
        {
          text: 'Report it as a white-matter activation, since the atlas says so.',
          why: 'An atlas label is a lookup subject to atlas, registration and smoothing error; it is not evidence about the tissue that produced the signal.',
        },
        {
          text: 'Delete the peak from the table, since it cannot be a valid result.',
          why: 'Dropping results from the table biases later meta-analyses; the peak should be reported with an accurate description of where it lies.',
        },
        {
          text: 'Switch to another atlas until the peak gets a cortical label, and report that one.',
          why: 'Shopping for a label is a hidden choice; name the atlas and the labelling rule fixed in advance, and check the anatomy.',
        },
      ],
    },
  ],
  'meta-analysis': [
    {
      q: 'Twenty studies of the same weak, spatially distributed effect are pooled. Many of them reported no peaks at all. An ALE meta-analysis finds nothing, but a meta-analysis of the shared unthresholded maps finds the effect clearly. What explains the difference?',
      options: [
        {
          text: 'ALE is invalid, so its null result should be ignored.',
          why: 'ALE is a valid method; it simply has less information to work with when studies report only peaks.',
        },
        {
          text: 'The map-based result must be a false positive, because it disagrees with ALE.',
          why: 'Combining whole maps uses information ALE never sees, so it can detect real effects that coordinate-based methods miss.',
        },
        {
          text: 'ALE uses a kernel that is too narrow; widening it would recover the same result.',
          why: 'A wider kernel finds more but blurs nearby effects together, and it cannot bring back studies that reported no peak at all.',
        },
        {
          text: 'Peak tables discard sub-threshold effects and the studies that found nothing, and peaks of a distributed effect rarely land in the same place; whole maps keep all of this.',
          correct: true,
          why: 'Studies without peaks contribute nothing to a coordinate-based analysis, while in an image-based analysis a real effect that missed significance still adds evidence.',
        },
      ],
    },
    {
      q: 'A coordinate-based meta-analysis includes several studies that only analysed a predefined amygdala region, alongside whole-brain studies. What is the problem?',
      options: [
        {
          text: 'Region-of-interest studies can only report peaks inside their region, which biases convergence towards it.',
          correct: true,
          why: 'Their peaks are confined to the regions they looked at, so the amygdala appears to converge partly because nobody in those studies could report anything elsewhere.',
        },
        {
          text: 'There is no problem, since region-of-interest studies are more sensitive and add power.',
          why: 'Their sensitivity within the region comes with blindness outside it, which distorts a meta-analysis that assumes the whole brain was searched.',
        },
        {
          text: 'Region-of-interest studies report Talairach coordinates, so they cannot be combined.',
          why: 'Coordinate space is a separate issue that conversion solves; the problem here is the restricted search space.',
        },
      ],
    },
    {
      q: 'One paper reports three contrasts from the same 25 participants, each with its own peaks. How should they enter an ALE meta-analysis of one question?',
      options: [
        {
          text: 'As three independent experiments, since each contrast has its own peak table.',
          why: 'Contrasts from the same participants are not independent; entering them separately counts the same sample several times and can drive convergence.',
        },
        {
          text: 'As one experiment for this question, since several contrasts from one sample are not independent.',
          correct: true,
          why: "ALE's inference treats experiments as independent units; the usual rule is one experiment per sample per question.",
        },
        {
          text: 'Excluded entirely, since multi-contrast papers cannot be meta-analysed.',
          why: 'Such papers can be included; the issue is only how many times their sample is counted.',
        },
      ],
    },
  ],
  'reverse-inference': [
    {
      q: 'A study finds very strong activation (t = 9) in anterior insula during a decision task and concludes that participants felt disgust, because the insula is involved in disgust. What is the main weakness?',
      options: [
        {
          text: 'The activation strength is too low to support a reverse inference; a higher t would make the conclusion safe.',
          why: 'Strength of activation is not part of the calculation: a very large t in an unselective region is still weak evidence for any one process.',
        },
        {
          text: "There is no weakness: reverse inference is deductively valid when the region's involvement in the process is well established.",
          why: "Reverse inference is never deductively valid; that a process activates a region does not mean the region's activation implies the process.",
        },
        {
          text: 'The conclusion is fine if the insula is labelled with a validated atlas.',
          why: 'A correct anatomical label does not address selectivity, which is what limits the inference from activation to process.',
        },
        {
          text: 'The insula is active in many kinds of task, so its activation is weak evidence for disgust in particular, however strong the activation.',
          correct: true,
          why: 'The evidence from activation is the ratio of activation rates with and without the process; for a region active in many tasks that ratio is close to 1.',
        },
      ],
    },
    {
      q: "Region A is active in 90 % of studies that engage a process and in 60 % of studies that do not. Region B is active in 60 % and 10 %. Which region's activation is stronger evidence that the process was engaged?",
      options: [
        {
          text: 'Region A, because it is active more reliably when the process is engaged.',
          why: 'A high hit rate is not enough; A is also active in most studies without the process, so its activation multiplies the odds only by 1.5.',
        },
        {
          text: 'Both equally, since the evidence depends only on the prior probability of the process.',
          why: 'The prior affects the posterior, but the evidence the activation carries, the odds multiplier, depends on the two activation rates.',
        },
        {
          text: 'Region B, because it is rarely active without the process: its activation multiplies the odds by 6, against 1.5 for region A.',
          correct: true,
          why: 'The Bayes factor is P(active | process) / P(active | no process): 0.6/0.1 = 6 for B and 0.9/0.6 = 1.5 for A. Selectivity, not hit rate, sets the evidence.',
        },
      ],
    },
    {
      q: 'You want to show that a task engages mentalizing. Which approach gives the strongest evidence?',
      options: [
        {
          text: 'Find activation in a region associated with mentalizing and cite earlier studies of that region.',
          why: "This is reverse inference; its strength depends on the region's selectivity and the prior, which the experiment itself does not provide.",
        },
        {
          text: 'Manipulate mentalizing in the design and test its effect directly, or validate a decoder that distinguishes it from many alternative states.',
          correct: true,
          why: 'A forward inference from a manipulated process, or a decoder with explicit alternatives and measured accuracy on new data, quantifies what the data say about the process.',
        },
        {
          text: 'Show that the region distinguishes the two conditions of your experiment, which establishes its selectivity.',
          why: 'Selectivity within one experiment is not selectivity in general; the region may still be active in many other tasks.',
        },
      ],
    },
  ],
  visualization: [
    {
      q: 'A figure shows a thresholded group t map in which 86 % of the cortex is blank grey. A reader concludes that the blank cortex shows no difference between groups. What is wrong with this reading?',
      options: [
        {
          text: "Blank means only 'did not pass this threshold'; showing sub-threshold values (for example translucent, with the threshold outlined) reveals the continuous pattern.",
          correct: true,
          why: 'Thresholding answers one narrow question and hides effect sizes, signs and context; dual coding keeps the statistical decision visible while showing the rest.',
        },
        {
          text: 'Nothing: vertices below a corrected threshold have effects indistinguishable from zero.',
          why: 'Below the threshold the effect can be anything from nothing to just short of significance; the display makes both look identical.',
        },
        {
          text: 'The reading is only wrong if the threshold was uncorrected; with a corrected threshold blank does mean zero.',
          why: 'Correction makes the highlighted regions more trustworthy, but it does not turn sub-threshold values into evidence of no effect.',
        },
      ],
    },
    {
      q: 'Why is a rainbow (jet) colour map a poor choice for a statistical map?',
      options: [
        {
          text: 'Its lightness rises and then falls, so it creates apparent boundaries in smooth data and can make the strongest values look darker than weaker ones.',
          correct: true,
          why: 'Readers judge values mainly by lightness; jet has a lightness reversal and flat stretches, so it has no perceptual order and hides detail.',
        },
        {
          text: 'It has too few colours to represent the range of t values.',
          why: 'The number of hues is not the problem; it is how lightness changes along the map, which jet does unevenly.',
        },
        {
          text: 'It cannot show negative values, so one sign of the effect is lost.',
          why: 'That describes a positive-only map such as hot; jet can span both signs, but distorts how values are perceived.',
        },
        {
          text: 'It is fine for t maps but not for F maps, because F values are always positive.',
          why: 'Jet distorts both signed and unsigned data; signed maps need a diverging map and unsigned maps a perceptually uniform sequential one.',
        },
      ],
    },
    {
      q: "You display a two-sample t map (adults minus children) with the 'hot' colour map. What happens, and what should you use instead?",
      options: [
        {
          text: 'Nothing is lost, since hot is perceptually uniform; it is the recommended map for t statistics.',
          why: 'Hot is suitable for unsigned statistics, but on a t map it shows only positive values.',
        },
        {
          text: 'The colours are too saturated; a lighter version of hot would fix the problem.',
          why: 'Saturation is not the issue; any positive-only map drops one direction of the effect.',
        },
        {
          text: 'Effects where children are higher silently disappear; a signed statistic needs a diverging map, symmetric about zero, with a colour bar.',
          correct: true,
          why: 'A diverging map with a neutral centre and symmetric range shows both signs with equal weight, and the colour bar lets readers read the values.',
        },
      ],
    },
  ],
} satisfies SectionQuizzes;
