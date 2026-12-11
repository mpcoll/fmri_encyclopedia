"""fMRIPrep T1w-space outputs: a preprocessed bold run, the preprocessed T1w and its grey-matter probability map."""
import fixturelib as F

F.bold("sub-01_task-faces_run-1_space-T1w_desc-preproc_bold.nii.gz")
F.t1w("sub-01_desc-preproc_T1w.nii.gz")
F.probseg("sub-01_label-GM_probseg.nii.gz", "GM")
