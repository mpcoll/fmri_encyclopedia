"""Five participants listening to a story: a toy 6-parcel atlas; real noise phase-randomized per participant, plus a
shared story-driven signal that is strong in parcels 1-2, weaker in parcel 3 and absent elsewhere."""
import nibabel as nib
import numpy as np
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


atlas = "sub-all_space-MNI152NLin2009cAsym_atlas-toy_dseg.nii.gz"
F.atlas(atlas, 6)
labels = nib.load(atlas).get_fdata()
rng = np.random.default_rng(0)
gain = {1: 1.0, 2: 0.8, 3: 0.4}                                       # signal SD relative to the parcel's noise SD
story = {p: gaussian_filter1d(rng.standard_normal(168), 2) for p in gain}
for k, sub in enumerate(["01", "02", "03", "04", "05"]):
    d, real = scrambled_run(k)
    for p, g in gain.items():
        inside = labels == p
        noise_sd = d[inside].mean(0).std()
        d[inside] += g * noise_sd * story[p] / story[p].std()
    nib.Nifti1Image(d, real.affine, real.header).to_filename(
        f"sub-{sub}_task-story_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz")
