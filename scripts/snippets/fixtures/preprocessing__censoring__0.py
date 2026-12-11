"""fMRIPrep outputs for one resting run: preprocessed bold, brain mask, confounds tsv + json (real ds000228 run)."""
import fixturelib as F

prefix = "sub-01_task-rest_run-1"
F.bold(f"{prefix}_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz")
F.mask(f"{prefix}_space-MNI152NLin2009cAsym_desc-brain_mask.nii.gz")
F.confounds(f"{prefix}_desc-confounds_timeseries.tsv")
