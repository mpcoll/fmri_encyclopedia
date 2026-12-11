"""40 participants (6-30 years) with region time series whose head-motion artifact falls off with distance.

Noise: the real run's raw 24-region time series, z-scored, together with its white-matter and CSF signals,
phase-randomized for each participant (the same phases for all columns keep their real relations). Planted:
4 networks of 6 regions, and each participant's head motion (the real run's realignment parameters, shifted in
time and scaled, plus sudden jumps; younger participants move more). Motion adds an artifact around 3 random
points that nearby regions share more than distant ones: partly the movements themselves, partly a signal that
follows framewise displacement (which also reaches the WM and CSF signals). The confounds tables have the motion
parameters, framewise_displacement, white_matter, csf, global_signal and the run's cosine drift terms.
"""
import numpy as np
import pandas as pd
from scipy.ndimage import gaussian_filter1d
from nilearn.maskers import NiftiLabelsMasker
from nilearn.plotting import find_parcellation_cut_coords
import fixturelib as F

rng = np.random.default_rng(7)
R, S = 24, 40
atlas = F.atlas("_atlas24.nii.gz", R)
real = NiftiLabelsMasker(atlas, standardize=None).fit_transform(str(F.real_run()["bold"]))
conf_real = pd.read_csv(F.real_run()["confounds"], sep="\t")
real = np.c_[real, conf_real[["white_matter", "csf"]].to_numpy()]
real = (real - real.mean(0)) / real.std(0)
spec = np.fft.rfft(real, axis=0)
T = len(real)
params_real = conf_real[["trans_x", "trans_y", "trans_z", "rot_x", "rot_y", "rot_z"]].to_numpy()
params_real = params_real - params_real.mean(0)
step = np.diff(params_real, axis=0).std()          # typical volume-to-volume movement of the real run
cosines = conf_real.filter(like="cosine")

xyz = find_parcellation_cut_coords(atlas).round(1)
net = rng.permutation(np.repeat(np.arange(4), R // 4))
names = [f"r{i:02d}" for i in range(R)]
F.table("atlas-toy24_regions.tsv", pd.DataFrame({"region": names, "network": [f"net{n}" for n in net],
                                                      "x": xyz[:, 0], "y": xyz[:, 1], "z": xyz[:, 2]}))
rows = []
for s in range(S):
    sub = f"sub-{s + 1:02d}"
    age = rng.uniform(6, 30)
    level = np.exp(rng.normal(np.log(2.0) - 0.06 * (age - 15), 0.5))   # motion relative to the real run
    # Head motion: real parameters, shifted and scaled, plus sudden jumps in position
    params = np.roll(params_real, rng.integers(T), axis=0) * level
    jumps = (rng.random(T) < 0.02 * level) * rng.exponential(0.3 * level, T)
    params[:, :3] += np.cumsum(jumps)[:, None] * rng.choice([-1, 1], 3)
    d = np.vstack([np.zeros(6), np.diff(params, axis=0)])
    fd = np.abs(d[:, :3]).sum(1) + 50 * np.abs(d[:, 3:]).sum(1)  # Power et al.: rotations on a 50 mm sphere
    # Artifact around 3 random points, falling off over 35 mm, so that nearby regions share it: a mix of the
    # movements themselves (which the motion regressors can remove) and a part that follows FD (which they cannot)
    art = np.zeros((T, R))
    for c in rng.uniform(-60, 60, (3, 3)):
        w = np.exp(-np.linalg.norm(xyz - c, axis=1) ** 2 / (2 * 35 ** 2))
        tc = 0.3 * (d / step) @ rng.standard_normal(6) + 1.5 * gaussian_filter1d(fd, 1) * rng.choice([-1, 1])
        art += np.outer(tc, w)
    phase = np.exp(1j * rng.uniform(0, 2 * np.pi, len(spec)))
    phase[0] = 1
    noise = np.fft.irfft(spec * phase[:, None], n=T, axis=0)
    netsig = gaussian_filter1d(rng.standard_normal((T, 4)), 3, axis=0)
    netsig /= netsig.std(0)
    Y = noise[:, :R] + 0.6 * netsig[:, net] + art
    F.table(f"{sub}_task-rest_atlas-toy24_timeseries.tsv", pd.DataFrame(Y.round(4), columns=names))
    conf = pd.DataFrame(params.round(5), columns=["trans_x", "trans_y", "trans_z", "rot_x", "rot_y", "rot_z"])
    conf["framewise_displacement"] = np.r_[np.nan, fd[1:]].round(4)
    conf["white_matter"] = (noise[:, R] + 2 * fd).round(4)
    conf["csf"] = (noise[:, R + 1] + 1.5 * fd).round(4)
    conf["global_signal"] = Y.mean(1).round(4)
    conf = pd.concat([conf, cosines], axis=1)
    conf.to_csv(f"{sub}_task-rest_desc-confounds_timeseries.tsv", sep="\t", index=False, na_rep="n/a")
    rows.append({"participant_id": sub, "age": round(age, 1)})
F.table("participants.tsv", pd.DataFrame(rows))
