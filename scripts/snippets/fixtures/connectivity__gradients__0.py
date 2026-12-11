"""30 participants' 40-region time series (15 adults, 15 children) whose two main connectivity axes swap order.

Noise: the real run's 40-region time series (after 24 motion terms, WM/CSF and drift regression), phase-randomized
for each participant (real spectra and real between-region correlations, independent time courses). Planted: two
shared axes over the 5 networks, a sensory-to-association hierarchy (Visual and Somatomotor to Default) and a
visual-to-somatomotor axis. In adults the hierarchy is the stronger, in children the visual-somatomotor axis is,
so the children's first two gradients are the adults' in reverse order (as Dong et al. 2021 reported).
"""
import numpy as np
import pandas as pd
from nilearn.maskers import NiftiLabelsMasker
from nilearn.plotting import find_parcellation_cut_coords
import fixturelib as F

rng = np.random.default_rng(7)
p = 40
nets = ["Visual", "Somatomotor", "DorsalAttention", "FrontoParietal", "Default"]

# Real region time series on a 40-parcel atlas, denoised
atlas = F.atlas("_atlas40.nii.gz", p)
conf = pd.read_csv(F.real_run()["confounds"], sep="\t").fillna(0)
motion = [f"{a}_{x}{d}" for a in ("trans", "rot") for x in "xyz" for d in ("", "_derivative1")]
cols = motion + [c + "_power2" for c in motion] + ["white_matter", "csf"] + [c for c in conf if c.startswith("cosine")]
real = NiftiLabelsMasker(atlas, standardize="zscore_sample", t_r=F.TR).fit_transform(
    str(F.real_run()["bold"]), confounds=conf[cols].to_numpy())
T = len(real)

# Networks of 8 parcels: most posterior Visual, then highest Somatomotor, most medial Default, then the most
# posterior of the rest DorsalAttention, the remaining (frontal) FrontoParietal
xyz = find_parcellation_cut_coords(atlas)
network = np.full(p, 3)
for net, key in [(0, xyz[:, 1]), (1, -xyz[:, 2]), (4, np.abs(xyz[:, 0])), (2, xyz[:, 1])]:
    free = np.flatnonzero(network == 3)
    network[free[np.argsort(key[free])[:8]]] = net
order = np.argsort(network, kind="stable")
xyz, network, real = xyz[order].round(1), network[order], real[:, order]
regions = pd.DataFrame({"region": [f"{nets[n][:3].lower()}{k % 8}" for k, n in enumerate(network)],
                        "network": [nets[n] for n in network], "x": xyz[:, 0], "y": xyz[:, 1], "z": xyz[:, 2]})
F.table("atlas-toy40_regions.tsv", regions)

hierarchy = np.array([-1.0, -0.7, -0.2, 0.4, 1.0])[network] + rng.normal(0, 0.15, p)
sensory = np.array([1.0, -1.0, 0.2, 0.0, 0.0])[network] + rng.normal(0, 0.15, p)
spec = np.fft.rfft(real, axis=0)
people = []
for i in range(30):
    group = "adult" if i < 15 else "child"
    w_h, w_s = (1.0, 0.3) if group == "adult" else (0.3, 1.0)
    phase = np.exp(1j * rng.uniform(0, 2 * np.pi, len(spec)))
    phase[0] = 1
    noise = np.fft.irfft(spec * phase[:, None], n=T, axis=0)
    lat = rng.standard_normal((T, 2))
    ts = w_h * np.outer(lat[:, 0], hierarchy) + w_s * np.outer(lat[:, 1], sensory) + noise
    sid = f"sub-{i + 1:02d}"
    F.table(f"{sid}_task-rest_atlas-toy40_timeseries.tsv", pd.DataFrame(ts.round(4), columns=regions.region))
    age = rng.uniform(20, 35) if group == "adult" else rng.uniform(5, 9)
    people.append({"participant_id": sid, "group": group, "age": round(float(age), 1)})
F.table("participants.tsv", pd.DataFrame(people))
