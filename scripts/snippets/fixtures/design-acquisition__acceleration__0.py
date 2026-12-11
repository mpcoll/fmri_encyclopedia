"""Sidecar of a multiband 4, in-plane 2 (GRAPPA) BOLD run: 72 interleaved slices in 18 groups, TR 0.8 s."""
import numpy as np
import fixturelib as F

n_slices, mb, tr = 72, 4, 0.8
n_groups = n_slices // mb
order = list(range(0, n_groups, 2)) + list(range(1, n_groups, 2))  # interleaved excitation of the groups
group_time = np.empty(n_groups)
group_time[order] = np.arange(n_groups) * tr / n_groups
slice_timing = np.tile(group_time, mb)  # slice s is excited with s + 18, s + 36, s + 54
F.sidecar("sub-01_task-faces_run-1_bold.json", RepetitionTime=tr, SliceTiming=[round(float(t), 4) for t in slice_timing],
          MultibandAccelerationFactor=mb, ParallelReductionFactorInPlane=2, EchoTime=0.03, FlipAngle=52)
