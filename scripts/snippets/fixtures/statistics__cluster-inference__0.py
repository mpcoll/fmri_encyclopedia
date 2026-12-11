"""25 patients and 25 controls: smooth noise contrast maps, patients higher in left striatum and right DLPFC; brain mask."""
import numpy as np
import pandas as pd
import fixturelib as F

F.mask("cl_mask.nii.gz")
rng = np.random.default_rng(42)
rows = []
for i in range(1, 51):
    group = "patient" if i <= 25 else "control"
    # Each participant's effect map: unit-SD smooth noise (8 mm FWHM); patients add a focal increase in the
    # left striatum (near the a priori coordinate of the small-volume page) and a weaker, wider one in right DLPFC.
    blobs = [(-18, 6, 6, 1.4), (44, 30, 26, 0.9), (40, 38, 30, 0.9)] if group == "patient" else []
    path = f"cl_maps/sub-{i:02d}_contrast-taskVsBaseline_stat-effect_statmap.nii.gz"
    F.stat_map(path, blobs=blobs, seed=int(rng.integers(1e6)))
    rows.append({"participant_id": f"sub-{i:02d}", "group": group, "age": int(rng.integers(20, 45)), "file": path})
F.table("cl_participants.tsv", pd.DataFrame(rows))
