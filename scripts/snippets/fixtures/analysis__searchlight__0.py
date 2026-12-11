"""Single-trial betas for 16 stimuli (4 categories, animate = face/body) in 4 runs, with an animacy pattern in right VT; brain mask."""
import numpy as np
import pandas as pd
import fixturelib as F

rng = np.random.default_rng(0)
cats = {"face": 1, "body": 1, "object": 0, "scene": 0}
stimuli = [f"{c}{i}" for c in cats for i in range(1, 5)]
rows = [{"run": r, "stimulus": s, "category": s[:-1], "animate": cats[s[:-1]]}
        for r in range(1, 5) for s in rng.permutation(stimuli)]
trials = pd.DataFrame(rows)
trials.to_csv("sub-01_task-categories_desc-trialbetas_conditions.tsv", sep="\t", index=False)
F.trial_patterns("sub-01_task-categories_space-MNI152NLin2009cAsym_desc-trialbetas_stat.nii.gz",
                 trials["animate"], centre="ffa_r", radius_mm=12, strength=0.25)
F.mask("sub-01_task-faces_run-1_space-MNI152NLin2009cAsym_desc-brain_mask.nii.gz")
