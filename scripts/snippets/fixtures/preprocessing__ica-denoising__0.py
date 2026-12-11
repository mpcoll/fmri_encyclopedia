"""Faces/houses run: fMRIPrep confounds (real run, with its ICA-AROMA noise components) and an event file."""
import fixturelib as F

prefix = "sub-01_task-faces_run-1"
F.confounds(f"{prefix}_desc-confounds_timeseries.tsv")
F.events(f"{prefix}_events.tsv", ["faces", "houses"], n_per_condition=16)
