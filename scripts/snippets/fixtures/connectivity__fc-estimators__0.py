"""80 participants' region time series (20 regions in 4 networks): real noise plus planted age and motion effects.

Noise: the real run's 20-region time series (after 24 motion terms, WM/CSF and drift regression), phase-randomized
for each participant, so everyone has real spectra and real between-region correlations but their own time
courses. Planted: direct connections within each network (stronger with age) and a few between networks (weaker
with age), a few links of each person's own, and a signal shared by all regions that follows the participant's
framewise displacement (the real run's FD, shifted in time and scaled, plus sudden movements). 56 children
(4-12 years) move more than 24 adults (18-35), and the youngest move most. Writes participants.tsv,
regions.tsv, and per participant the region time series and a confounds table with framewise_displacement.
"""
import numpy as np
import pandas as pd
from nilearn.maskers import NiftiLabelsMasker
from nilearn.plotting import find_parcellation_cut_coords
import fixturelib as F

rng = np.random.default_rng(2026)
nets = ["Visual", "Somatomotor", "Default", "Frontoparietal"]
p, T = 20, F.N_VOLS

# Real region time series on a 20-parcel atlas of the real brain, denoised as in the snippets
atlas = F.atlas("_atlas20.nii.gz", p)
conf = pd.read_csv(F.real_run()["confounds"], sep="\t").fillna(0)
motion = [f"{a}_{x}{d}" for a in ("trans", "rot") for x in "xyz" for d in ("", "_derivative1")]
cols = motion + [c + "_power2" for c in motion] + ["white_matter", "csf"] + [c for c in conf if c.startswith("cosine")]
masker = NiftiLabelsMasker(atlas, standardize="zscore_sample", t_r=F.TR)
real = masker.fit_transform(str(F.real_run()["bold"]), confounds=conf[cols].to_numpy())
real_fd = conf["framewise_displacement"].to_numpy()[1:]

# Regions: parcel centres, 5 per network: the most posterior are "Visual", then the highest "Somatomotor",
# the most medial "Default", the rest "Frontoparietal"
xyz = find_parcellation_cut_coords(atlas)
network = np.full(p, 3)
for net, key in [(0, xyz[:, 1]), (1, -xyz[:, 2]), (2, np.abs(xyz[:, 0]))]:
    free = np.flatnonzero(network == 3)
    network[free[np.argsort(key[free])[:5]]] = net
order = np.argsort(network, kind="stable")                 # list regions network by network
xyz = xyz[order].round(1)
names = [f"{nets[network[i]][:3].lower()}{k % 5}" for k, i in enumerate(order)]
F.table("regions.tsv", pd.DataFrame({"region": names, "network": [nets[network[i]] for i in order],
                                           "x": xyz[:, 0], "y": xyz[:, 1], "z": xyz[:, 2]}))
real = real[:, order]

within = [(5 * m + k, 5 * m + k + 1) for m in range(4) for k in range(4)] + [(5 * m, 5 * m + 2) for m in range(4)]
between = [(4, 5), (9, 10), (14, 15), (2, 12), (7, 17)]
n_child, n_adult = 56, 24
age = np.r_[rng.uniform(4, 12, n_child), rng.uniform(18, 35, n_adult)].round(1)
maturity = 1 - np.exp(-(age - 4) / 8)               # fast change in childhood, slow later
mean_fd_target = np.exp(np.log(0.45) - 1.1 * maturity + rng.normal(0, 0.35, len(age)))
spec = np.fft.rfft(real, axis=0)
rows = []
for s in range(len(age)):
    sid = f"sub-{s + 1:02d}"
    # Planted network: a sparse precision matrix (direct links), simulated as an AR(1) process
    P = np.eye(p) * 1.15
    for i, j in within:
        P[i, j] = P[j, i] = -(0.24 + 0.28 * maturity[s] + rng.normal(0, 0.08))
    for i, j in between:
        P[i, j] = P[j, i] = -(0.36 - 0.28 * maturity[s] + rng.normal(0, 0.08))
    for i, j in rng.choice(p, (12, 2)):                     # a few links of this person's own (a fingerprint)
        if i != j:
            P[i, j] = P[j, i] = P[i, j] - rng.normal(0, 0.25)
    P += np.eye(p) * max(0, 0.2 - np.linalg.eigvalsh(P).min())
    L = np.linalg.cholesky(np.linalg.inv(P))
    z, X = np.zeros(p), np.zeros((T, p))
    for t in range(-20, T):
        z = 0.6 * z + 0.8 * (L @ rng.standard_normal(p))
        if t >= 0:
            X[t] = z
    # Real noise with this participant's own random phases (the same for all regions)
    phase = np.exp(1j * rng.uniform(0, 2 * np.pi, len(spec)))
    phase[0] = 1
    X += 0.6 * np.fft.irfft(spec * phase[:, None], n=T, axis=0)
    # Head motion: the real FD trace, shifted and scaled; motion adds a shared signal to every region
    fd = np.roll(real_fd, rng.integers(len(real_fd))) * 0.7 * mean_fd_target[s] / real_fd.mean()
    spikes = rng.choice(len(fd), rng.poisson(40 * mean_fd_target[s]), replace=False)
    fd[spikes] += rng.gamma(2.0, 0.25, len(spikes))            # sudden movements, more in those who move more
    fd = np.r_[np.nan, fd]
    jolt = np.convolve(np.nan_to_num(fd) - np.nanmean(fd), np.ones(3) / 3, mode="same")
    X += np.outer(jolt, rng.uniform(1.0, 2.5, p))
    F.table(f"{sid}_task-rest_atlas-toy20_timeseries.tsv", pd.DataFrame(X.round(4), columns=names))
    pd.DataFrame({"framewise_displacement": fd.round(4)}).to_csv(
        f"{sid}_task-rest_desc-confounds_timeseries.tsv", sep="\t", index=False, na_rep="n/a")
    rows.append((sid, age[s], "child" if s < n_child else "adult", round(float(np.nanmean(fd)), 4)))
F.table("participants.tsv", pd.DataFrame(rows, columns=["participant_id", "age", "group", "mean_fd"]))
