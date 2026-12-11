"""The real resting run, its brain mask and fMRIPrep confounds, GM/WM/CSF probability maps and a 20-region atlas on its grid."""
import nibabel as nib
from nilearn import image
import fixturelib as F

run = "sub-01_task-rest_run-1"
F.bold(f"{run}_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz")
F.mask(f"{run}_space-MNI152NLin2009cAsym_desc-brain_mask.nii.gz")
F.confounds(f"{run}_desc-confounds_timeseries.tsv")
F.atlas("sub-all_space-MNI152NLin2009cAsym_atlas-toy_dseg.nii.gz", 20)

# MNI152 tissue maps, resampled to the 4 mm grid of the run
shape, affine, _ = F.grid()
for tissue in ["GM", "WM", "CSF"]:
    name = f"sub-01_label-{tissue}_probseg.nii.gz"
    F.probseg(name, tissue)
    img = image.resample_img(name, target_affine=affine, target_shape=shape, interpolation="continuous",
                             force_resample=True, copy_header=True)
    F.image4d(name, img.get_fdata().clip(0, 1))
