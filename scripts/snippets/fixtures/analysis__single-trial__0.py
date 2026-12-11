"""Rapid event-related run at TR 1 s (168 volumes, 48 trials, SOA about 3 s): trial-varying responses in right FFA, larger for faces than cats; mask, confounds."""
import nibabel as nib
import numpy as np
import fixturelib as F

run = "sub-01_task-cats_run-1_"
img = run + "space-MNI152NLin2009cAsym_"
ev = F.events(run + "events.tsv", ["face", "cat"], n_per_condition=24, tr=1.0)
rng = np.random.default_rng(1)
amp = np.where(ev.trial_type == "face", 1.0, 0.5) + rng.normal(0, 0.3, len(ev))   # true single-trial amplitudes
resp = F.regressor(ev, tr=1.0, modulation=amp)
bold = F.bold(img + "desc-preproc_bold.nii.gz", signals=[(resp / resp.max(), "ffa_r", 2.0)])
im = nib.load(bold)
im.header.set_zooms(im.header.get_zooms()[:3] + (1.0,))           # this run was acquired with TR = 1 s
nib.Nifti1Image(np.asanyarray(im.dataobj), im.affine, im.header).to_filename(bold)
F.mask(img + "desc-brain_mask.nii.gz")
F.confounds(run + "desc-confounds_timeseries.tsv")
