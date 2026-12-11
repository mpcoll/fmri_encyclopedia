"""BIDS sidecar of a resting EPI run: phase encoding j- (posterior to anterior), total readout 31.5 ms."""
import fixturelib as F

F.sidecar("sub-01/func/sub-01_task-rest_bold.json", EchoTime=0.03, FlipAngle=77, PhaseEncodingDirection="j-",
          TotalReadoutTime=0.0315, EffectiveEchoSpacing=0.0005)
