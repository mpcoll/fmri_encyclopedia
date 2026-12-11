"""Two faces/objects localizer runs, two X/Y runs (X > Y in the right FFA) with independent noise, and a fusiform search space."""
import nibabel as nib
import numpy as np
import fixturelib as F

BOLD = "sub-01_task-{}_run-{}_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz"
real, affine = F.bold_array()


def run(task, r, df, effects, centres, mirror, reverse):
    """Planted responses on a copy of the real run whose noise is mirrored left-right and/or time-reversed,
    so that the four runs do not share noise."""
    name = BOLD.format(task, r)
    F.bold(name, df, effects, centres)
    signal = nib.load(name).get_fdata(dtype=np.float32) - real
    noise = np.roll(real[::-1], -1, axis=0) if mirror else real  # x -> -x on this grid
    noise = noise[..., ::-1] if reverse else noise
    F.image4d(name, noise + signal, affine)


for r, reverse in ((1, False), (2, True)):
    loc = F.blocks(f"sub-01_task-localizer_run-{r}_events.tsv", ["faces", "objects"] if r == 1 else ["objects", "faces"])
    run("localizer", r, loc, {"faces": 2.0, "objects": 2.0}, {"faces": "ffa_r", "objects": (44, -76, -4)}, False, reverse)
    main = F.events(f"sub-01_task-main_run-{r}_events.tsv", ["X", "Y"], n_per_condition=16, seed=r)
    run("main", r, main, {"X": 1.5, "Y": 1.0}, {"X": "ffa_r", "Y": "ffa_r"}, True, reverse)

F.roi("sub-01_space-MNI152NLin2009cAsym_desc-fusiform_mask.nii.gz", (40, -52, -18), radius_mm=20)
