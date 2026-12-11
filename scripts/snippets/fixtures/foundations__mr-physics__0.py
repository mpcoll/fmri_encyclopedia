"""The real resting run (4 mm, TR 2 s) as sub-01/func/sub-01_task-rest_bold.nii.gz, with a 3 T sidecar (TE 30 ms, flip 77 deg)."""
import fixturelib as F

F.bold("sub-01/func/sub-01_task-rest_bold.nii.gz")
F.sidecar("sub-01/func/sub-01_task-rest_bold.json", EchoTime=0.03, FlipAngle=77, PhaseEncodingDirection="j-")
