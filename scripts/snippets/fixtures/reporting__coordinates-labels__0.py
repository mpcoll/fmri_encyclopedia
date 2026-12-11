"""Group z map on the 2 mm MNI grid (two occipital peaks, a negative posterior cingulate peak) and the Harvard-Oxford cortical atlas."""
import numpy as np
import nibabel as nib
import pandas as pd
from nilearn import datasets
import fixturelib as F

# Smooth unit-variance noise (14 mm FWHM) plus peaks at the coordinates of the page's demo; the blob in left
# superior temporal cortex (z about 2.4) lies in the visualization page's cuts and vanishes when thresholded at 3.1.
brain = datasets.load_mni152_brain_mask(resolution=2)
blobs = [(-41, -82, 7, 6.0), (29, -91, 16, 5.5), (-2, -24, 32, -4.5), (-44, -24, 6, 2.4)]
F.stat_map("rv_zmap.nii.gz", blobs=blobs, smooth_mm=14, seed=1, affine=brain.affine, shape=brain.shape)
z = nib.load("rv_zmap.nii.gz").get_fdata() * brain.get_fdata()
F.image4d("rv_zmap.nii.gz", z, brain.affine)

ho = datasets.fetch_atlas_harvard_oxford("cort-maxprob-thr25-2mm", verbose=0)  # 29 MB download, then cached
ho.maps.to_filename("rv_atlas.nii.gz")
F.table("rv_atlas_labels.tsv", pd.DataFrame({"index": np.arange(len(ho.labels)), "name": ho.labels}))
