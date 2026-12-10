"""Stage 1 of the real whole-brain group data: cleaned cortical time series for every participant of ds000228.

For each participant, downloads the fMRIPrep 21.0.2 derivatives (OpenNeuro preprocessing team, PDDL): the
preprocessed BOLD run sampled on the fsaverage5 surface, the MELODIC mixing matrix, the list of ICA-AROMA noise
components and the confounds table. Cleans every vertex with non-aggressive ICA-AROMA (all components fitted
jointly, only the noise components' share removed), then regresses out the white-matter and CSF signals and the
cosine drift terms. Keeps volumes 11-168 (the film; the first 10 volumes are rest and studio logos, Richardson et
al., 2018), averages the fsaverage5 vertices onto their nearest fsaverage4 vertex (fsaverage meshes are nested, so
each fsaverage4 vertex is also an fsaverage5 vertex) and z-scores each series.

Usage: python scripts/extract_group_surface.py <work folder> [n_workers]
Writes <work folder>/<participant>.npz with `ts`: float16, 5124 vertices (left then right) x 158 volumes.
"""
import os, subprocess, sys
from multiprocessing import Pool
import numpy as np, pandas as pd

WORK = sys.argv[1]
NW = int(sys.argv[2]) if len(sys.argv) > 2 else 8
BASE = "https://openneuro-derivatives.s3.amazonaws.com/fmriprep/ds000228-fmriprep"
N4, N5 = 2562, 10242
FIRST = 10  # volumes before the film


def nearest_fs4():
    """For each hemisphere, the fsaverage4 vertex closest (on the sphere) to every fsaverage5 vertex."""
    from nilearn import datasets, surface
    from scipy.spatial import cKDTree
    f5 = datasets.fetch_surf_fsaverage("fsaverage5")
    out = {}
    for h, name in (("L", "left"), ("R", "right")):
        s = surface.load_surf_mesh(f5[f"sphere_{name}"]).coordinates
        out[h] = cKDTree(s[:N4]).query(s)[1]
    return out


def fetch(url, dest):
    subprocess.run(["curl", "-sf", "--retry", "4", "-o", dest, url], check=True)


def one(args):
    sub, near = args
    out = f"{WORK}/{sub}.npz"
    if os.path.exists(out):
        return sub, "done"
    import nibabel as nib
    pre = f"{BASE}/{sub}/func/{sub}_task-pixar_"
    files = {h: f"{WORK}/{sub}_{h}.func.gii" for h in "LR"}
    mixf, noisef, conff = f"{WORK}/{sub}_mix.tsv", f"{WORK}/{sub}_noise.csv", f"{WORK}/{sub}_conf.tsv"
    tmp = list(files.values()) + [mixf, noisef, conff]
    try:
        for h in "LR":
            fetch(pre + f"hemi-{h}_space-fsaverage5_bold.func.gii", files[h])
        fetch(pre + "desc-MELODIC_mixing.tsv", mixf)
        fetch(pre + "AROMAnoiseICs.csv", noisef)
        fetch(pre + "desc-confounds_timeseries.tsv", conff)
        y = np.vstack([np.column_stack([d.data for d in nib.load(files[h]).darrays]) for h in "LR"]).T  # volumes x vertices
        y = y.astype(np.float64)
        mix = np.loadtxt(mixf)
        txt = open(noisef).read().strip()
        noise = [int(v) - 1 for v in txt.split(",")] if txt else []
        X = np.column_stack([np.ones(len(mix)), mix])
        beta = np.linalg.lstsq(X, y, rcond=None)[0]
        if noise:
            y = y - mix[:, noise] @ beta[1:][noise]
        conf = pd.read_csv(conff, sep="\t")
        cols = ["white_matter", "csf"] + [c for c in conf.columns if c.startswith("cosine")]
        C = np.column_stack([np.ones(len(conf)), conf[cols].fillna(0).to_numpy()])[FIRST:]
        y = y[FIRST:]
        y = y - C @ np.linalg.lstsq(C, y, rcond=None)[0]
        # Average onto fsaverage4.
        ts = np.zeros((2 * N4, y.shape[0]))
        for k, h in enumerate("LR"):
            yh = y[:, k * N5:(k + 1) * N5]
            cnt = np.bincount(near[h], minlength=N4)
            for t in range(y.shape[0]):
                ts[k * N4:(k + 1) * N4, t] = np.bincount(near[h], weights=yh[t], minlength=N4) / np.maximum(cnt, 1)
        sd = ts.std(1, keepdims=True)
        ts = (ts - ts.mean(1, keepdims=True)) / np.where(sd > 0, sd, 1)
        np.savez_compressed(out, ts=ts.astype(np.float16), sd=sd[:, 0].astype(np.float32), n_noise=len(noise), n_comp=mix.shape[1])
        return sub, f"ok {ts.shape} noise {len(noise)}/{mix.shape[1]}"
    except Exception as e:  # keep going; report at the end
        return sub, f"FAILED {e}"
    finally:
        for f in tmp:
            if os.path.exists(f):
                os.remove(f)


if __name__ == "__main__":
    os.makedirs(WORK, exist_ok=True)
    near = nearest_fs4()
    subs = [f"sub-pixar{i:03d}" for i in range(1, 156)]
    with Pool(NW) as pool:
        for sub, msg in pool.imap_unordered(one, [(s, near) for s in subs]):
            print(sub, msg, flush=True)
