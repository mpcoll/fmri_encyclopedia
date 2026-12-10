# fMRI Encyclopedia — Project Plan

An interactive website explaining every step of an fMRI study, from the BOLD signal to
reporting, with a strong focus on **analysis** and on **choosing between methods**.
Sister project of the [EEG Encyclopedia](https://github.com/mpcoll/eeg_encyclopedia), built on
the same site template.

## Scope decisions

| Decision | Choice | Consequence |
|---|---|---|
| Audience | Graduate students and researchers who use fMRI | Foundations are a refresher, not an intro course. Math is shown (collapsible) and every page focuses on the *decisions* a researcher must make. |
| Core theme | **Choices and trade-offs between methods** | No method is presented alone: every analysis step shows the alternatives, their assumptions, and when each one wins or fails (see section 3). |
| Language | English only (for now) | No i18n framework. Content lives in Markdown files, never hard-coded in components, so translation stays possible later. |
| Toolbox | Python: **Nilearn** for analysis, **fMRIPrep** for preprocessing | Code examples, notebooks and demo data generation use Nilearn on fMRIPrep-style outputs. Preprocessing pages explain what fMRIPrep does rather than re-implementing it. The code-tab component is built so SPM/FSL/AFNI tabs can be added later. |
| Visibility | Public | Free hosting on GitHub Pages. |
| License | Code under MIT, written content under CC BY 4.0 | See `LICENSE` and `LICENSE-CONTENT`. |

### What is different from the EEG site

- **The data are 4D volumes, not channel × time.** Demos cannot run whole-brain analyses in
  the browser. They use (a) simulated single voxels or small 2D slices, where the analysis
  runs live, and (b) maps precomputed with Nilearn over a grid of parameter values, which the
  browser looks up.
- **No source-localization module.** Its place as the "branch" of the pipeline is taken by
  **resting state and connectivity**, which shares preprocessing with task fMRI but has its own
  analyses and confounds (above all head motion).
- **Preprocessing is mostly done by standard pipelines.** The emphasis is on understanding
  what fMRIPrep does, checking its output and choosing confounds, not on writing each step.
- **Statistics carry more weight.** Mass-univariate inference on ~10⁵ voxels, cluster
  failure, circularity and sample size are central to how fMRI results are judged.

---

## 1. Site architecture

- **Homepage = interactive pipeline map.** A clickable flowchart
  *Design & acquisition → Preprocessing → Task analysis → Group statistics → Reporting*, with
  **Connectivity & resting state** as a branch off preprocessing that rejoins at statistics
  (and a dashed link to task analysis for PPI and beta series). Each node opens its section.
- **Learning paths** (curated page sequences):
  - *fMRI refresher* — Foundations in one sitting
  - *My first task fMRI study* — design → acquisition → fMRIPrep → GLM → group stats
  - *Resting state & connectivity* — denoising → motion → parcellations → estimators → networks
  - *Patterns & representations* — single trials → decoding → cross-validation → RSA → encoding
  - *Choosing methods* — all Compare pages, in pipeline order
  - *Reviewing an fMRI paper* — pitfalls, inference, circularity and reporting checklists
- **Global features:** full-text search, glossary hover cards, light/dark mode,
  per-page citations, "previous / next step in the pipeline" navigation.

---

## 2. Content sections

The canonical list (titles, slugs, one-line summaries) is `src/data/structure.ts`.
109 topics in total; **Compare** pages in bold.

### 0. Foundations (refresher)
- MR physics in brief: spins, T1/T2/T2*, contrast
- k-space and EPI: fast acquisition and its artifacts (distortion, dropout, ghosting)
- The BOLD signal: deoxyhemoglobin as contrast agent
- Neurovascular coupling: which neural activity BOLD reflects (LFP vs spikes, inhibition)
- The hemodynamic response: shape, timing and variability (regions, people, age, patients)
- Linearity and its limits: when responses add up and when they do not
- What fMRI can and cannot see: resolution, draining veins, fMRI vs EEG/MEG/PET

### 1. Design & acquisition
- **Experimental design** — block, event-related and mixed designs; design efficiency, jitter
  and ISI (detection vs estimation); baselines, subtraction logic and confounds
  (task-correlated motion, eye movements); how much data per participant; functional localizers
  — **Compare:** designs
- **Acquisition** — EPI parameters (TR, TE, voxel size, flip angle, coverage, phase-encoding
  direction); multiband and in-plane acceleration; multi-echo; field maps; structural scans;
  physiological and eye-tracking recordings; 7 T and laminar fMRI
  — **Compare:** acquisition protocols (single-band vs multiband vs multi-echo)
- **Data** — DICOM → NIfTI (dcm2niix, HeuDiConv), BIDS

### 2. Preprocessing
- Quality control (tSNR, carpet plots, MRIQC, exclusion criteria); sources of noise
- Slice-timing correction; head motion correction; susceptibility distortion correction
- Functional-to-anatomical registration (BBR); spatial normalization (MNI templates);
  surface-based processing (FreeSurfer, CIFTI); spatial smoothing
  — **Compare:** native vs volume vs surface space · smoothing kernels
- Denoising: temporal filtering and drift; physiological noise correction (RETROICOR, RVT);
  nuisance regression (motion expansions, WM/CSF, CompCor); ICA-based denoising (ICA-AROMA,
  FIX, tedana); censoring/scrubbing (FD, DVARS); global signal regression
  — **Compare:** denoising strategies
- fMRIPrep and standardized pipelines; order of operations

### 3. Task-based analysis
- **3a. The GLM** — the model; building the design matrix (convolution, nuisance regressors,
  orthogonalization, collinearity); modelling the HRF (canonical, derivatives, FIR); contrasts
  (t, F, conjunctions); parametric modulation; model-based fMRI; temporal autocorrelation
  and prewhitening
  — **Compare:** HRF models
- **3b. Single trials and ROIs** — LSA, LSS, GLMsingle; ROI analysis and percent signal change;
  fMRI adaptation
  — **Compare:** single-trial estimators
- **3c. Multivariate** — decoding; searchlight; cross-validation and leakage; RSA; encoding
  models; naturalistic paradigms and inter-subject correlation; functional alignment
  (hyperalignment, shared response model)
  — **Compare:** classifiers and cross-validation schemes

### 4. Connectivity & resting state (branch)
- **Resting state** — what spontaneous fluctuations reflect, scan length, eyes open/closed;
  motion and connectivity; local measures (ALFF, fALFF, ReHo)
- **Functional connectivity** — seed-based correlation; group ICA and dual regression;
  parcellations and atlases; connectivity estimators (correlation, partial correlation,
  regularized precision, tangent space); time-varying connectivity; gradients
  — **Compare:** parcellations · connectivity estimators
- **Connectivity in task data** — PPI/gPPI; beta-series correlation
  — **Compare:** task connectivity methods
- **Networks and prediction** — effective connectivity (DCM, Granger) and its limits; graph
  theory; predicting traits from brain data (CPM, brain-wide association studies)

### 5. Group analysis & inference
- **Group models** — summary-statistics approach (one/two-sample, paired, ANOVA);
  mixed-effects vs OLS (FLAME, 3dMEMA); covariates and centering
- **Multiple comparisons** — the problem; voxel-wise FWE (random field theory, max statistic);
  cluster-extent inference and cluster-forming thresholds; TFCE; permutation tests; FDR;
  small-volume correction and ROI tests
  — **Compare:** multiple-comparison corrections (false-positive rate, power, and what each
  lets you claim: a significant cluster does not mean every voxel in it is active)
- **Validity** — circular analysis (double dipping); effect sizes, power and sample size;
  reliability (ICC) and individual differences; Bayesian approaches; analytic flexibility and
  multiverse analysis (many-analysts studies)

### 6. Visualization, reporting & reproducibility
- Visualizing results: thresholded vs unthresholded maps, transparent thresholding, slices vs
  surfaces vs glass brains, colormaps
- Coordinates, atlases and anatomical labels (MNI vs Talairach, peak tables)
- Reverse inference
- Reporting guidelines (COBIDAS, Poldrack et al. 2008)
- Pre-registration and sharing (OpenNeuro, NeuroVault)
- Meta-analysis (ALE, MKDA, image-based)

### 7. Reference
- **Master method-comparison matrix** (all comparison tables in one place, filterable)
- Glossary
- Cheat sheets (e.g. recommended acquisition settings, denoising choices for task vs rest)
- Common pitfalls / FAQ
- Annotated bibliography
- Toolbox comparison (Nilearn, SPM, FSL, AFNI, fMRIPrep, FreeSurfer)

---

## 3. Choices and trade-offs: how they appear everywhere

Same four levels as the EEG site:

1. **On every method page** — a *"Choosing this method"* block: assumptions, when it is
   the right choice, when it fails, what to use instead, and the key parameters with
   recommended defaults.
2. **A "Compare" page per family** (marked **Compare** above) — a comparison table plus a
   side-by-side demo running all methods on the *same data*.
3. **Interactive decision guides** — short question flows ("Block or event-related?",
   "Task or rest?", "Do you have field maps?", "How many participants?") ending in a
   recommendation, alternatives, and the caveats that apply to your situation.
4. **Comparison arenas** — reusable demo component: one simulated (ground truth known) or
   real dataset, several methods side by side, shared sliders for the factors that drive the
   trade-off (SNR, TR, motion, smoothing, sample size…). Used for designs, HRF models,
   denoising, smoothing, connectivity estimators, single-trial estimators and corrections.

---

## 4. Page template

Identical to the EEG site (see `src/content/topics/about/page-template.mdx`):

1. **TL;DR** · 2. **Intuition** · 3. **Interactive demo** · 4. **The math** (collapsible) ·
5. **A classic result** (landmark study + simulated demo of its pattern + later critiques) ·
6. **Choosing this method** · 7. **Decisions you'll make** · 8. **Common pitfalls** ·
9. **Code** (Nilearn snippet + notebook on open data) · 10. **How to report it** ·
11. **Key references** (DOIs checked against Crossref) · 12. **Previous / next**

Compare pages use a shorter template: comparison table → comparison arena → decision
guide → references.

Candidate classic results: Ogawa et al. (1990) for BOLD; Logothetis et al. (2001) for
neurovascular coupling; Kanwisher et al. (1997) for localizers (FFA); Haxby et al. (2001) for
decoding; Power et al. (2012) for motion and connectivity; Eklund et al. (2016) for cluster
inference; Kriegeskorte et al. (2009) for circularity; Botvinik-Nezer et al. (2020) for
analytic flexibility; Marek et al. (2022) for brain-wide association sample sizes.

---

## 5. Signature interactive demos

| Demo | What it teaches |
|---|---|
| HRF convolution builder | Place events on a timeline, see the predicted BOLD response; overlap and linearity |
| Design efficiency explorer | Change ISI, jitter and condition order; watch efficiency and collinearity change |
| k-space explorer | Mask parts of k-space, see what happens to the image; why EPI distorts |
| Distortion and dropout | Field inhomogeneity and phase-encoding direction on a simulated slice |
| Motion artifact simulator | Add head motion to a time series; spikes, spin history, and what regression removes |
| GLM fit, one voxel | Fit a design matrix to a simulated voxel; betas, residuals, t-statistic |
| HRF misspecification | Shift the true HRF latency; bias with canonical, rescue with derivatives or FIR |
| Autocorrelation and false positives | Ignore vs model AR noise; false-positive rate over many simulated voxels |
| Smoothing slider | Same 2D slice and effect at 0–12 mm; sensitivity vs blurring of nearby effects |
| Denoising showdown | Denoising pipelines on the same data: QC–FC correlations, residual motion, lost degrees of freedom |
| Motion and connectivity trap | Spurious distance-dependent correlations from motion, and how censoring changes them |
| Partial vs full correlation | Network with a known structure; which estimator recovers direct connections |
| Cluster failure | Null data, different cluster-forming thresholds; family-wise false-positive rate |
| Correction showdown | FWE vs cluster vs TFCE vs FDR on simulated maps: hits and false alarms |
| Double-dipping demo | Select voxels and estimate the effect on the same data; inflated effect sizes from pure noise |
| Decoding with leakage | Cross-validation that does and does not respect runs |
| Sample size and effect inflation | Small samples, significant results only: the winner's curse |

Demos use simulated signals, precomputed maps, and small excerpts from open datasets
available through `nilearn.datasets` (e.g. the development fMRI movie-watching dataset, Haxby
et al. 2001, the SPM auditory and first-level localizer datasets) and OpenNeuro.

---

## 6. Tech stack

- **Astro + MDX + React islands** — pages written in Markdown, demos embedded as components
  (same code base as the EEG site)
- **Browser computation in TypeScript** — HRF models, convolution, small GLMs, simulated
  noise, correlation and precision estimates (`src/lib/`), unit-tested against Nilearn/NumPy output
- **KaTeX** for math; custom SVG plots and heatmaps shared with the EEG site (`src/components/demos/ui.tsx`)
- **Brain slices** rendered from small precomputed images or arrays; **surface views**
  (fsaverage5) with three.js when needed
- **Python scripts** in `data/scripts/` precompute demo data with Nilearn (compact JSON/binary
  in `public/data/`, generated in CI) and build the per-page notebooks
- **GitHub Pages** deployment via GitHub Actions

### Repo layout

```
src/content/topics/  # one MDX file per topic, organized by section
src/components/      # demos, comparison arenas, decision guides, glossary cards, pipeline map
src/data/            # structure.ts (navigation), glossary, references, learning paths
src/lib/             # browser computation for demos
notebooks/           # Nilearn notebooks linked from each page
data/scripts/        # Python scripts that generate demo data and notebooks
public/data/         # generated data files (not committed)
```

---

## 7. Build order

1. **Skeleton** — pipeline map, page template, navigation, deployment (adapted from the EEG site)
2. **One complete example: the GLM** — "The general linear model", "Building the design
   matrix", "Modelling the HRF" and "Compare: HRF models". Locks in the method-page and
   compare-page templates, the comparison-arena component and the HRF/GLM code that most
   later demos reuse.
3. Foundations (BOLD, HRF, linearity) + Design (efficiency, Compare: designs)
4. Preprocessing, with Compare: denoising strategies and Compare: smoothing kernels
5. Group analysis & inference (incl. cluster failure and correction showdown, circularity)
6. Connectivity & resting state
7. Multivariate (decoding, RSA, encoding), acquisition, remaining sections
8. Master comparison matrix, decision guides, glossary, polish
