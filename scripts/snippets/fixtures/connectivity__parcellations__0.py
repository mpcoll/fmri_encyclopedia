"""Four resting runs built from the real run: 40 true parcels in 6 networks planted on independent real noise.

Each participant's noise is the real run with its Fourier phases randomized (the same phases for every voxel, so
the spatial correlations and spectra of real data are kept, but the time courses differ between people). On top,
every voxel of a true parcel gets its network's signal (0.8 % SD) and its parcel's own signal (0.6 % SD). The
true parcels are compact but elongated, so k-means on voxel coordinates does not reproduce them.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from sklearn.cluster import KMeans
import fixturelib as F

shape, affine, brain = F.grid()
data, _ = F._bold_array()
ijk = np.argwhere(brain)
parcel = KMeans(40, n_init=4, random_state=3).fit_predict(ijk * [1.0, 0.6, 1.6])  # elongated along y
network = np.random.default_rng(1).permutation(np.arange(40) % 6)                 # 6 networks of 6-7 parcels
truth = np.zeros(shape, np.int16)
truth[brain] = parcel + 1
F.image4d("space-MNI152NLin2009cAsym_desc-truth40_dseg.nii.gz", truth)
F.mask("sub-01_task-rest_run-1_space-MNI152NLin2009cAsym_desc-brain_mask.nii.gz")

real = data[brain]                                   # voxels x time
mean = real.mean(1, keepdims=True)
spec = np.fft.rfft(real - mean, axis=1)
T = real.shape[1]


def bold_like(rng, n):
    """n slow signals with unit SD (white noise smoothed over about 3 volumes)."""
    s = gaussian_filter1d(rng.standard_normal((T, n)), 1.5, axis=0)
    return (s - s.mean(0)) / s.std(0)


for sub in range(1, 5):
    rng = np.random.default_rng(100 + sub)
    phase = np.exp(1j * rng.uniform(0, 2 * np.pi, spec.shape[1]))
    phase[0] = 1
    noise = np.fft.irfft(spec * phase, n=T, axis=1)
    signal = 0.8 * bold_like(rng, 6)[:, network[parcel]] + 0.6 * bold_like(rng, 40)[:, parcel]  # time x voxels
    vol = np.zeros(shape + (T,), np.float32)
    vol[brain] = mean + noise + mean * signal.T / 100
    F.image4d(f"sub-0{sub}_task-rest_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz", vol)
