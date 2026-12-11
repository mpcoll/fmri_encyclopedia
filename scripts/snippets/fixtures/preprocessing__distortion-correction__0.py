"""A BIDS folder for sub-01: three runs with PEPOLAR field maps (IntendedFor or B0Field*) and one run without."""
import json
from pathlib import Path

root = Path("bids/sub-01")
(root / "func").mkdir(parents=True)
(root / "fmap").mkdir()

def write(path, **meta):
    (root / path).write_text(json.dumps(meta, indent=2))

pe = dict(PhaseEncodingDirection="j-", TotalReadoutTime=0.0475, RepetitionTime=2.0)
write("func/sub-01_task-faces_run-1_bold.json", TaskName="faces", **pe)
write("func/sub-01_task-faces_run-2_bold.json", TaskName="faces", **pe)
write("func/sub-01_task-rest_run-1_bold.json", TaskName="rest", B0FieldSource="pepolar_rest", **pe)
write("func/sub-01_task-localizer_run-1_bold.json", TaskName="localizer", RepetitionTime=2.0)  # metadata lost

faces = [f"bids::sub-01/func/sub-01_task-faces_run-{r}_bold.nii.gz" for r in (1, 2)]
write("fmap/sub-01_acq-faces_dir-AP_epi.json", PhaseEncodingDirection="j-", TotalReadoutTime=0.0475, IntendedFor=faces)
write("fmap/sub-01_acq-faces_dir-PA_epi.json", PhaseEncodingDirection="j", TotalReadoutTime=0.0475, IntendedFor=faces)
write("fmap/sub-01_acq-rest_dir-AP_epi.json", PhaseEncodingDirection="j-", TotalReadoutTime=0.0475, B0FieldIdentifier="pepolar_rest")
write("fmap/sub-01_acq-rest_dir-PA_epi.json", PhaseEncodingDirection="j", TotalReadoutTime=0.0475, B0FieldIdentifier="pepolar_rest")
