"""A 0.5 mm slab through folded cortex: equivolume-style depth, a V1 mask and a gradient-echo z map of deep-layer activity."""
import numpy as np
import fixturelib as F

vox = 0.5
nx, ny, nz = 80, 80, 24
affine = np.diag([vox, vox, vox, 1.0])
affine[:3, 3] = (-10.0, -100.0, 0.0)  # a patch of occipital cortex
x, y, z = np.meshgrid(*(np.arange(n) * vox for n in (nx, ny, nz)), indexing="ij")

# White-matter boundary folded along x; cortex 2.5 mm thick above it; depth 0 at WM, 1 at the pial surface
wm = 3.0 + 1.5 * np.sin(2 * np.pi * x / 20.0)
depth = (z - wm) / 2.5
in_cortex = (depth > 0) & (depth < 1)
F.image4d("sub-01_desc-equivol_depth.nii.gz", np.where(in_cortex, depth, 0), affine)
F.image4d("sub-01_desc-V1_mask.nii.gz", (in_cortex & (y > 5) & (y < 35)).astype(np.uint8), affine)

# Gradient-echo response to activity in deep layers (around depth 0.25): the local response, plus blood
# drained from all deeper layers (rising linearly towards the surface), plus pial veins at the surface.
rng = np.random.default_rng(0)
local = 2.0 * np.exp(-0.5 * ((depth - 0.25) / 0.08) ** 2)
drained = 3.0 * np.clip(depth, 0, 1)
pial = 2.5 * np.exp(-0.5 * ((depth - 1) / 0.1) ** 2)
zmap = (local + drained + pial) * in_cortex + rng.standard_normal((nx, ny, nz))
F.image4d("sub-01_desc-faces_zstat.nii.gz", zmap, affine)
