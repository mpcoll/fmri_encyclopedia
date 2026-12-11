"""Faces run (150 volumes) with trial-wise difficulty and RT (r about 0.5): difficulty drives left DLPFC, RT left M1, every trial V1."""
import numpy as np
import fixturelib as F

def difficulty(rng, n):
    return rng.integers(1, 6, n)            # 1 (easy) to 5 (hard)

ev = F.events("sub-01_task-faces_run-1_desc-pmod_events.tsv", ["faces"], n_per_condition=36, n_vols=150, seed=3,
              columns={"difficulty": difficulty})
rng = np.random.default_rng(3)
ev["rt"] = np.round(0.55 + 0.06 * ev["difficulty"] + rng.normal(0, 0.1, len(ev)), 3)   # harder trials are slower
ev.to_csv("sub-01_task-faces_run-1_desc-pmod_events.tsv", sep="\t", index=False)

def pmod(col):
    reg = F.regressor(ev, n_vols=150, modulation=ev[col] - ev[col].mean())
    return reg / np.abs(reg).max()

main = F.regressor(ev, n_vols=150)
img = "sub-01_task-faces_run-1_space-MNI152NLin2009cAsym_"
F.bold(img + "desc-preproc_bold.nii.gz", n_vols=150,
       signals=[(main / main.max(), "v1", 1.5), (pmod("difficulty"), "dlpfc_l", 1.5), (pmod("rt"), "m1_l", 1.5)])
F.mask(img + "desc-brain_mask.nii.gz")
