"""BIDS physio recording (pulse oximeter, respiratory belt, trigger at 100 Hz, from 10 s before the first volume) and the real resting run."""
import numpy as np
import pandas as pd
import fixturelib as F

fs, start = 100.0, -10.0
F.bold("sub-01_task-rest_bold.nii.gz")
F.sidecar("sub-01_task-rest_bold.json")
t = start + np.arange(int((F.N_VOLS * F.TR - start + 5) * fs)) / fs
rng = np.random.default_rng(0)

# Heart rate around 66 bpm, modulated by breathing (sinus arrhythmia) and drifting slowly
resp_freq = 0.25 + 0.02 * np.sin(2 * np.pi * t / 120)
resp_phase = 2 * np.pi * np.cumsum(resp_freq) / fs
hr = 1.1 + 0.05 * np.sin(resp_phase) + 0.05 * np.sin(2 * np.pi * t / 90)
card_phase = 2 * np.pi * np.cumsum(hr) / fs
# Pulse wave: fast systolic upstroke, then a slow diastolic decay with a small dicrotic wave
cyc = np.mod(card_phase, 2 * np.pi) / (2 * np.pi)
floor = np.exp(-0.85 / 0.35)
pulse = np.where(cyc < 0.15, floor + (1 - floor) * np.sin(np.pi / 2 * cyc / 0.15) ** 2, np.exp(-(cyc - 0.15) / 0.35))
pulse += 0.12 * np.exp(-0.5 * ((cyc - 0.45) / 0.05) ** 2)
smooth_noise = np.convolve(rng.normal(0, 1, t.size), np.hanning(15) / np.hanning(15).sum(), mode="same")
cardiac = 2000 + 800 * pulse + 10 * smooth_noise
depth = 1 + 0.25 * np.sin(2 * np.pi * t / 47)  # breath depth varies
respiratory = 1500 + 400 * depth * np.sin(resp_phase) + rng.normal(0, 10, t.size)
trigger = np.zeros(t.size, int)
trigger[np.searchsorted(t, np.arange(F.N_VOLS) * F.TR)] = 1

pd.DataFrame({"cardiac": cardiac.round(1), "respiratory": respiratory.round(1), "trigger": trigger}).to_csv(
    "sub-01_task-rest_physio.tsv.gz", sep="\t", header=False, index=False, compression="gzip")
F.sidecar("sub-01_task-rest_physio.json", SamplingFrequency=fs, StartTime=start, Columns=["cardiac", "respiratory", "trigger"],
          cardiac={"Units": "a.u."}, respiratory={"Units": "a.u."})
