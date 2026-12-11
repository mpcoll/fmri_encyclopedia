"""A normalized T1w and brain mask: the MNI152 template and its mask, 2 % too large and shifted, as after an imperfect registration."""
import nibabel as nib
import numpy as np
from nilearn import datasets

warp = np.diag([1.02, 1.02, 1.02, 1.0])     # 2 % too large ...
warp[:3, 3] = [1.0, -2.0, 1.5]              # ... and off by a couple of millimetres
for img, name in [(datasets.load_mni152_template(resolution=2), "desc-preproc_T1w"),
                  (datasets.load_mni152_brain_mask(resolution=2), "desc-brain_mask")]:
    nib.Nifti1Image(img.get_fdata().astype(np.float32), warp @ img.affine).to_filename(
        f"sub-01_space-MNI152NLin2009cAsym_{name}.nii.gz")
