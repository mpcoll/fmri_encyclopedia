"""Extract the V1, V5 and SPC time series of the attention-to-visual-motion dataset for the DCM page.

Source: the "Attention to Visual Motion" dataset distributed with SPM (Büchel & Friston, 1997; one participant,
360 scans, TR 3.22 s; smoothed, normalised, realigned and slice-time corrected with SPM96), downloaded from
https://www.fil.ion.ucl.ac.uk/spm/download/data/attention/attention.zip.

The steps follow the DCM chapter of the SPM12 manual, with ordinary least squares instead of SPM's AR(1) model:
1. Grand mean scaling (mean global signal = 100) and SPM's implicit mask (every scan above 0.8 × its global).
2. A GLM with the three experimental factors (Photic: all moving or stationary dots; Motion: moving dots; Attention:
   attention to motion), each a 10-scan block convolved with the canonical HRF, plus confounds: a constant, one
   constant for each of the first three of the four concatenated sessions and a discrete cosine set (128 s).
3. For each region, the peak of its contrast (V1: Photic, V5: Motion, SPC: Attention) within 8 mm of the manual's
   coordinates, then the voxels within 8 mm of that peak with t above the p < 0.001 (uncorrected) threshold.
4. Each voxel's series adjusted for the confounds (the effects of interest are kept), and the region's first
   eigenvariate, scaled and signed as SPM's spm_regions does.

Output: src/data/dcm-attention.json.

Usage: python scripts/make_dcm_attention.py <folder holding attention/functional and attention/factors.mat>
"""
import glob, json, os, sys
import numpy as np, nibabel as nib, scipy.io as sio
from scipy import stats
from nilearn.glm.first_level import compute_regressor

SRC = sys.argv[1]
TR, N = 3.22, 360
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "data", "dcm-attention.json")
# Coordinates from the SPM12 manual (DCM for fMRI, attention to visual motion), contrast used to find the peak.
REGIONS = [("V1", "Photic", (0, -93, 18)), ("V5", "Motion", (-36, -87, -3)), ("SPC", "Attention", (-27, -84, 36))]
RADIUS = 8.0

files = sorted(glob.glob(os.path.join(SRC, "attention", "functional", "snf*.img")))
assert len(files) == N, len(files)
imgs = [nib.load(f) for f in files]
A = imgs[0].affine
Y = np.stack([np.asarray(im.dataobj, dtype=np.float64) for im in imgs], axis=-1)  # x, y, z, t
shape = Y.shape[:3]

# 1. Globals as in spm_global: mean of the voxels above an eighth of the scan's mean.
glob_ = np.array([Y[..., t][Y[..., t] > Y[..., t].mean() / 8].mean() for t in range(N)])
mask = np.all(Y > 0.8 * glob_, axis=-1)
Y = Y[mask].T * (100 / glob_.mean())  # time × voxels
ijk = np.argwhere(mask)
xyz = (A @ np.c_[ijk, np.ones(len(ijk))].T)[:3].T

# 2. Design.
fac = sio.loadmat(os.path.join(SRC, "attention", "factors.mat"))
onsets = {"Stationary": fac["stat"].ravel(), "NoAttention": fac["natt"].ravel(), "Attention": fac["att"].ravel()}
frame_times = np.arange(N) * TR


def block_reg(starts):
    cond = np.vstack([np.asarray(starts) * TR, np.full(len(starts), 10 * TR), np.ones(len(starts))])
    return compute_regressor(cond, "spm", frame_times)[0][:, 0]


photic = block_reg(np.concatenate(list(onsets.values())))
motion = block_reg(np.concatenate([onsets["NoAttention"], onsets["Attention"]]))
attention = block_reg(onsets["Attention"])
interest = np.c_[photic, motion, attention]
sess = np.zeros((N, 3))
for k in range(3):
    sess[k * 90 : (k + 1) * 90, k] = 1
n_cos = int(np.floor(2 * N * TR / 128))
cosines = np.array([np.sqrt(2 / N) * np.cos(np.pi * (2 * np.arange(N) + 1) * k / (2 * N)) for k in range(1, n_cos + 1)]).T
X0 = np.c_[np.ones(N), sess, cosines]
X = np.c_[interest, X0]
beta, *_ = np.linalg.lstsq(X, Y, rcond=None)
res = Y - X @ beta
df = N - np.linalg.matrix_rank(X)
sigma2 = (res**2).sum(0) / df
XtXi = np.linalg.pinv(X.T @ X)
t_thr = stats.t.isf(0.001, df)


def tmap(c):
    c = np.r_[c, np.zeros(X.shape[1] - 3)]
    return (c @ beta) / np.sqrt(sigma2 * (c @ XtXi @ c))


# 4. Confounds removed from every voxel (what SPM calls adjusting for the effects of interest).
Yadj = Y - X0 @ beta[3:]
out = {"tr": TR, "scans": N, "regions": [], "y": []}
for name, con, centre in REGIONS:
    t = tmap(np.eye(3)[["Photic", "Motion", "Attention"].index(con)])
    near = np.linalg.norm(xyz - np.array(centre), axis=1) <= RADIUS
    peak = np.flatnonzero(near)[np.argmax(t[near])]
    sel = (np.linalg.norm(xyz - xyz[peak], axis=1) <= RADIUS) & (t > t_thr)
    y = Yadj[:, sel]
    # First eigenvariate as in spm_regions: u * sqrt(s1 / voxels), signed to match the mean series.
    u, s, vt = np.linalg.svd(y, full_matrices=False)
    sign = np.sign(vt[0].sum())
    ev = u[:, 0] * sign * s[0] / np.sqrt(y.shape[1])
    out["regions"].append(
        {"name": name, "contrast": con, "centre": list(centre), "peak": [round(v) for v in xyz[peak]],
         "tPeak": round(float(t[peak]), 1), "voxels": int(sel.sum()), "varianceExplained": round(float(s[0] ** 2 / (s**2).sum()), 3)}
    )
    out["y"].append([round(float(v), 4) for v in ev])
    print(name, out["regions"][-1], "sd", ev.std().round(3))

out["df"] = int(df)
out["tThreshold"] = round(float(t_thr), 2)
with open(OUT, "w") as f:
    json.dump(out, f, separators=(",", ":"))
    f.write("\n")
print("wrote", os.path.relpath(OUT), os.path.getsize(OUT), "bytes")
