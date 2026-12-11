"""A resting run in T1w space and fMRIPrep's GM, WM and CSF probability maps."""
import fixturelib as F

F.bold("sub-01_task-rest_run-1_space-T1w_desc-preproc_bold.nii.gz")
for tissue in ["GM", "WM", "CSF"]:
    F.probseg(f"sub-01_label-{tissue}_probseg.nii.gz", tissue)
