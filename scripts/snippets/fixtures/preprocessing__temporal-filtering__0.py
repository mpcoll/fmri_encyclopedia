"""A 150-volume faces/houses block design (20-s blocks, 10-s rest: 60-s cycle per condition) and resting confounds."""
import fixturelib as F

F.blocks("sub-01_task-faces_run-1_events.tsv", ["faces", "houses"], block_s=20.0, rest_s=10.0, n_vols=150)
F.confounds("sub-01_task-rest_run-1_desc-confounds_timeseries.tsv")
