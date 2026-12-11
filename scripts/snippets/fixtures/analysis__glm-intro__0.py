"""Faces/houses run: faces respond in right FFA, houses in PPA, both in V1; brain mask and fMRIPrep confounds."""
import fixturelib as F

run = "sub-01_task-faces_run-1_"
img = run + "space-MNI152NLin2009cAsym_"
ev = F.events(run + "events.tsv", ["faces", "houses"], n_per_condition=20)
visual = F.regressor(ev)  # every picture drives early visual cortex
F.bold(img + "desc-preproc_bold.nii.gz", ev, effects={"faces": 2.0, "houses": 2.0},
       centres={"faces": "ffa_r", "houses": "ppa_r"}, signals=[(visual / visual.max(), "v1", 1.5)])
F.mask(img + "desc-brain_mask.nii.gz")
F.confounds(run + "desc-confounds_timeseries.tsv")
