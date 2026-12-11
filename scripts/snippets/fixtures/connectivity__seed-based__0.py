"""The real resting run with its brain mask and its fMRIPrep confounds next to it (as load_confounds expects)."""
import fixturelib as F

run = "sub-01_task-rest_run-1"
F.bold(f"{run}_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz")
F.mask(f"{run}_space-MNI152NLin2009cAsym_desc-brain_mask.nii.gz")
F.confounds(f"{run}_desc-confounds_timeseries.tsv")
