"""Faces run with adaptation at (20, -20, 0): repeat < new_view < different (release 0.5), for the snippet's own pairs."""
import numpy as np
import pandas as pd
import fixturelib as F

# The same pairs the snippet draws (same seed and steps)
rng = np.random.default_rng(1)
pair_types = rng.permutation(np.repeat(["repeat", "new_view", "different"], 8))
onsets = 6 + np.cumsum(rng.choice([8, 10, 12], size=len(pair_types)))
onsets = onsets[onsets < 260]
ev = pd.DataFrame({"onset": onsets, "duration": 1.0, "trial_type": pair_types[: len(onsets)]})

img = "sub-01_task-faces_run-1_space-MNI152NLin2009cAsym_"
roi = (20, -20, 0)
F.bold(img + "desc-preproc_bold.nii.gz", ev, effects={"repeat": 1.0, "new_view": 1.5, "different": 2.0},
       centres={c: roi for c in ["repeat", "new_view", "different"]})
F.mask(img + "desc-brain_mask.nii.gz")
