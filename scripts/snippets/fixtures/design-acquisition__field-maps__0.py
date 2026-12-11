"""Siemens dual-echo field map (phasediff + magnitude1, dTE 2.46 ms) with off-resonance near the sinuses, and the BOLD sidecar."""
import json
import numpy as np
import nibabel as nib
import fixturelib as F

shape, affine, brain = F.grid()
ijk = np.indices(shape).reshape(3, -1).T
xyz = nib.affines.apply_affine(affine, ijk).reshape(shape + (3,))

def lobe(centre, width_mm):
    return np.exp(-0.5 * np.sum((xyz - centre) ** 2, axis=-1) / width_mm**2)

# Field offset (Hz): a smooth shim residual, strong lobes above the frontal sinus and the ear canals, and a
# global offset of 150 Hz (arbitrary in a phase map), so the measured phase wraps where the lobes add up.
fmap = 150 + 0.4 * xyz[..., 1] - 110 * lobe((0, 40, -24), 12) + 70 * lobe((-46, -20, -28), 9) + 70 * lobe((46, -20, -28), 9)
te1, te2 = 0.00492, 0.00738
wrapped = np.angle(np.exp(2j * np.pi * fmap * (te2 - te1)))
rng = np.random.default_rng(0)
mag = np.asarray(nib.load(F.real_run()["bold"]).dataobj[..., 0], float) * brain + rng.rayleigh(20, shape)
noise_phase = rng.normal(0, 0.05, shape) * brain + rng.uniform(-np.pi, np.pi, shape) * ~brain
phasediff = np.round(np.angle(np.exp(1j * (wrapped + noise_phase))) / np.pi * 4096)

nib.Nifti1Image(phasediff.astype(np.int16), affine).to_filename("sub-01_phasediff.nii.gz")
nib.Nifti1Image(mag.astype(np.float32), affine).to_filename("sub-01_magnitude1.nii.gz")
F.sidecar("sub-01_phasediff.json", EchoTime1=te1, EchoTime2=te2, IntendedFor=["func/sub-01_task-faces_run-1_bold.nii.gz"])
F.sidecar("sub-01_task-faces_run-1_bold.json", EchoTime=0.03, PhaseEncodingDirection="j-", TotalReadoutTime=0.0298)
