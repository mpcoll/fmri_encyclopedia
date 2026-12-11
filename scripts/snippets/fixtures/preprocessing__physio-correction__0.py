"""BIDS physio recording (cardiac, respiratory, trigger at 100 Hz) and a 150-volume run with RETROICOR-type noise planted."""
import gzip
import nibabel as nib
import numpy as np
import fixturelib as F

prefix = "sub-01_task-rest_run-1"
fs, t0, tr, n_vols = 100.0, -5.0, 2.0, 150
rng = np.random.default_rng(0)
t = t0 + np.arange(int((n_vols * tr + 10) * fs)) / fs

# Heart at about 70 bpm with beat-to-beat variability; cardiac phase runs 0..2pi between beats
tb = t0 - 0.5 + np.cumsum(rng.normal(0.86, 0.05, 400))
k = np.clip(np.searchsorted(tb, t) - 1, 0, len(tb) - 2)
phase_c = 2 * np.pi * (t - tb[k]) / (tb[k + 1] - tb[k])
cardiac = np.exp(-0.5 * ((phase_c - 1.0) / 0.45) ** 2) + 0.3 * np.exp(-0.5 * ((phase_c - 3.0) / 0.5) ** 2)
cardiac += 0.03 * rng.standard_normal(t.size) + 0.1 * np.sin(2 * np.pi * t / 25)

# Breathing at about 15 breaths per minute, with slowly varying rate and depth
phase_r = 2 * np.pi * np.cumsum(0.25 + 0.03 * np.sin(2 * np.pi * t / 60)) / fs
depth = 1 + 0.3 * np.sin(2 * np.pi * t / 45)
respiratory = 2.0 - depth * np.cos(phase_r) + 0.02 * rng.standard_normal(t.size)

trigger = np.zeros(t.size)
trigger[np.round((np.arange(n_vols) * tr - t0) * fs).astype(int)] = 1
with gzip.open(f"{prefix}_physio.tsv.gz", "wt") as f:
    np.savetxt(f, np.column_stack([cardiac, respiratory, trigger]), fmt="%.4f", delimiter="\t")
F.sidecar(f"{prefix}_physio.json", SamplingFrequency=fs, StartTime=t0,
          Columns=["cardiac", "respiratory", "trigger"])

# The run: strong cardiac pulsation in brainstem and ventricles, and weaker cardiac and respiratory noise everywhere
i = np.round((np.arange(n_vols) * tr + tr / 2 - t0) * fs).astype(int)       # mid-volume samples
card_tc = np.cos(phase_c[i]) + 0.5 * np.cos(2 * phase_c[i] - 1.0)
resp_tc = np.cos(phase_r[i]) * depth[i]
bold = f"{prefix}_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz"
F.bold(bold, n_vols=n_vols, radius_mm=30.0, signals=[(card_tc, (0, -32, -30), 3.0), (card_tc, (0, -10, 15), 2.0)])
img = nib.load(bold)
data = img.get_fdata(dtype=np.float32)
widespread = 0.002 * card_tc + 0.0025 * resp_tc                              # 0.2 % and 0.25 % of the mean
data += data.mean(axis=3, keepdims=True) * F.grid()[2][..., None] * widespread.astype(np.float32)
nib.Nifti1Image(data, img.affine, img.header).to_filename(bold)
F.mask(f"{prefix}_space-MNI152NLin2009cAsym_desc-brain_mask.nii.gz")
