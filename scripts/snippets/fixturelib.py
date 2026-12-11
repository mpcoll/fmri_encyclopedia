"""Helpers that create the input files a code snippet expects, in the current folder.

Each snippet that reads files has a setup script in fixtures/<snippet id>.py that calls these helpers with the
file names the snippet uses. The images are built from one real resting-state run of ds000228 (Richardson et
al. 2018), preprocessed with fMRIPrep: Nilearn's development_fmri copy of participant pixar123 (4 mm MNI, 168
volumes, TR 2 s), with that run's full fMRIPrep confounds table and brain mask from the OpenNeuro derivatives.
Task data are that real run with responses of known size added in chosen regions ("real noise, known effect").

Downloads are cached in $FMRI_SNIPPET_CACHE (default ~/.cache/fmri-snippets) and Nilearn's data folder.
"""

from __future__ import annotations

import json
import os
import shutil
import urllib.request
from functools import lru_cache
from pathlib import Path

import nibabel as nib
import numpy as np
import pandas as pd

CACHE = Path(os.environ.get("FMRI_SNIPPET_CACHE", Path.home() / ".cache" / "fmri-snippets"))
TR = 2.0
N_VOLS = 168
SUB = "sub-pixar123"
S3 = f"https://openneuro-derivatives.s3.amazonaws.com/fmriprep/ds000228-fmriprep/{SUB}/func/{SUB}_task-pixar_"

# Default centres (MNI mm) for planted responses, used in order when a condition has no centre of its own.
CENTRES = {
    "ffa_r": (40, -52, -18),
    "ffa_l": (-40, -52, -18),
    "ppa_r": (28, -44, -10),
    "v1": (0, -88, 4),
    "m1_l": (-38, -22, 56),
    "amygdala_r": (22, -4, -18),
    "vmpfc": (0, 44, -10),
    "striatum_l": (-14, 10, -4),
    "pcc": (0, -54, 26),
    "dlpfc_l": (-42, 30, 28),
}
DEFAULT_ORDER = ["ffa_r", "ppa_r", "v1", "m1_l", "amygdala_r", "vmpfc", "striatum_l", "dlpfc_l"]


# ---------------------------------------------------------------------------------------------------------
# Real data
# ---------------------------------------------------------------------------------------------------------


def _download(url: str, dest: Path) -> Path:
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(dest.suffix + ".part")
        with urllib.request.urlopen(url, timeout=120) as r, open(tmp, "wb") as f:
            shutil.copyfileobj(r, f)
        tmp.rename(dest)
    return dest


@lru_cache(maxsize=None)
def real_run() -> dict:
    """Paths to the real run: 4 mm bold, brain mask on the same grid, full fMRIPrep confounds (tsv + json)."""
    from nilearn import datasets, image

    dev = datasets.fetch_development_fmri(n_subjects=1, reduce_confounds=False, verbose=0)
    bold_path = Path(dev.func[0])
    assert SUB in bold_path.name, bold_path
    conf = _download(S3 + "desc-confounds_timeseries.tsv", CACHE / f"{SUB}_desc-confounds_timeseries.tsv")
    conf_json = _download(S3 + "desc-confounds_timeseries.json", CACHE / f"{SUB}_desc-confounds_timeseries.json")
    mask_path = CACHE / f"{SUB}_res-4_desc-signal_mask.nii.gz"
    if not mask_path.exists():
        # fMRIPrep's brain mask on the 4 mm grid, minus edge voxels without usable signal (resampling leaves
        # some with a mean at or below zero, or constant over time).
        hires = _download(S3 + "space-MNI152NLin2009cAsym_res-2_desc-brain_mask.nii.gz", CACHE / f"{SUB}_res-2_mask.nii.gz")
        ref = image.index_img(str(bold_path), 0)
        m = image.resample_to_img(str(hires), ref, interpolation="nearest", force_resample=True, copy_header=True)
        data = np.asarray(nib.load(bold_path).dataobj, dtype=np.float32)
        keep = (m.get_fdata() > 0.5) & (data.mean(axis=3) > 50) & (data.std(axis=3) > 1e-3)
        tmp = mask_path.with_name(f"tmp-{os.getpid()}-{mask_path.name}")
        nib.Nifti1Image(keep.astype(np.uint8), ref.affine).to_filename(tmp)
        tmp.replace(mask_path)
    return {"bold": bold_path, "mask": mask_path, "confounds": conf, "confounds_json": conf_json}


@lru_cache(maxsize=None)
def bold_array() -> tuple[np.ndarray, np.ndarray]:
    """The real run's data array (float32) and affine."""
    img = nib.load(real_run()["bold"])
    return np.asarray(img.dataobj, dtype=np.float32), img.affine


def grid() -> tuple[tuple[int, int, int], np.ndarray, np.ndarray]:
    """(shape, affine, boolean brain mask) of the 4 mm grid every helper uses."""
    data, affine = bold_array()
    m = nib.load(real_run()["mask"]).get_fdata() > 0
    return data.shape[:3], affine, m


def mm_to_vox(xyz, affine=None) -> np.ndarray:
    affine = grid()[1] if affine is None else affine
    return np.linalg.solve(affine, np.r_[np.asarray(xyz, float), 1.0])[:3]


def sphere(center_mm, radius_mm=8.0) -> np.ndarray:
    """Boolean array on the grid: voxels within radius_mm of center_mm, (x, y, z) or a CENTRES name (inside the brain)."""
    center_mm = CENTRES.get(center_mm, center_mm) if isinstance(center_mm, str) else center_mm
    shape, affine, brain = grid()
    ijk = np.indices(shape).reshape(3, -1).T
    xyz = nib.affines.apply_affine(affine, ijk)
    inside = np.linalg.norm(xyz - np.asarray(center_mm, float), axis=1) <= radius_mm
    return inside.reshape(shape) & brain


def _out(name) -> Path:
    p = Path(name)
    p.parent.mkdir(parents=True, exist_ok=True)
    return p


# ---------------------------------------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------------------------------------


def events(name, conditions, n_per_condition=16, duration=1.0, n_vols=N_VOLS, tr=TR, seed=0, columns=None, isi=None):
    """Random event-related design: onset, duration, trial_type, plus extra columns.

    columns: {name: array of length n_trials, or callable(rng, n_trials) -> array}. Returns the DataFrame.
    """
    rng = np.random.default_rng(seed)
    conds = list(conditions)
    n = n_per_condition * len(conds)
    span = n_vols * tr - 20.0
    gap = isi if isi is not None else span / n
    onsets = 6.0 + np.arange(n) * gap + rng.uniform(0, max(gap - duration - 0.5, 0), n) * (isi is None)
    trial_type = np.array(conds * n_per_condition)
    rng.shuffle(trial_type)
    df = pd.DataFrame({"onset": np.round(onsets, 2), "duration": duration, "trial_type": trial_type})
    for col, val in (columns or {}).items():
        df[col] = val(rng, n) if callable(val) else val
    df.to_csv(_out(name), sep="\t", index=False)
    return df


def blocks(name, conditions, block_s=16.0, rest_s=16.0, n_vols=N_VOLS, tr=TR):
    """Block design cycling through the conditions with rest between blocks. Returns the DataFrame."""
    rows, t, i = [], 10.0, 0
    while t + block_s < n_vols * tr - 10:
        rows.append({"onset": t, "duration": block_s, "trial_type": conditions[i % len(conditions)]})
        t += block_s + rest_s
        i += 1
    df = pd.DataFrame(rows)
    df.to_csv(_out(name), sep="\t", index=False)
    return df


def regressor(df, condition=None, n_vols=N_VOLS, tr=TR, modulation=None) -> np.ndarray:
    """Predicted BOLD (Glover HRF) for the rows of df with trial_type == condition (all rows if None)."""
    from nilearn.glm.first_level import compute_regressor

    d = df if condition is None else df[df.trial_type == condition]
    amp = np.ones(len(d)) if modulation is None else np.asarray(modulation, float)
    frame_times = np.arange(n_vols) * tr
    reg, _ = compute_regressor(np.vstack([d.onset, d.duration, amp]), "glover", frame_times)
    return reg[:, 0]


def bold(name, df=None, effects=None, centres=None, n_vols=None, radius_mm=10.0, signals=None, seed=0):
    """A 4D image: the real run, optionally with planted responses.

    effects: {condition: percent signal change at the peak of the response} for conditions in df.
    centres: {condition: (x, y, z) mm or a name from CENTRES}; defaults go through DEFAULT_ORDER.
    signals: list of (time course of length n_vols, centre, percent) for arbitrary added signals.
    n_vols: keep the first n_vols volumes (or repeat the run if longer).
    """
    data, affine = bold_array()
    data = data.copy()
    if n_vols is not None and n_vols != data.shape[3]:
        reps = int(np.ceil(n_vols / data.shape[3]))
        data = np.concatenate([data] * reps, axis=3)[..., :n_vols]
    nt = data.shape[3]
    mean = data.mean(axis=3)
    added = []
    for k, (cond, pct) in enumerate((effects or {}).items()):
        c = (centres or {}).get(cond, DEFAULT_ORDER[k % len(DEFAULT_ORDER)])
        reg = regressor(df, cond, n_vols=nt)
        added.append((reg / max(reg.max(), 1e-9), c, pct))
    added += list(signals or [])
    for tc, c, pct in added:
        c = CENTRES.get(c, c) if isinstance(c, str) else c
        _, aff, brain = grid()
        shape = data.shape[:3]
        ijk = np.indices(shape).reshape(3, -1).T
        dist = np.linalg.norm(nib.affines.apply_affine(aff, ijk) - np.asarray(c, float), axis=1).reshape(shape)
        w = np.exp(-0.5 * (dist / (radius_mm / 2)) ** 2) * brain
        data += (pct / 100.0) * (mean * w)[..., None] * np.asarray(tc, np.float32)[None, None, None, :]
    img = nib.Nifti1Image(data.astype(np.float32), affine)
    img.header.set_xyzt_units("mm", "sec")
    img.header["pixdim"][4] = TR
    img.to_filename(_out(name))
    return name


def mask(name):
    """The real run's brain mask (4 mm grid)."""
    shutil.copy(real_run()["mask"], _out(name))
    return name


def confounds(name, n_vols=None):
    """The real run's full fMRIPrep confounds table, with its json sidecar next to it."""
    df = pd.read_csv(real_run()["confounds"], sep="\t")
    if n_vols is not None:
        reps = int(np.ceil(n_vols / len(df)))
        df = pd.concat([df] * reps, ignore_index=True).iloc[:n_vols]
    df.to_csv(_out(name), sep="\t", index=False, na_rep="n/a")
    shutil.copy(real_run()["confounds_json"], Path(str(name).replace(".tsv", ".json")))
    return df


def sidecar(name, **fields):
    """A BIDS json sidecar. Defaults: RepetitionTime 2.0 and, for bold files, slice timing for the run's slices."""
    meta = {"RepetitionTime": TR}
    if "bold" in str(name):
        nz = grid()[0][2]
        order = list(range(0, nz, 2)) + list(range(1, nz, 2))
        st = np.empty(nz)
        st[order] = np.arange(nz) * TR / nz
        meta["SliceTiming"] = [round(float(x), 4) for x in st]
        meta["TaskName"] = str(name).split("task-")[1].split("_")[0] if "task-" in str(name) else "rest"
    meta.update(fields)
    _out(name).write_text(json.dumps(meta, indent=2))
    return meta


def stat_map(name, blobs=((40, -52, -18, 5.0), (-40, -52, -18, 4.0)), smooth_mm=8.0, noise=1.0, seed=0, affine=None, shape=None):
    """A 3D statistic map: smooth noise (unit SD inside the brain) plus Gaussian blobs (x, y, z, peak)."""
    from scipy.ndimage import gaussian_filter

    gshape, gaff, brain = grid()
    shape = shape or gshape
    affine = gaff if affine is None else affine
    rng = np.random.default_rng(seed)
    vox = abs(affine[0, 0])
    z = gaussian_filter(rng.standard_normal(shape), smooth_mm / vox / 2.355)
    z = noise * z / z.std()
    ijk = np.indices(shape).reshape(3, -1).T
    xyz = nib.affines.apply_affine(affine, ijk)
    for x, y, zc, peak in blobs:
        d = np.linalg.norm(xyz - np.array([x, y, zc], float), axis=1).reshape(shape)
        z += peak * np.exp(-0.5 * (d / 6.0) ** 2)
    if shape == gshape:
        z *= brain
    nib.Nifti1Image(z.astype(np.float32), affine).to_filename(_out(name))
    return name


def atlas(name, n_regions, regions_tsv=None, names=None, seed=0):
    """A deterministic parcellation of the brain mask into n_regions compact parcels (labels 1..n, 0 outside).

    regions_tsv: also write a table with columns index and name (names default to region01, region02, ...).
    """
    from sklearn.cluster import KMeans

    shape, affine, brain = grid()
    ijk = np.argwhere(brain)
    km = KMeans(n_regions, n_init=4, random_state=seed).fit(ijk)
    lab = np.zeros(shape, np.int16)
    order = np.argsort(km.cluster_centers_[:, 0] * 1e4 + km.cluster_centers_[:, 1])
    rank = np.empty(n_regions, int)
    rank[order] = np.arange(1, n_regions + 1)
    lab[tuple(ijk.T)] = rank[km.labels_]
    nib.Nifti1Image(lab, affine).to_filename(_out(name))
    names = names or [f"region{i:02d}" for i in range(1, n_regions + 1)]
    if regions_tsv:
        pd.DataFrame({"index": np.arange(1, n_regions + 1), "name": names}).to_csv(_out(regions_tsv), sep="\t", index=False)
    return name


def roi(name, center_mm, radius_mm=10.0):
    """A binary sphere mask (uint8) on the grid."""
    _, affine, _ = grid()
    nib.Nifti1Image(sphere(center_mm, radius_mm).astype(np.uint8), affine).to_filename(_out(name))
    return name


def image4d(name, data, affine=None):
    """Save an arbitrary array on the grid (3D or 4D)."""
    affine = grid()[1] if affine is None else affine
    nib.Nifti1Image(np.asarray(data, np.float32), affine).to_filename(_out(name))
    return name


def t1w(name):
    """The MNI152 T1 template at 2 mm, standing in for a preprocessed T1w image."""
    from nilearn.datasets import load_mni152_template

    load_mni152_template(resolution=2).to_filename(_out(name))
    return name


def probseg(name, tissue="GM"):
    """MNI152 tissue probability map (GM, WM or CSF-like complement) at 2 mm."""
    from nilearn.datasets import load_mni152_gm_template, load_mni152_wm_template

    if tissue == "GM":
        img = load_mni152_gm_template(resolution=2)
    elif tissue == "WM":
        img = load_mni152_wm_template(resolution=2)
    else:
        g, w = load_mni152_gm_template(resolution=2), load_mni152_wm_template(resolution=2)
        img = nib.Nifti1Image(np.clip(1 - g.get_fdata() - w.get_fdata(), 0, 1) * (g.get_fdata() + w.get_fdata() > 0.05), g.affine)
    img.to_filename(_out(name))
    return name


def table(name, df):
    """Write a DataFrame as tsv (by extension) or csv."""
    p = _out(name)
    df.to_csv(p, sep="\t" if p.suffix == ".tsv" else ",", index=False)
    return df


def trial_patterns(name, labels, centre="ffa_r", radius_mm=12.0, strength=0.8, seed=0):
    """4D image with one volume per trial (e.g. single-trial betas): noise plus a label-specific pattern in a region.

    labels: sequence of class labels, one per trial. Each class gets its own random pattern inside the sphere.
    """
    shape, affine, brain = grid()
    rng = np.random.default_rng(seed)
    region = sphere(CENTRES.get(centre, centre), radius_mm)
    classes = sorted(set(labels), key=str)
    pats = {c: rng.standard_normal(shape) * region for c in classes}
    vols = [rng.standard_normal(shape) * brain + strength * pats[lab] for lab in labels]
    image4d(name, np.stack(vols, axis=3))
    return name


def harvard_oxford(atlas: str = "cort-maxprob-thr25-2mm", tries: int = 5):
    """Nilearn's Harvard-Oxford atlas, with retries: its host (NITRC) often times out. Cached after the first download."""
    import time

    from nilearn import datasets

    for k in range(tries):
        try:
            return datasets.fetch_atlas_harvard_oxford(atlas, verbose=0)
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(10 * 2**k)
