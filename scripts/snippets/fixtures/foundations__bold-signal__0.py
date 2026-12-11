"""Finger-tapping block run (16 s on / 16 s off): the real run with a 2% response in left M1 at (-38, -22, 56)."""
import fixturelib as F

df = F.blocks("sub-01_task-motor_events.tsv", ["finger_tapping"])
F.bold("sub-01_task-motor_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz", df, {"finger_tapping": 2.0},
       {"finger_tapping": "m1_l"})
