"""Stage 1 of the real-group data: region time series for every participant of OpenNeuro ds000228.

For each participant, downloads the fMRIPrep 21.0.2 derivatives (OpenNeuro preprocessing team, PDDL): the
preprocessed BOLD run sampled on the fsaverage5 surface (15 MB, against 200 MB for the MNI volume), the MELODIC
mixing matrix and the list of ICA-AROMA noise components. Extracts the mean signal of the surface vertices within
8 mm of 40 regions of the Seitzman et al. (2020) atlas (8 in each of 5 networks, spread out by farthest-point
sampling among cortical regions that lie on the fsaverage5 mid-thickness surface), computes the non-aggressive
ICA-AROMA cleaned version of those series, and saves them.

Usage: python scripts/extract_group_rois.py <work folder> [n_workers]
Writes <work folder>/rois.json (the regions and their vertices) and <work folder>/<participant>.npz.
"""
import json, os, subprocess, sys
from multiprocessing import Pool
import numpy as np, pandas as pd

WORK = sys.argv[1]
NW = int(sys.argv[2]) if len(sys.argv) > 2 else 8
BASE = "https://openneuro-derivatives.s3.amazonaws.com/fmriprep/ds000228-fmriprep"
NETS = ["DefaultMode", "DorsalAttention", "FrontoParietal", "SomatomotorDorsal", "Visual"]
PER_NET = 8
RADIUS = 8.0  # mm, around the region centre, on the mid-thickness surface


def midthickness():
    from nilearn import datasets, surface
    fs = datasets.fetch_surf_fsaverage("fsaverage5")
    out = {}
    for h, name in (("L", "left"), ("R", "right")):
        pial = surface.load_surf_mesh(fs[f"pial_{name}"]).coordinates
        white = surface.load_surf_mesh(fs[f"white_{name}"]).coordinates
        out[h] = (pial + white) / 2
    return out


def choose_rois():
    import nilearn
    path = os.path.join(os.path.dirname(nilearn.__file__), "datasets", "data")
    info = pd.read_csv(f"{path}/seitzman_2018_ROIs_300inVol_MNI_allInfo.txt", sep=r"\s+")
    info["anat"] = np.loadtxt(f"{path}/seitzman_2018_ROIs_anatomicalLabels.txt", skiprows=1).astype(int)
    mid = midthickness()
    rois = []
    for net in NETS:
        cand = []
        for _, r in info[(info.netName == net) & (info.anat <= 2)].iterrows():
            c = np.array([r.x, r.y, r.z])
            h = "L" if c[0] < 0 else "R"
            d = np.linalg.norm(mid[h] - c, axis=1)
            verts = np.flatnonzero(d < RADIUS)
            if d.min() < 4 and len(verts) >= 4:
                cand.append((c, h, verts))
        xyz = np.array([c for c, _, _ in cand])
        # Farthest-point sampling, starting from the region closest to the network's centroid.
        chosen = [int(np.argmin(np.linalg.norm(xyz - xyz.mean(0), axis=1)))]
        while len(chosen) < PER_NET:
            d = np.min(np.linalg.norm(xyz[:, None] - xyz[chosen][None], axis=2), axis=1)
            chosen.append(int(np.argmax(d)))
        for k in sorted(chosen):
            c, h, v = cand[k]
            rois.append({"net": net, "x": float(c[0]), "y": float(c[1]), "z": float(c[2]), "hemi": h, "vertices": v.tolist()})
    return rois


def fetch(url, dest):
    subprocess.run(["curl", "-sf", "--retry", "4", "-o", dest, url], check=True)


def one(sub):
    out = f"{WORK}/{sub}.npz"
    if os.path.exists(out):
        if "mix" in np.load(out).files:
            return sub, "done"
        return add_mixing(sub, out)
    import nibabel as nib
    rois = json.load(open(f"{WORK}/rois.json"))
    pre = f"{BASE}/{sub}/func/{sub}_task-pixar_"
    files = {h: f"{WORK}/{sub}_{h}.func.gii" for h in "LR"}
    tmp = list(files.values()) + [f"{WORK}/{sub}_mix.tsv", f"{WORK}/{sub}_noise.csv"]
    try:
        for h in "LR":
            fetch(pre + f"hemi-{h}_space-fsaverage5_bold.func.gii", files[h])
        fetch(pre + "desc-MELODIC_mixing.tsv", tmp[2])
        fetch(pre + "AROMAnoiseICs.csv", tmp[3])
        data = {h: np.column_stack([d.data for d in nib.load(files[h]).darrays]) for h in "LR"}  # vertices x volumes
        ts = np.column_stack([data[r["hemi"]][r["vertices"]].mean(0) for r in rois])  # volumes x regions
        mix = np.loadtxt(tmp[2])
        txt = open(tmp[3]).read().strip()
        noise = [int(v) - 1 for v in txt.split(",")] if txt else []
        # Non-aggressive AROMA: fit all components jointly, subtract only the noise components' share.
        X = np.column_stack([np.ones(len(mix)), mix])
        beta = np.linalg.lstsq(X, ts, rcond=None)[0]
        aroma = ts - mix[:, noise] @ beta[1:][noise] if noise else ts.copy()
        np.savez_compressed(out, ts=ts.astype(np.float32), aroma=aroma.astype(np.float32), n_noise=len(noise), n_comp=mix.shape[1],
                            mix=mix.astype(np.float32), noise=np.array(noise, int))
        return sub, f"ok {ts.shape} noise {len(noise)}/{mix.shape[1]}"
    except Exception as e:  # keep going; report at the end
        return sub, f"FAILED {e}"
    finally:
        for f in tmp:
            if os.path.exists(f):
                os.remove(f)


def add_mixing(sub, out):
    """Adds the MELODIC mixing matrix and noise list to a file written by an earlier version of this script."""
    pre = f"{BASE}/{sub}/func/{sub}_task-pixar_"
    try:
        fetch(pre + "desc-MELODIC_mixing.tsv", f"{WORK}/{sub}_mix.tsv")
        fetch(pre + "AROMAnoiseICs.csv", f"{WORK}/{sub}_noise.csv")
        mix = np.loadtxt(f"{WORK}/{sub}_mix.tsv")
        txt = open(f"{WORK}/{sub}_noise.csv").read().strip()
        noise = [int(v) - 1 for v in txt.split(",")] if txt else []
        z = dict(np.load(out))
        np.savez_compressed(out, **z, mix=mix.astype(np.float32), noise=np.array(noise, int))
        return sub, "added mixing"
    except Exception as e:
        return sub, f"FAILED {e}"
    finally:
        for f in (f"{WORK}/{sub}_mix.tsv", f"{WORK}/{sub}_noise.csv"):
            if os.path.exists(f):
                os.remove(f)


if __name__ == "__main__":
    os.makedirs(WORK, exist_ok=True)
    if not os.path.exists(f"{WORK}/rois.json"):
        json.dump(choose_rois(), open(f"{WORK}/rois.json", "w"))
    subs = [f"sub-pixar{i:03d}" for i in range(1, 156)]
    with Pool(NW) as pool:
        for sub, msg in pool.imap_unordered(one, subs):
            print(sub, msg, flush=True)
