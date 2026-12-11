"""One run with the block design of the attention-to-visual-motion study (360 scans, TR 3.22 s).

The real run is repeated to 360 volumes and three responses are planted, each a block regressor convolved with the
Glover HRF: a V1 sphere responds to every block with dots (photic), a V5 sphere to moving dots, more strongly with
attention, and a superior parietal sphere mainly to the attention blocks. The header's TR is set to 3.22 s.
"""
import nibabel as nib
import numpy as np
from nilearn.glm.first_level import compute_regressor
import fixturelib as F

run, n, tr = "sub-01_task-attention", 360, 3.22
starts = {"S": [80, 170, 260, 350], "N": [30, 70, 120, 160, 190, 230, 280, 320],
          "A": [10, 50, 100, 140, 210, 250, 300, 340]}
frame_times = np.arange(n) * tr


def blocks(kinds):
    onsets = np.array(sorted(s * tr for k in kinds for s in starts[k]))
    reg, _ = compute_regressor(np.vstack([onsets, np.full(len(onsets), 10 * tr), np.ones(len(onsets))]),
                               "glover", frame_times)
    return reg[:, 0] / reg[:, 0].max()


photic, motion, attention = blocks("SNA"), blocks("NA"), blocks("A")
name = f"{run}_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz"
F.bold(name, n_vols=n, signals=[
    (photic, (8, -88, 2), 2.0),
    (0.3 * photic + motion + 0.5 * attention, (44, -72, 4), 1.5),
    (0.3 * motion + attention, (20, -60, 56), 1.2),
])
img = nib.load(name)
img = nib.Nifti1Image(np.asarray(img.dataobj, dtype=np.float32), img.affine, img.header)
img.header["pixdim"][4] = tr
img.to_filename(name)
F.confounds(f"{run}_desc-confounds_timeseries.tsv", n_vols=n)
