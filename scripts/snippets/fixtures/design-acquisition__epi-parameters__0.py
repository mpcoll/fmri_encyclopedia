"""A real BOLD run (TR 2 s) with a dcm2niix-style sidecar: TE 30 ms, Ernst flip angle, PE j-, readout and slice timing."""
import fixturelib as F

F.bold("sub-01_task-faces_run-1_bold.nii.gz")
F.sidecar("sub-01_task-faces_run-1_bold.json", EchoTime=0.03, FlipAngle=77, PhaseEncodingDirection="j-",
          TotalReadoutTime=0.0298, EffectiveEchoSpacing=0.00047)
