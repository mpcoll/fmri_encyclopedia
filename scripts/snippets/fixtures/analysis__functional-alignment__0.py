"""Five participants share a 30-dimensional VT response space, mapped to voxels differently in each brain:
movie runs (real noise, phase-randomized per participant) and run-wise betas for 16 stimuli in 4 categories; VT mask."""
import nibabel as nib
import numpy as np
import pandas as pd
from scipy.ndimage import gaussian_filter1d
import fixturelib as F


def scrambled_run(seed):
    """The real run with phase-randomized time courses (the same random phases in every voxel): noise with the
    run's spectrum and spatial correlations, but independent between participants."""
    real = nib.load(F.real_run()["bold"])
    f = np.fft.rfft(np.asarray(real.dataobj, dtype=np.float32), axis=3)
    phase = np.exp(2j * np.pi * np.random.default_rng(seed).random(f.shape[3]))
    phase[0] = phase[-1] = 1                                       # keep the mean (and the Nyquist term real)
    return np.fft.irfft(f * phase, n=real.shape[3], axis=3).astype(np.float32), real


shape, affine, brain = F.grid()
vt_centres = [F.CENTRES["ffa_r"], F.CENTRES["ffa_l"], F.CENTRES["ppa_r"], (-28, -44, -10)]  # bilateral FFA and PPA
vt = np.any([F.sphere(c, 12) for c in vt_centres], axis=0)
F.image4d("sub-all_space-MNI152NLin2009cAsym_label-VT_mask.nii.gz", vt.astype(np.uint8))

rng = np.random.default_rng(0)
K, V = 30, int(vt.sum())
movie = gaussian_filter1d(rng.standard_normal((168, K)), 2, axis=0)  # shared response to the movie
movie /= movie.std(0)
common = rng.standard_normal((K, V))  # the part of topography shared across brains
centroid = {c: rng.standard_normal(K) for c in ["face", "body", "object", "scene"]}
stim = {f"{c}{i}": centroid[c] + 0.7 * rng.standard_normal(K) for c in centroid for i in range(1, 5)}

for k, sub in enumerate(["01", "02", "03", "04", "05"]):
    W = (0.25 * common + rng.standard_normal((K, V))) / np.sqrt(1.0625 * K)  # this brain's mapping to voxels
    d, real = scrambled_run(k)
    vox = d[vt]
    vox += 0.7 * (movie @ W).T * vox.std(1, keepdims=True)  # signal SD = 0.7 x noise SD
    d[vt] = vox
    nib.Nifti1Image(d, affine, real.header).to_filename(f"sub-{sub}_task-movie_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz")

    rows, vols = [], []
    for run in range(1, 5):
        for s in rng.permutation(list(stim)):
            v = rng.standard_normal(shape) * brain
            v[vt] += 0.2 * (stim[s] @ W)
            vols.append(v)
            rows.append({"run": run, "stimulus": s, "category": s[:-1]})
    F.image4d(f"sub-{sub}_task-categories_space-MNI152NLin2009cAsym_desc-runbetas_stat.nii.gz", np.stack(vols, axis=3))
    pd.DataFrame(rows).to_csv(f"sub-{sub}_task-categories_desc-runbetas_conditions.tsv", sep="\t", index=False)
