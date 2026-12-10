"""Reference design matrices from Nilearn for src/lib/fmri/__tests__/glm.test.ts."""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from nilearn.glm.first_level import make_first_level_design_matrix

out = {}
tr, n = 2.0, 150
frame_times = np.arange(n) * tr

# Block design: 20 s on, 20 s off, plus a second condition.
block = pd.DataFrame({
    "onset": [10, 50, 90, 130, 170, 210, 250],
    "duration": [20] * 7,
    "trial_type": ["a", "b", "a", "b", "a", "b", "a"],
})
dm = make_first_level_design_matrix(frame_times, block, hrf_model="glover", drift_model="cosine", high_pass=1 / 128)
out["block"] = {"events": block.to_dict("list"), "columns": list(dm.columns), "X": dm.values.T.tolist()}

# Event-related design with short events.
rs = np.random.RandomState(0)
on = np.cumsum(rs.uniform(2, 6, 60))
on = on[on < 290]
er = pd.DataFrame({"onset": on, "duration": [1.0] * len(on), "trial_type": ["a" if i % 2 else "b" for i in range(len(on))]})
dm = make_first_level_design_matrix(frame_times, er, hrf_model="glover", drift_model="cosine", high_pass=1 / 128)
X = dm.values
c = np.array([1 if col == "a" else -1 if col == "b" else 0 for col in dm.columns], float)
eff = 1 / (c @ np.linalg.inv(X.T @ X) @ c)
out["er"] = {"events": er.to_dict("list"), "columns": list(dm.columns), "X": X.T.tolist(), "eff_a_minus_b": float(eff)}

# FIR on a slow design (onsets on scan boundaries).
slow = pd.DataFrame({"onset": np.arange(10, 290, 16.0), "duration": [1.0] * 18, "trial_type": ["a"] * 18})
dm = make_first_level_design_matrix(frame_times, slow, hrf_model="fir", fir_delays=list(range(8)), drift_model=None)
out["fir"] = {"events": slow.to_dict("list"), "columns": list(dm.columns), "X": dm.values.T.tolist()}

dest = Path(__file__).resolve().parents[2] / "src/lib/fmri/__tests__/fixtures/glm_nilearn.json"
dest.write_text(json.dumps(out))
print("wrote", dest, {k: v["columns"] for k, v in out.items()})
