"""Movie run (300 TRs) whose VT responses follow HRF-convolved stimulus features (faces in FFA, scenes in PPA, bodies in lateral VT); VT mask and feature table."""
import numpy as np
import pandas as pd
from scipy.ndimage import gaussian_filter1d
from nilearn.glm.first_level import glover_hrf
import fixturelib as F

n = 300
rng = np.random.default_rng(0)
names = ["faces", "bodies", "scenes", "speech", "motion", "luminance"]
feats = pd.DataFrame({k: gaussian_filter1d(rng.standard_normal(n), 1.5) for k in names})   # slowly varying, like a movie
feats = (feats - feats.mean()) / feats.std()
feats.round(4).to_csv("task-movie_desc-features_timeseries.tsv", sep="\t", index=False)

hrf = glover_hrf(t_r=2.0, oversampling=1)
def response(col):
    r = np.convolve(feats[col], hrf)[:n]
    return r / r.std()

signals = [(response("faces"), "ffa_r", 1.5), (response("faces"), "ffa_l", 1.5),
           (response("scenes"), "ppa_r", 1.5), (response("scenes"), (-28, -44, -10), 1.5),
           (response("bodies"), (46, -64, -8), 1.5)]
F.bold("sub-01_task-movie_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz", n_vols=n, signals=signals)

vt_centres = [F.CENTRES["ffa_r"], F.CENTRES["ffa_l"], F.CENTRES["ppa_r"], (-28, -44, -10)]  # bilateral FFA and PPA
vt = np.any([F.sphere(c, 12) for c in vt_centres], axis=0)
F.image4d("sub-all_space-MNI152NLin2009cAsym_label-VT_mask.nii.gz", vt.astype(np.uint8))
