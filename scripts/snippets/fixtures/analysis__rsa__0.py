"""Run-wise betas for 16 stimuli (face, body, object, scene x 4) in 6 runs for 5 participants, with animacy,
category and exemplar structure in VT patterns; VT mask."""
import numpy as np
import pandas as pd
import fixturelib as F

shape, affine, brain = F.grid()
vt_centres = [F.CENTRES["ffa_r"], F.CENTRES["ffa_l"], F.CENTRES["ppa_r"], (-28, -44, -10)]  # bilateral FFA and PPA
vt = np.any([F.sphere(c, 12) for c in vt_centres], axis=0)
F.image4d("sub-all_space-MNI152NLin2009cAsym_label-VT_mask.nii.gz", vt.astype(np.uint8))

animate = {"face": 1, "body": 1, "object": 0, "scene": 0}
stimuli = [f"{c}{i}" for c in animate for i in range(1, 5)]
for k, sub in enumerate(["01", "02", "03", "04", "05"]):
    rng = np.random.default_rng(k)
    pat = lambda: rng.standard_normal(shape) * vt          # each participant has their own patterns
    anim = {a: pat() for a in (0, 1)}
    cat = {c: pat() for c in animate}
    true = {s: 0.12 * anim[animate[s[:-1]]] + 0.12 * cat[s[:-1]] + 0.1 * pat() for s in stimuli}
    rows, vols = [], []
    for run in range(1, 7):
        for s in rng.permutation(stimuli):
            vols.append(true[s] + rng.standard_normal(shape) * brain)
            rows.append({"run": run, "stimulus": s, "category": s[:-1]})
    F.image4d(f"sub-{sub}_task-categories_space-MNI152NLin2009cAsym_desc-runbetas_stat.nii.gz", np.stack(vols, axis=3))
    pd.DataFrame(rows).to_csv(f"sub-{sub}_task-categories_desc-runbetas_conditions.tsv", sep="\t", index=False)
