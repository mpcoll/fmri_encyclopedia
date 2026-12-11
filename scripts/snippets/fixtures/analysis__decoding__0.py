"""Single-trial betas for faces vs cats (8 runs x 8 trials each) with a weak face/cat pattern in right VT, and a VT mask.

Trials of the same condition in the same run also share a noise pattern (as neighbouring estimates do), so
splitting trials of one run between training and test sets inflates accuracy.
"""
import numpy as np
import pandas as pd
import fixturelib as F

shape, affine, brain = F.grid()
vt_centres = [F.CENTRES["ffa_r"], F.CENTRES["ffa_l"], F.CENTRES["ppa_r"], (-28, -44, -10)]  # bilateral FFA and PPA
vt = np.any([F.sphere(c, 10) for c in vt_centres], axis=0)
F.image4d("sub-01_desc-vt_mask.nii.gz", vt.astype(np.uint8))

rng = np.random.default_rng(0)
informative = F.sphere(F.CENTRES["ffa_r"], 10)
pattern = {c: rng.standard_normal(shape) * informative for c in ["face", "cat"]}
rows, vols = [], []
for run in range(1, 9):
    shared = {c: rng.standard_normal(shape) * vt for c in pattern}   # condition x run noise
    for c in rng.permutation(np.repeat(["face", "cat"], 8)):
        vols.append(rng.standard_normal(shape) * brain + 0.25 * pattern[c] + 0.5 * shared[c])
        rows.append({"run": run, "condition": c})
F.image4d("sub-01_task-cats_desc-trialbetas.nii.gz", np.stack(vols, axis=3))
pd.DataFrame(rows).to_csv("sub-01_task-cats_desc-trialbetas_labels.tsv", sep="\t", index=False)
