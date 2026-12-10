"""Extract one axial slice of real, fMRIPrep-preprocessed runs for the quality-control demo.

Source: OpenNeuro ds000228 (Richardson et al., 2018; children and adults watching a short animated film),
preprocessed with fMRIPrep 21.0.2 by the OpenNeuro preprocessing team
(s3://openneuro-derivatives/fmriprep/ds000228-fmriprep/). Both are released under the PDDL.

For each participant: the MNI152NLin2009cAsym res-2 BOLD run, its brain mask and aseg segmentation,
and the confounds file. The axial slice nearest z = +12 mm is block-averaged to 4-mm voxels; each voxel
is labelled grey matter, white matter or CSF by majority vote of the aseg labels. Output: one JSON file per
participant in public/demo-data/real-runs/, with each voxel's series stored as base64 int16 around its mean.

Usage: python scripts/make_real_runs.py <folder with the downloaded files> <folder with confounds TSVs>
"""
import base64, json, sys
import numpy as np, nibabel as nib, pandas as pd

SRC, CONF = sys.argv[1], sys.argv[2]
RUNS = [
    ("adult-low", "sub-pixar129", "Adult, little motion"),
    ("child-moderate", "sub-pixar047", "Child, moderate motion"),
    ("child-high", "sub-pixar012", "Child, a lot of motion"),
]
GM = {3, 42, 8, 47, 10, 11, 12, 13, 17, 18, 26, 49, 50, 51, 52, 53, 54, 58}
WM = {2, 41, 7, 46, 77, 251, 252, 253, 254, 255}
CSF = {4, 5, 14, 15, 24, 31, 43, 44, 63}
KEEP = ["trans_x", "trans_y", "trans_z", "rot_x", "rot_y", "rot_z", "framewise_displacement", "dvars", "std_dvars",
        "global_signal", "white_matter", "csf"]
# Up to five aCompCor components (fMRIPrep writes as many as explain 50 % of the variance, sometimes fewer).

for key, sub, label in RUNS:
    pre = f"{SRC}/{sub}_task-pixar_space-MNI152NLin2009cAsym_res-2_"
    bold = nib.load(pre + "desc-preproc_bold.nii.gz")
    A = bold.affine
    k = int(round((12 - A[2, 3]) / A[2, 2]))
    data = np.asarray(bold.dataobj[:, :, k, :], dtype=np.float64)  # x, y, t
    mask = np.asarray(nib.load(pre + "desc-brain_mask.nii.gz").dataobj)[:, :, k] > 0
    aseg = np.asarray(nib.load(pre + "desc-aseg_dseg.nii.gz").dataobj)[:, :, k].astype(int)
    nx, ny = data.shape[0] // 2, data.shape[1] // 2
    vox, labs, series = [], [], []
    for bx in range(nx):
        for by in range(ny):
            sl = (slice(2 * bx, 2 * bx + 2), slice(2 * by, 2 * by + 2))
            m = mask[sl]
            if m.sum() < 3:
                continue
            a = aseg[sl][m]
            votes = [sum(v in GM for v in a), sum(v in WM for v in a), sum(v in CSF for v in a)]
            if max(votes) == 0:
                continue
            ts = data[sl][m].mean(axis=0)
            if ts.mean() <= 0:
                continue
            # Display grid: row 0 = anterior (largest y), column 0 = participant's left (smallest x).
            vox.append(int((ny - 1 - by) * nx + bx))
            labs.append(int(np.argmax(votes)) + 1)  # 1 = grey matter, 2 = white matter, 3 = CSF
            series.append(ts)
    series = np.array(series)
    means = series.mean(axis=1)
    dev = series - means[:, None]
    scale = np.maximum(np.abs(dev).max(axis=1), 1e-6) / 32767
    q = np.rint(dev / scale[:, None]).astype("<i2")
    conf = pd.read_csv(f"{CONF}/{sub}_task-pixar_desc-confounds_timeseries.tsv", sep="\t")
    cos = [c for c in conf.columns if c.startswith("cosine")]
    acc = [f"a_comp_cor_{i:02d}" for i in range(5) if f"a_comp_cor_{i:02d}" in conf.columns]
    out = {
        "id": key, "participant": sub, "label": label, "tr": 2.0, "nVol": int(series.shape[1]),
        "nx": int(nx), "ny": int(ny), "voxelMm": 4, "zMm": float(A[2, 3] + k * A[2, 2]),
        "voxels": vox, "tissue": labs,
        "mean": [round(float(v), 2) for v in means], "scale": [float(f"{v:.6g}") for v in scale],
        "series": base64.b64encode(q.tobytes()).decode(),
        "confounds": {c: [None if pd.isna(v) else float(f"{v:.6g}") for v in conf[c]] for c in KEEP + acc + cos},
    }
    with open(f"public/demo-data/real-runs/{key}.json", "w") as f:
        json.dump(out, f, separators=(",", ":"))
    fd = conf.framewise_displacement.fillna(0)
    print(key, sub, "voxels", len(vox), "GM/WM/CSF", [labs.count(i) for i in (1, 2, 3)], "mean FD", round(fd.mean(), 3), "cosines", len(cos))
