"""Faces/houses run: bold sidecar with interleaved slice times, events, bold with planted FFA/PPA responses."""
import fixturelib as F

prefix = "sub-01_task-faces_run-1"
F.sidecar(f"{prefix}_bold.json")
ev = F.events(f"{prefix}_events.tsv", ["faces", "houses"], n_per_condition=16)
F.bold(f"{prefix}_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz", ev,
       effects={"faces": 2.0, "houses": 2.0}, centres={"faces": "ffa_r", "houses": "ppa_r"})
