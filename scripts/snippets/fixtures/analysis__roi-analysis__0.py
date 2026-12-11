"""Faces/houses block run (150 volumes): 1 % response to face blocks at (20, -20, 0), 0.5 % to houses; brain mask."""
import fixturelib as F

run = "sub-01_task-faces_run-1_"
img = run + "space-MNI152NLin2009cAsym_"
ev = F.blocks(run + "events.tsv", ["faces", "houses"], n_vols=150)
roi = (20, -20, 0)
F.bold(img + "desc-preproc_bold.nii.gz", ev, effects={"faces": 1.0, "houses": 0.5},
       centres={"faces": roi, "houses": roi}, n_vols=150)
F.mask(img + "desc-brain_mask.nii.gz")
