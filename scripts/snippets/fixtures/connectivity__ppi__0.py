"""One event-related run (threat and safe cues) in which an amygdala seed drives a vmPFC target more during threat.

The run is the real run extended to 240 volumes, with 22 cues of each kind (2 s, about 10 s apart). Planted on a
0.1 s grid, then convolved with the Glover HRF: the left amygdala seed responds to every cue with an amplitude
that varies from trial to trial, plus slow intrinsic fluctuations; the ventromedial prefrontal target responds
to the cues (threat more than safe) and receives the seed's activity, much more strongly during threat cues.
"""
import numpy as np
from nilearn.glm.first_level.hemodynamic_models import glover_hrf
import fixturelib as F

run, n = "sub-01_task-cues_run-1", 240
seed_xyz, target_xyz = (-24, -4, -20), (4, 32, -8)
events = F.events(f"{run}_events.tsv", ["threat", "safe"], n_per_condition=22, duration=2.0, n_vols=n)

rng = np.random.default_rng(7)
dt = 0.1
nf = int(n * F.TR / dt)
box = {c: np.zeros(nf) for c in ("threat", "safe")}
seed_n = np.zeros(nf)
for ev in events.itertuples():
    i0, i1 = int(ev.onset / dt), int((ev.onset + ev.duration) / dt)
    box[ev.trial_type][i0:i1] = 1
    seed_n[i0:i1] += 1 + rng.normal(0, 1)               # trial-to-trial variation of the seed's response
fluct = np.zeros(nf)
for i in range(1, nf):
    fluct[i] = fluct[i - 1] * np.exp(-dt / 1.0) + rng.normal(0, 0.3)
seed_n += fluct
target_n = 0.6 * box["threat"] + 0.3 * box["safe"] + (0.05 + 0.8 * box["threat"]) * seed_n
h = glover_hrf(dt, oversampling=1, time_length=32)


def bold_signal(x):
    s = np.convolve(x, h)[:nf][:: int(F.TR / dt)]
    return (s - s.mean()) / s.std()


F.bold(f"{run}_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz", n_vols=n,
       signals=[(bold_signal(seed_n), seed_xyz, 1.5), (bold_signal(target_n), target_xyz, 1.5)])
F.mask(f"{run}_space-MNI152NLin2009cAsym_desc-brain_mask.nii.gz")
F.confounds(f"{run}_desc-confounds_timeseries.tsv", n_vols=n)
