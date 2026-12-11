"""MP2RAGE magnitude and phase images of both inversions (2 mm MNI tissue maps), Siemens phase scaled to [-4096, 4096]."""
import numpy as np
import nibabel as nib
from nilearn.datasets import load_mni152_gm_template, load_mni152_wm_template

gm_img = load_mni152_gm_template(resolution=2)
gm, wm = gm_img.get_fdata(), load_mni152_wm_template(resolution=2).get_fdata()
head = (gm + wm) > 0.05
csf = np.clip(1 - gm - wm, 0, 1) * head

# Real-valued signal of each tissue at the two inversion times (after the readout train): at TI1 grey matter
# and CSF are still inverted (negative), at TI2 all have recovered. UNI comes out WM > GM > CSF.
s1 = 0.15 * wm - 0.20 * gm - 0.60 * csf
s2 = 0.90 * wm + 0.70 * gm + 0.45 * csf
rng = np.random.default_rng(0)
shape = gm.shape
background_phase = np.pi * np.indices(shape)[0] / shape[0]  # smooth, the same for both inversions (one coil combination)
for inv, s in ((1, s1), (2, s2)):
    c = 1000 * s * head * np.exp(1j * background_phase)
    c += rng.normal(0, 8, shape) + 1j * rng.normal(0, 8, shape)  # complex thermal noise everywhere
    nib.Nifti1Image(np.abs(c).astype(np.float32), gm_img.affine).to_filename(f"sub-01_inv-{inv}_part-mag_MP2RAGE.nii.gz")
    phase = np.round(np.angle(c) / np.pi * 4096).astype(np.int16)
    nib.Nifti1Image(phase, gm_img.affine).to_filename(f"sub-01_inv-{inv}_part-phase_MP2RAGE.nii.gz")
