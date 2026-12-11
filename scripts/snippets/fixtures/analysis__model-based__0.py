"""Faces run standing in for a learning run: cue response in V1, outcome response scaled by the RW prediction error in left ventral striatum."""
import numpy as np
import pandas as pd
import fixturelib as F

# The snippet's simulated rewards and Rescorla-Wagner prediction errors (same seed, alpha 0.3)
rng = np.random.default_rng(0)
reward = (rng.random(24) < np.r_[np.full(12, 0.8), np.full(12, 0.2)]).astype(float)
v, pe = 0.5, []
for r in reward:
    pe.append(r - v)
    v += 0.3 * (r - v)
onsets = 8 + 12 * np.arange(24)
cue = pd.DataFrame({"onset": onsets, "duration": 1.0})
outcome = pd.DataFrame({"onset": onsets + 4, "duration": 1.0})

pe_reg = F.regressor(outcome, modulation=np.array(pe) - np.mean(pe))
cue_reg = F.regressor(cue)
img = "sub-01_task-faces_run-1_space-MNI152NLin2009cAsym_"
F.bold(img + "desc-preproc_bold.nii.gz",
       signals=[(cue_reg / cue_reg.max(), "v1", 1.5), (pe_reg / np.abs(pe_reg).max(), "striatum_l", 1.5)])
F.mask(img + "desc-brain_mask.nii.gz")
