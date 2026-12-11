"""A faces z map (blobs in both fusiform face areas) and a bold run sampled onto fsaverage5 (left hemisphere GIFTI)."""
import nibabel as nib
import numpy as np
from nilearn import datasets, surface
import fixturelib as F

F.stat_map("sub-01_task-faces_space-MNI152NLin2009cAsym_desc-faces_zstat.nii.gz",
           blobs=((40, -52, -18, 6.0), (-40, -52, -18, 5.0)))

fsavg = datasets.fetch_surf_fsaverage("fsaverage5")
ts = surface.vol_to_surf(str(F.real_run()["bold"]), fsavg.pial_left, inner_mesh=fsavg.white_left)  # vertices x time
arrays = [nib.gifti.GiftiDataArray(v.astype(np.float32), intent="NIFTI_INTENT_TIME_SERIES") for v in ts.T]
nib.save(nib.gifti.GiftiImage(darrays=arrays), "sub-01_task-faces_run-1_hemi-L_space-fsaverage5_bold.func.gii")
