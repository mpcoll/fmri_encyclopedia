"""Faces/houses events and fMRIPrep confounds for a 150-volume run (TR 2 s)."""
import fixturelib as F

run = "sub-01_task-faces_run-1_"
F.events(run + "events.tsv", ["faces", "houses"], n_per_condition=20, n_vols=150)
F.confounds(run + "desc-confounds_timeseries.tsv", n_vols=150)
