"""Three echoes (TE 13, 31, 49 ms) of the real resting run: S0 * exp(-TE / T2*), with BOLD fluctuations scaling with TE."""
import nibabel as nib
import numpy as np
import fixturelib as F

shape, affine, brain = F.grid()
real, _ = F.bold_array()
mean = real.mean(axis=3, keepdims=True)
delta = np.where(mean > 0, real / np.where(mean > 0, mean, 1) - 1, 0)  # relative fluctuation, taken as BOLD at TE 31 ms

# T2*: about 35 ms in the brain, shorter (15 ms) above the frontal sinus, long outside the brain
t2s = np.where(brain, 35.0, 100.0)
xyz = nib.affines.apply_affine(affine, np.indices(shape).reshape(3, -1).T)
dist = np.linalg.norm(xyz - (0, 40, -20), axis=1).reshape(shape)
t2s -= 20.0 * np.exp(-0.5 * (dist / 12.0) ** 2) * brain
s0 = mean * np.exp(31.0 / t2s)[..., None]  # so that the second echo has the real run's mean
rng = np.random.default_rng(0)
for i, te in enumerate((13.0, 31.0, 49.0), start=1):
    echo = s0 * np.exp(-te / t2s)[..., None] * (1 + (te / 31.0) * delta)
    echo += rng.normal(0, 5.0, echo.shape)  # thermal noise, independent across echoes
    F.image4d(f"sub-01_task-rest_echo-{i}_bold.nii.gz", np.clip(echo, 0, None), affine)
    F.sidecar(f"sub-01_task-rest_echo-{i}_bold.json", EchoTime=te / 1000)
