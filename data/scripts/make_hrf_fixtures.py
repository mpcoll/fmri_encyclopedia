"""Reference values from Nilearn for the browser HRF code (src/lib/fmri/hrf.ts).

Run from the repository root:  python data/scripts/make_hrf_fixtures.py
Writes src/lib/fmri/__tests__/fixtures/hrf_nilearn.json, used by `npm test`.
"""

import json
from pathlib import Path

import nilearn
import numpy as np
from nilearn.glm.first_level import compute_regressor, glover_hrf, spm_hrf

TR, OVERSAMPLING = 2.0, 16
frame_times = np.arange(0, 100, TR)
events = {"onsets": [5.0, 20.0, 23.0, 50.0], "durations": [1.0, 1.0, 1.0, 12.0]}
exp_condition = np.array([events["onsets"], events["durations"], np.ones(4)])

out = {
    "nilearn_version": nilearn.__version__,
    "tr": TR,
    "oversampling": OVERSAMPLING,
    "spm_hrf": spm_hrf(TR, oversampling=OVERSAMPLING).tolist(),
    "glover_hrf": glover_hrf(TR, oversampling=OVERSAMPLING).tolist(),
    "events": events,
    "frame_times": frame_times.tolist(),
    "regressor_spm": compute_regressor(exp_condition, "spm", frame_times)[0][:, 0].tolist(),
    "regressor_glover": compute_regressor(exp_condition, "glover", frame_times)[0][:, 0].tolist(),
}
path = Path("src/lib/fmri/__tests__/fixtures/hrf_nilearn.json")
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(json.dumps(out))
print("Wrote", path)
